-- SIS-05: catálogo de Demônio: A Queda. A referência guarda só nome, números e página
-- conferida. Campo sem fonte fica nulo (pendente) até o narrador completar com o livro.
-- Evocações continuam em demon_evocation_catalog (usada pela ativação); formas,
-- rituais e pactos ficam em demon_campaign_entries.

create table public.demon_reference_entries (
  key text primary key check (key ~ '^[a-z0-9-]{3,60}$'),
  kind text not null check (kind in ('evocacao', 'forma', 'ritual', 'pacto')),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  house text check (house in ('Diabos', 'Flagelos', 'Malfeitores', 'Infestos', 'Profanadores', 'Devoradores', 'Algozes')),
  lore_field text check (lore_field ~ '^dou_[a-z_]{2,40}$'),
  required_rank smallint check (required_rank between 1 and 5),
  test text check (char_length(test) between 2 and 160),
  faith_cost smallint check (faith_cost between 1 and 10),
  note text not null check (char_length(btrim(note)) between 12 and 500),
  source_title text not null check (char_length(btrim(source_title)) between 2 and 160),
  source_page integer not null check (source_page between 1 and 5000),
  position integer not null unique,
  check (kind <> 'evocacao' or lore_field is not null)
);
alter table public.demon_reference_entries enable row level security;
revoke all on public.demon_reference_entries from public, anon, authenticated;
grant select on public.demon_reference_entries to authenticated;
create policy "signed in people read demon reference" on public.demon_reference_entries
  for select to authenticated using (true);

insert into public.demon_reference_entries
  (position, key, kind, name, house, lore_field, required_rank, test, faith_cost, source_title, source_page, note)
values
  (1, 'evocacao-enchant-object', 'evocacao', 'Enchant Object', null, 'dou_forja', null, null, null,
   'Demon: The Fallen, módulo básico em inglês', 191,
   'Página citada na errata do Player''s Guide. Os sucessos pedidos são quatro vezes a Fé investida.'),
  (2, 'evocacao-fade', 'evocacao', 'Fade', null, 'dou_humanidade', null, 'Manipulação + Lábia', null,
   'Demon: The Fallen, módulo básico em inglês', 174,
   'Página e teste citados na errata do Player''s Guide.'),
  (3, 'evocacao-manipulate-flesh', 'evocacao', 'Manipulate Flesh', null, 'dou_carne', null, null, null,
   'Demon: The Fallen, módulo básico em inglês', 208,
   'Página citada na errata do Player''s Guide. O efeito dura a cena.'),
  (4, 'evocacao-sense-congruence', 'evocacao', 'Sense Congruence', null, 'dou_padroes', null, null, null,
   'Demon: The Fallen, módulo básico em inglês', 192,
   'Página citada na errata do Player''s Guide.'),
  (5, 'evocacao-twist-time', 'evocacao', 'Twist Time', null, 'dou_padroes', null, null, null,
   'Demon: The Fallen, módulo básico em inglês', 193,
   'Página citada na errata do Player''s Guide.'),
  (6, 'forma-ellil', 'forma', 'Ellil', 'Flagelos', null, null, null, null,
   'Demon: The Fallen Player''s Guide', 53,
   'Nome citado nas pp. 53-54. Doutrina pendente: o texto não escreve o nome. Poderes no módulo básico, página pendente.'),
  (7, 'forma-antu', 'forma', 'Antu', 'Malfeitores', null, null, null, null,
   'Demon: The Fallen Player''s Guide', 53,
   'Nome citado nas pp. 53-54. Doutrina pendente: o texto não escreve o nome. Poderes no módulo básico, página pendente.'),
  (8, 'forma-zaltu', 'forma', 'Zaltu', 'Devoradores', null, null, null, null,
   'Demon: The Fallen Player''s Guide', 65,
   'Nome citado nas pp. 65-66. Doutrina pendente: o texto não escreve o nome. Poderes no módulo básico, página pendente.'),
  (9, 'forma-kishar', 'forma', 'Kishar', 'Malfeitores', 'dou_terra', null, null, null,
   'Demon: The Fallen Player''s Guide', 65,
   'Nome citado nas pp. 65-66. Os poderes da forma ficam no módulo básico, página pendente.'),
  (10, 'forma-anshar', 'forma', 'Anshar', 'Flagelos', 'dou_firmamento', null, null, null,
   'Demon: The Fallen Player''s Guide', 67,
   'Nome citado nas pp. 67-68. Os poderes da forma ficam no módulo básico, página pendente.'),
  (11, 'ritual-reverencia', 'ritual', 'Ritual de reverência', null, null, null, null, null,
   'Demônio: A Queda, Companheiro do Narrador', 19,
   'Liga um Servo a um Terrestre. O Servo perde um ponto permanente de Força de Vontade.'),
  (12, 'ritual-escravidao', 'ritual', 'Ritual de escravidão', null, null, null, null, null,
   'Demônio: A Queda, módulo básico', 91,
   'Escraviza um Demônio. Sistema nas pp. 91-92, citadas no Companheiro do Narrador, p. 19.'),
  (13, 'ritual-invocacao', 'ritual', 'Ritual de invocação', null, null, null, 'Raciocínio + Ocultismo (teste prolongado)', null,
   'Demônio: A Queda, Companheiro do Narrador', 53,
   'Traz um Demônio do Abismo. Descrito nas pp. 53-54; a dificuldade depende do posto.'),
  (14, 'pacto-de-fe', 'pacto', 'Pacto de Fé', null, null, null, null, null,
   'Demon: The Fallen, módulo básico em inglês', 252,
   'Favores a um mortal em troca de Fé. Página citada no Player''s Guide, pp. 53-54.'),
  (15, 'pacto-vassalagem', 'pacto', 'Pacto de vassalagem com mortal', null, null, null, null, null,
   'Demônio: A Queda, módulo básico', 87,
   'Torna o mortal servo do Demônio. Página citada no Companheiro do Narrador.');

alter table public.demon_evocation_catalog
  alter column required_rank drop not null,
  alter column faith_cost drop not null,
  add column catalog_key text references public.demon_reference_entries(key) on delete set null,
  add column test text check (char_length(test) between 2 and 160),
  add column version integer not null default 1 check (version > 0),
  add column updated_by uuid references auth.users(id) on delete set null,
  add column updated_at timestamptz not null default now(),
  add constraint demon_evocation_catalog_key_once unique (campaign_id, catalog_key);

create table public.demon_campaign_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  catalog_key text references public.demon_reference_entries(key) on delete set null,
  kind text not null check (kind in ('forma', 'ritual', 'pacto')),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  house text check (house in ('Diabos', 'Flagelos', 'Malfeitores', 'Infestos', 'Profanadores', 'Devoradores', 'Algozes')),
  lore_field text check (lore_field ~ '^dou_[a-z_]{2,40}$'),
  required_rank smallint check (required_rank between 1 and 5),
  test text check (char_length(test) between 2 and 160),
  faith_cost smallint check (faith_cost between 1 and 10),
  note text not null check (char_length(btrim(note)) between 12 and 500),
  source_title text not null check (char_length(btrim(source_title)) between 2 and 160),
  source_page integer not null check (source_page between 1 and 5000),
  version integer not null default 1 check (version > 0),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, catalog_key)
);
create unique index demon_campaign_entries_name_idx
  on public.demon_campaign_entries (campaign_id, kind, lower(name));
alter table public.demon_campaign_entries enable row level security;
revoke all on public.demon_campaign_entries from public, anon, authenticated;
grant select on public.demon_campaign_entries to authenticated;
create policy "campaign members read demon entries" on public.demon_campaign_entries
  for select to authenticated using (private.is_campaign_member(campaign_id) or private.can_manage_campaign(campaign_id));

create or replace function private.require_demon_narrator(p_campaign_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, private, auth as $$
begin
  if auth.uid() is null or not private.can_manage_campaign(p_campaign_id) then
    raise exception 'campaign narrator required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.system_templates template
     where template.campaign_id = p_campaign_id and template.status = 'approved'
       and template.schema ->> 'system_key' = 'demon-the-fallen'
  ) then
    raise exception 'approved Demon template required' using errcode = '22023';
  end if;
end $$;
revoke all on function private.require_demon_narrator(uuid) from public, anon, authenticated;

-- Importar de novo, em dois cliques ou por duas pessoas, não duplica nem reescreve.
create or replace function public.import_demon_reference(p_campaign_id uuid, p_keys text[] default null)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, private, auth as $$
declare
  evocations integer;
  others integer;
begin
  perform private.require_demon_narrator(p_campaign_id);
  insert into public.demon_evocation_catalog (campaign_id, catalog_key, name, lore_field, required_rank,
    faith_cost, test, source_title, source_page, verification_note, reviewed_by)
  select p_campaign_id, ref.key, ref.name, ref.lore_field, ref.required_rank, ref.faith_cost, ref.test,
         ref.source_title, ref.source_page, ref.note, auth.uid()
    from public.demon_reference_entries ref
   where ref.kind = 'evocacao' and (p_keys is null or ref.key = any(p_keys))
   order by ref.position
  on conflict do nothing;
  get diagnostics evocations = row_count;
  insert into public.demon_campaign_entries (campaign_id, catalog_key, kind, name, house, lore_field,
    required_rank, test, faith_cost, note, source_title, source_page, created_by)
  select p_campaign_id, ref.key, ref.kind, ref.name, ref.house, ref.lore_field, ref.required_rank,
         ref.test, ref.faith_cost, ref.note, ref.source_title, ref.source_page, auth.uid()
    from public.demon_reference_entries ref
   where ref.kind <> 'evocacao' and (p_keys is null or ref.key = any(p_keys))
   order by ref.position
  on conflict do nothing;
  get diagnostics others = row_count;
  return evocations + others;
end $$;
revoke all on function public.import_demon_reference(uuid, text[]) from public, anon;
grant execute on function public.import_demon_reference(uuid, text[]) to authenticated;

-- Cria (p_id nulo) ou edita com a versão lida. Autoria original não muda.
create or replace function public.save_demon_entry(
  p_campaign_id uuid, p_kind text, p_id uuid, p_expected_version integer, p_data jsonb
) returns uuid language plpgsql security definer
set search_path = pg_catalog, public, private, auth as $$
declare
  saved uuid;
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_lore text := nullif(p_data ->> 'lore_field', '');
  v_house text := nullif(p_data ->> 'house', '');
  v_rank integer := nullif(p_data ->> 'required_rank', '')::integer;
  v_cost integer := nullif(p_data ->> 'faith_cost', '')::integer;
  v_test text := nullif(btrim(coalesce(p_data ->> 'test', '')), '');
  v_note text := btrim(coalesce(p_data ->> 'note', ''));
  v_title text := btrim(coalesce(p_data ->> 'source_title', ''));
  v_page integer := nullif(p_data ->> 'source_page', '')::integer;
begin
  perform private.require_demon_narrator(p_campaign_id);
  if p_kind is null or p_kind not in ('evocacao', 'forma', 'ritual', 'pacto') then
    raise exception 'invalid kind' using errcode = '22023';
  end if;
  if p_id is not null and p_expected_version is null then
    raise exception 'version required' using errcode = '22023';
  end if;
  if p_kind = 'evocacao' then
    if p_id is null then
      insert into public.demon_evocation_catalog (campaign_id, name, lore_field, required_rank, faith_cost,
        test, source_title, source_page, verification_note, reviewed_by)
      values (p_campaign_id, v_name, v_lore, v_rank, v_cost, v_test, v_title, v_page, v_note, auth.uid())
      returning id into saved;
    else
      update public.demon_evocation_catalog set name = v_name, lore_field = v_lore, required_rank = v_rank,
        faith_cost = v_cost, test = v_test, source_title = v_title, source_page = v_page,
        verification_note = v_note, version = version + 1, updated_by = auth.uid(), updated_at = now()
       where id = p_id and campaign_id = p_campaign_id and version = p_expected_version
      returning id into saved;
    end if;
  else
    if p_id is null then
      insert into public.demon_campaign_entries (campaign_id, kind, name, house, lore_field, required_rank,
        test, faith_cost, note, source_title, source_page, created_by)
      values (p_campaign_id, p_kind, v_name, v_house, v_lore, v_rank, v_test, v_cost, v_note, v_title, v_page, auth.uid())
      returning id into saved;
    else
      update public.demon_campaign_entries set name = v_name, house = v_house, lore_field = v_lore,
        required_rank = v_rank, test = v_test, faith_cost = v_cost, note = v_note, source_title = v_title,
        source_page = v_page, version = version + 1, updated_by = auth.uid(), updated_at = now()
       where id = p_id and campaign_id = p_campaign_id and kind = p_kind and version = p_expected_version
      returning id into saved;
    end if;
  end if;
  if saved is null then
    raise exception 'entry changed or removed' using errcode = '40001';
  end if;
  return saved;
exception
  when check_violation or not_null_violation or numeric_value_out_of_range or invalid_text_representation then
    raise exception 'invalid demon entry' using errcode = '22023';
end $$;
revoke all on function public.save_demon_entry(uuid, text, uuid, integer, jsonb) from public, anon;
grant execute on function public.save_demon_entry(uuid, text, uuid, integer, jsonb) to authenticated;

create or replace function public.delete_demon_entry(
  p_campaign_id uuid, p_kind text, p_id uuid, p_expected_version integer
) returns void language plpgsql security definer
set search_path = pg_catalog, public, private, auth as $$
declare
  removed integer;
begin
  perform private.require_demon_narrator(p_campaign_id);
  if p_kind = 'evocacao' then
    delete from public.demon_evocation_catalog
     where id = p_id and campaign_id = p_campaign_id and version = p_expected_version;
  else
    delete from public.demon_campaign_entries
     where id = p_id and campaign_id = p_campaign_id and kind = p_kind and version = p_expected_version;
  end if;
  get diagnostics removed = row_count;
  if removed = 0 then
    raise exception 'entry changed or removed' using errcode = '40001';
  end if;
end $$;
revoke all on function public.delete_demon_entry(uuid, text, uuid, integer) from public, anon;
grant execute on function public.delete_demon_entry(uuid, text, uuid, integer) to authenticated;

-- Evocação com nível ou custo pendente não ativa: a função não escolhe número.
create or replace function public.activate_demon_evocation(
  p_sheet_id uuid, p_evocation_id uuid, p_operation_id uuid, p_expected_version integer
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  actor uuid := auth.uid();
  sheet public.character_sheets;
  power public.demon_evocation_catalog;
  prior public.demon_evocation_activations;
  spent jsonb;
  activation public.demon_evocation_activations;
  faith_before integer;
begin
  if actor is null then raise exception 'session required' using errcode = '42501'; end if;
  if p_operation_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception 'operation and version required' using errcode = '22023';
  end if;
  select * into sheet from public.character_sheets where id = p_sheet_id for update;
  if not found or not (
    (sheet.owner_id = actor and private.is_campaign_member(sheet.campaign_id))
    or private.can_manage_campaign(sheet.campaign_id)
  ) then
    raise exception 'sheet not found or not writable' using errcode = '42501';
  end if;
  select * into prior from public.demon_evocation_activations where operation_id = p_operation_id;
  if found then
    if prior.sheet_id <> p_sheet_id or prior.evocation_id <> p_evocation_id
       or prior.actor_id <> actor or prior.expected_version <> p_expected_version then
      raise exception 'operation ID already used for another activation' using errcode = '23505';
    end if;
    return jsonb_build_object('activation', to_jsonb(prior), 'sheet', to_jsonb(sheet));
  end if;
  if sheet.version <> p_expected_version then
    raise exception 'sheet changed since version %', p_expected_version using errcode = '40001';
  end if;
  if not exists (
    select 1 from public.system_templates template
     where template.id = sheet.template_id and template.campaign_id = sheet.campaign_id
       and template.status = 'approved' and template.schema ->> 'system_key' = 'demon-the-fallen'
  ) then
    raise exception 'approved Demon sheet required' using errcode = '22023';
  end if;
  select * into power from public.demon_evocation_catalog
   where id = p_evocation_id and campaign_id = sheet.campaign_id;
  if not found then raise exception 'evocation not available in this campaign' using errcode = '22023'; end if;
  if power.required_rank is null or power.faith_cost is null then
    raise exception 'evocation lacks verified rank or Faith cost' using errcode = '22023';
  end if;
  if jsonb_typeof(sheet.values -> power.lore_field) <> 'number'
     or (sheet.values ->> power.lore_field)::numeric <> trunc((sheet.values ->> power.lore_field)::numeric)
     or (sheet.values ->> power.lore_field)::numeric < power.required_rank then
    raise exception 'sheet lacks the required lore rank' using errcode = '22023';
  end if;
  if jsonb_typeof(sheet.values -> 'fe_atual') <> 'number' then
    raise exception 'sheet has no current Faith value' using errcode = '22023';
  end if;
  if (sheet.values ->> 'fe_atual')::numeric <> trunc((sheet.values ->> 'fe_atual')::numeric) then
    raise exception 'current Faith must be an integer' using errcode = '22023';
  end if;
  faith_before := (sheet.values ->> 'fe_atual')::integer;
  if faith_before < power.faith_cost then
    raise exception 'not enough Faith' using errcode = '23514';
  end if;
  spent := public.spend_meta_currency(sheet.id, 'fe', power.faith_cost, 'Evocação: ' || left(power.name, 120));
  insert into public.demon_evocation_activations (
    operation_id, campaign_id, sheet_id, evocation_id, actor_id, expected_version,
    sheet_version, faith_cost, faith_before, faith_after, sheet_event_id
  ) values (
    p_operation_id, sheet.campaign_id, sheet.id, power.id, actor, p_expected_version,
    (spent -> 'sheet' ->> 'version')::integer, power.faith_cost, faith_before,
    (spent -> 'sheet' -> 'values' ->> 'fe_atual')::integer,
    (spent -> 'event' ->> 'id')::bigint
  ) returning * into activation;
  return jsonb_build_object('activation', to_jsonb(activation), 'sheet', spent -> 'sheet');
end;
$$;
revoke all on function public.activate_demon_evocation(uuid, uuid, uuid, integer) from public, anon;
grant execute on function public.activate_demon_evocation(uuid, uuid, uuid, integer) to authenticated;
