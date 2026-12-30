-- COF-08: link de leitura de uma ficha. O banco guarda só o sha256 do token; a
-- tabela não tem acesso direto e a leitura pública é a única função aberta a anon.
-- A ficha mostrada é a do estado atual, sem campos private (mesma marca que
-- party_status_public respeita), sem retrato e sem dado de conta ou campanha.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.sheet_share_links (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  sheet_id uuid not null references public.character_sheets(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  access_count bigint not null default 0 check (access_count >= 0),
  last_access_at timestamptz
);
create index sheet_share_links_sheet_idx on public.sheet_share_links (sheet_id);
alter table public.sheet_share_links enable row level security;
revoke all on public.sheet_share_links from public, anon, authenticated;

-- Quem pode criar, listar e revogar: quem mestra, ou o dono da ficha enquanto
-- jogador da campanha. Vale para qualquer conta, para a leitura conferir o criador.
create or replace function private.can_share_sheet(p_sheet uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, private
as $$
  select exists (
    select 1 from public.character_sheets sheet
     where sheet.id = p_sheet and (
       private.user_manages_campaign(sheet.campaign_id, p_user)
       or (sheet.owner_id = p_user and exists (
             select 1 from public.campaign_members member
              where member.campaign_id = sheet.campaign_id and member.user_id = p_user and member.role = 'player'))
     )
  );
$$;
revoke all on function private.can_share_sheet(uuid, uuid) from public, anon, authenticated;

-- Campos do modelo que o link mostra. Ficam de fora os private e, em cadeia, o que
-- revelaria um deles: seleção que depende de campo escondido, e fórmula ou rolagem
-- que cita o id dele (identificador inteiro, como em shared/rules/formula.ts).
create or replace function private.shared_template_fields(p_fields jsonb)
returns jsonb
language sql
immutable
set search_path = pg_catalog
as $$
  with recursive fields as (
    select item.field, item.position
      from jsonb_array_elements(coalesce(p_fields, '[]'::jsonb)) with ordinality as item(field, position)
  ), hidden(id) as (
    select field ->> 'id' from fields where coalesce((field ->> 'private')::boolean, false)
    union
    select fields.field ->> 'id' from fields join hidden
      on fields.field -> 'depends_on' ->> 'field_id' = hidden.id
      or (fields.field ->> 'kind' in ('formula', 'roll') and hidden.id = any (array(
            select token[1] from regexp_matches(fields.field ->> 'expression', '[A-Za-z_][A-Za-z0-9_]*', 'g') as token)))
  )
  select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', field -> 'id', 'label', field -> 'label', 'kind', field -> 'kind',
        'required', coalesce(field -> 'required', 'false'::jsonb),
        'options', coalesce(field -> 'options', '[]'::jsonb),
        'expression', coalesce(field -> 'expression', 'null'::jsonb))
      -- Os limites que o backup v1 carrega; nada mais do modelo sai daqui.
      || coalesce((select jsonb_object_agg(extra.key, extra.value) from jsonb_each(field) as extra
                    where extra.key in ('min', 'max', 'max_length', 'min_items', 'max_items', 'item_options')
                       or (extra.key = 'paired_with' and (extra.value #>> '{}') not in (select id from hidden))), '{}'::jsonb)
      -- Modelo do marketplace traz depends_on nulo, que o validador do backup recusa.
      || case when jsonb_typeof(field -> 'depends_on') = 'object' then jsonb_build_object('depends_on', field -> 'depends_on') else '{}'::jsonb end
      order by position), '[]'::jsonb)
    from fields
   where field ->> 'id' not in (select id from hidden);
$$;
revoke all on function private.shared_template_fields(jsonb) from public, anon, authenticated;

-- Colunas do inventário que saem no link. Uma coluna nova entra só aqui.
-- A observação do item é texto livre da mesa e nunca sai no link. A chave fica,
-- vazia, porque o validador do backup v1 exige texto.
create or replace function private.shared_inventory_item(item public.character_inventory)
returns jsonb
language sql
stable
set search_path = pg_catalog
as $$
  select jsonb_build_object(
      'name', item.name, 'category', item.category, 'quantity', item.quantity,
      'resource_cost', item.resource_cost, 'damage_bonus', item.damage_bonus, 'damage_type', item.damage_type,
      'protection', item.protection, 'notes', '', 'acquired', item.acquired,
      'equipped', item.equipped, 'sort_order', item.sort_order)
    || case when item.custom_values = '{}'::jsonb then '{}'::jsonb
            else jsonb_build_object('custom_values', item.custom_values) end;
$$;
revoke all on function private.shared_inventory_item(public.character_inventory) from public, anon, authenticated;

create or replace function public.create_sheet_share_link(p_sheet_id uuid, p_hours integer)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_campaign uuid;
  v_token text;
  v_link public.sheet_share_links;
begin
  if auth.uid() is null or not private.can_share_sheet(p_sheet_id, auth.uid()) then
    raise exception 'sheet not found or not shareable' using errcode = '42501';
  end if;
  if p_hours is null or p_hours < 1 or p_hours > 720 then
    raise exception 'link lifetime must be between 1 hour and 30 days' using errcode = '22023';
  end if;
  select campaign_id into v_campaign from public.character_sheets where id = p_sheet_id;
  -- Duas criações simultâneas não passam do limite.
  perform pg_advisory_xact_lock(hashtextextended('sheet_share:' || p_sheet_id::text, 0));
  if (select count(*) from public.sheet_share_links link
       where link.sheet_id = p_sheet_id and link.revoked_at is null and link.expires_at > now()
         and private.can_share_sheet(link.sheet_id, link.created_by)) >= 10 then
    raise exception 'a sheet keeps at most 10 active links' using errcode = '54000';
  end if;
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.sheet_share_links (token_hash, sheet_id, campaign_id, created_by, expires_at)
  values (sha256(convert_to(v_token, 'UTF8')), p_sheet_id, v_campaign, auth.uid(), now() + make_interval(hours => p_hours))
  returning * into v_link;
  -- O token só existe nesta resposta.
  return jsonb_build_object('id', v_link.id, 'token', v_token, 'expires_at', v_link.expires_at);
end;
$$;
revoke all on function public.create_sheet_share_link(uuid, integer) from public, anon;
grant execute on function public.create_sheet_share_link(uuid, integer) to authenticated;

create or replace function public.list_sheet_share_links(p_sheet_id uuid)
returns table (id uuid, created_at timestamptz, expires_at timestamptz, access_count bigint, last_access_at timestamptz)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if auth.uid() is null or not private.can_share_sheet(p_sheet_id, auth.uid()) then
    raise exception 'sheet not found or not shareable' using errcode = '42501';
  end if;
  return query
    select link.id, link.created_at, link.expires_at, link.access_count, link.last_access_at
      from public.sheet_share_links link
     where link.sheet_id = p_sheet_id and link.revoked_at is null and link.expires_at > now()
       and private.can_share_sheet(link.sheet_id, link.created_by)
     order by link.created_at desc, link.id;
end;
$$;
revoke all on function public.list_sheet_share_links(uuid) from public, anon;
grant execute on function public.list_sheet_share_links(uuid) to authenticated;

create or replace function public.revoke_sheet_share_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_sheet uuid;
begin
  select sheet_id into v_sheet from public.sheet_share_links where id = p_link_id;
  if auth.uid() is null or v_sheet is null or not private.can_share_sheet(v_sheet, auth.uid()) then
    raise exception 'link not found or not revocable' using errcode = '42501';
  end if;
  update public.sheet_share_links set revoked_at = coalesce(revoked_at, now()) where id = p_link_id;
end;
$$;
revoke all on function public.revoke_sheet_share_link(uuid) from public, anon;
grant execute on function public.revoke_sheet_share_link(uuid) to authenticated;

-- Leitura pública. Token malformado, inexistente, vencido, revogado ou de criador
-- sem acesso recebem a mesma resposta: null.
create or replace function public.get_shared_sheet(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_link public.sheet_share_links;
  v_sheet public.character_sheets;
  v_template public.system_templates;
  v_fields jsonb;
  v_name_field text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then return null; end if;
  select * into v_link from public.sheet_share_links
   where token_hash = sha256(convert_to(p_token, 'UTF8')) and revoked_at is null and expires_at > now();
  if not found or not private.can_share_sheet(v_link.sheet_id, v_link.created_by) then return null; end if;
  select * into v_sheet from public.character_sheets where id = v_link.sheet_id;
  select * into v_template from public.system_templates where id = v_sheet.template_id;
  if v_sheet.id is null or v_template.id is null then return null; end if;
  update public.sheet_share_links set access_count = access_count + 1, last_access_at = now() where id = v_link.id;

  v_fields := private.shared_template_fields(v_template.schema -> 'fields');
  -- Campo que recebe o nome na criação da ficha: o marcado como character_name ou o texto "nome".
  select item.field ->> 'id' into v_name_field
    from jsonb_array_elements(coalesce(v_template.schema -> 'fields', '[]'::jsonb)) with ordinality as item(field, position)
   where item.field ->> 'character_name' = 'true' or (item.field ->> 'id' = 'nome' and item.field ->> 'kind' = 'text')
   order by (item.field ->> 'character_name' = 'true') desc nulls last, item.position
   limit 1;
  -- Backup v1: o visitante pode baixar e importar o que vê.
  return jsonb_build_object(
      'format', 'rpg-nexus-sheet',
      'format_version', 1,
      -- Escondido esse campo, o nome também fica de fora. O neutro cumpre o backup v1.
      'name', case when v_name_field is null or exists (select 1 from jsonb_array_elements(v_fields) as visible(field)
                                                        where visible.field ->> 'id' = v_name_field)
                   then v_sheet.name else 'Ficha compartilhada' end,
      'template', jsonb_build_object('name', v_template.name, 'version', v_template.version, 'fields', v_fields),
      -- Só o que o modelo declara e não é private; chave desconhecida também fica.
      'values', coalesce((select jsonb_object_agg(item.key, item.value)
                            from jsonb_each(v_sheet.values) as item
                           where exists (select 1 from jsonb_array_elements(v_fields) as visible(field)
                                          where visible.field ->> 'id' = item.key
                                            and visible.field ->> 'kind' not in ('formula', 'roll'))), '{}'::jsonb),
      -- A observação de origem do efeito é texto livre da mesa e fica de fora.
      'effects', coalesce((select jsonb_agg(jsonb_build_object(
                              'id', effect -> 'id', 'label', effect -> 'label', 'delta', effect -> 'delta',
                              'enabled', coalesce(effect -> 'enabled', 'true'::jsonb),
                              'applies_to_tags', coalesce(effect -> 'applies_to_tags', '[]'::jsonb),
                              'exempt_tags', coalesce(effect -> 'exempt_tags', '[]'::jsonb),
                              'remaining_scenes', coalesce(effect -> 'remaining_scenes', 'null'::jsonb),
                              'source_note', null) order by position)
                             from jsonb_array_elements(v_sheet.effects) with ordinality as items(effect, position)), '[]'::jsonb),
      'inventory', coalesce((select jsonb_agg(private.shared_inventory_item(item) order by item.sort_order, item.id)
                               from public.character_inventory item where item.sheet_id = v_sheet.id), '[]'::jsonb));
end;
$$;
revoke all on function public.get_shared_sheet(text) from public;
grant execute on function public.get_shared_sheet(text) to anon, authenticated;
