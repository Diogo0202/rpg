-- ATL-05: a escolha de um sucesso com 1 em Desesperação não pode ser abandonada.
-- record_hunter_roll recusa nova rolagem da ficha enquanto houver escolha pendente (SQLSTATE HU001).
--
-- Corte: só bloqueia rolagem gravada depois desta migration. As anteriores ficam com
-- blocks_until_resolved = false (o padrão da coluna) e não travam ninguém.
alter table public.hunter_roll_records add column blocks_until_resolved boolean not null default false;

create function private.hunter_pending_roll_id(p_sheet_id uuid)
returns uuid
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select id from public.hunter_roll_records
   where sheet_id = p_sheet_id and blocks_until_resolved and resolution is null
     and coalesce((outcome ->> 'desperation_ones')::integer, 0) > 0
   order by created_at desc, id desc limit 1;
$$;
revoke all on function private.hunter_pending_roll_id(uuid) from public, anon, authenticated;

create function private.hunter_sheet_owner_active(p_sheet public.character_sheets)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (select 1 from public.campaign_members member
                  where member.campaign_id = p_sheet.campaign_id and member.user_id = p_sheet.owner_id);
$$;
revoke all on function private.hunter_sheet_owner_active(public.character_sheets) from public, anon, authenticated;

-- Escolhe quem rolou. Se essa pessoa saiu da campanha, perdeu o acesso à ficha ou apagou a conta,
-- escolhe o dono ou um mestre, para a ficha não ficar presa. A regra de acesso repete can_write_sheet.
create function private.can_resolve_hunter_roll(p_roll public.hunter_roll_records, p_sheet public.character_sheets)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, private, auth
as $$
  select private.can_write_sheet(p_sheet) and (
    p_roll.author_id is not distinct from auth.uid()
    or (private.can_manage_campaign(p_sheet.campaign_id) and (
      p_roll.author_id is null or not (
        private.user_manages_campaign(p_sheet.campaign_id, p_roll.author_id)
        or (p_sheet.owner_id = p_roll.author_id and exists (
          select 1 from public.campaign_members member
           where member.campaign_id = p_sheet.campaign_id and member.user_id = p_roll.author_id and member.role = 'player'))
      )))
  );
$$;
revoke all on function private.can_resolve_hunter_roll(public.hunter_roll_records, public.character_sheets) from public, anon, authenticated;

-- A tela reabre a escolha depois de recarregar, trocar de ficha ou abrir em outra aba.
create function public.hunter_pending_roll(p_sheet_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  roll public.hunter_roll_records;
  sheet public.character_sheets;
  cell public.hunter_cells;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  select * into sheet from public.character_sheets where id = p_sheet_id;
  if not found or not private.can_write_sheet(sheet) then
    raise exception 'sheet not found or not writable' using errcode = '42501';
  end if;
  select * into roll from public.hunter_roll_records where id = private.hunter_pending_roll_id(sheet.id);
  if not found then return null; end if;
  select * into cell from public.hunter_cells where id = roll.cell_id;
  return jsonb_build_object('roll', to_jsonb(roll), 'cell', private.hunter_cell_json(cell),
                            'is_author', roll.author_id is not distinct from auth.uid(),
                            'can_resolve', private.can_resolve_hunter_roll(roll, sheet),
                            'can_despair', private.hunter_sheet_owner_active(sheet));
end;
$$;
revoke all on function public.hunter_pending_roll(uuid) from public, anon;
grant execute on function public.hunter_pending_roll(uuid) to authenticated;

create or replace function public.record_hunter_roll(
  p_sheet_id uuid, p_base_pool integer, p_difficulty integer, p_use_desperation boolean default false, p_details jsonb default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  sheet public.character_sheets;
  template_schema jsonb;
  cell public.hunter_cells;
  desperation integer := 0;
  normal_dice integer[] := '{}';
  desperation_dice integer[] := '{}';
  saved public.hunter_roll_records;
  edge text;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  if p_base_pool is null or p_base_pool not between 1 and 30 or p_difficulty is null or p_difficulty not between 1 and 69 then
    raise exception 'invalid pool or difficulty' using errcode = '22023';
  end if;
  if p_details is null or jsonb_typeof(p_details) <> 'object' or pg_column_size(p_details) > 8192 then
    raise exception 'details must be a small object' using errcode = '22023';
  end if;
  -- O bloqueio da ficha enfileira rolagens simultâneas: a segunda só confere a pendência depois da primeira.
  select * into sheet from public.character_sheets where id = p_sheet_id for update;
  if not found or not private.can_write_sheet(sheet) then
    raise exception 'sheet not found or not writable' using errcode = '42501';
  end if;
  select schema into template_schema from public.system_templates where id = sheet.template_id and campaign_id = sheet.campaign_id;
  if not private.is_hunter_sheet(sheet.values, template_schema) then
    raise exception 'not a Hunter sheet' using errcode = '22023';
  end if;
  edge := nullif(btrim(coalesce(p_details ->> 'edge', '')), '');
  if edge is not null then
    if jsonb_typeof(sheet.values -> 'triunfos') is distinct from 'array' or not (sheet.values -> 'triunfos') ? edge then
      raise exception 'the sheet does not have this Edge' using errcode = '22023';
    end if;
  end if;
  cell := private.hunter_sheet_cell(sheet.id);
  if coalesce(p_use_desperation, false) then
    if private.hunter_in_despair(sheet.values) then
      raise exception 'a hunter in Despair cannot add Desperation dice' using errcode = '55000';
    end if;
    desperation := coalesce(cell.desperation, 0);
  end if;
  if private.hunter_pending_roll_id(sheet.id) is not null then
    raise exception 'this sheet has an unresolved Desperation choice' using errcode = 'HU001';
  end if;
  for i in 1 .. p_base_pool loop normal_dice := normal_dice || private.v5_random_die(); end loop;
  for i in 1 .. desperation loop desperation_dice := desperation_dice || private.v5_random_die(); end loop;
  insert into public.hunter_roll_records
    (campaign_id, sheet_id, cell_id, author_id, base_pool, desperation, difficulty, normal_dice, desperation_dice, outcome, details, blocks_until_resolved)
  values
    (sheet.campaign_id, sheet.id, cell.id, auth.uid(), p_base_pool, desperation, p_difficulty, normal_dice, desperation_dice,
     private.hunter_roll_outcome(normal_dice, desperation_dice, p_difficulty), p_details, true)
  returning * into saved;
  if coalesce((saved.outcome ->> 'desperation_ones')::integer, 0) > 0
     and not coalesce((saved.outcome ->> 'success')::boolean, false) then
    perform set_config('rpg.atomic_adjustment', 'on', true);
    update public.character_sheets set values = values || '{"em_desespero": true}'::jsonb where id = sheet.id returning * into sheet;
    perform set_config('rpg.atomic_adjustment', 'off', true);
    update public.hunter_roll_records set resolution = 'despair', resolved_by = auth.uid(), resolved_at = now(),
           outcome = outcome || '{"final_success": false}'::jsonb where id = saved.id returning * into saved;
    insert into public.hunter_events (campaign_id, cell_id, sheet_id, roll_id, actor_id, kind)
    values (sheet.campaign_id, cell.id, sheet.id, saved.id, auth.uid(), 'despair');
  end if;
  delete from public.hunter_roll_records old
   where old.sheet_id = sheet.id
     and old.id not in (select keep.id from public.hunter_roll_records keep where keep.sheet_id = sheet.id
                         order by keep.created_at desc, keep.id desc limit 50);
  return jsonb_build_object('roll', to_jsonb(saved), 'cell', private.hunter_cell_json(cell),
                            'in_despair', private.hunter_in_despair(sheet.values));
end;
$$;
revoke all on function public.record_hunter_roll(uuid, integer, integer, boolean, jsonb) from public, anon;
grant execute on function public.record_hunter_roll(uuid, integer, integer, boolean, jsonb) to authenticated;

create or replace function public.resolve_hunter_desperation(p_roll_id uuid, p_choice text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  roll public.hunter_roll_records;
  sheet public.character_sheets;
  cell public.hunter_cells;
  before_danger smallint;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  if p_choice is null or p_choice not in ('overreach', 'despair') then
    raise exception 'choose overreach or despair' using errcode = '22023';
  end if;
  select * into roll from public.hunter_roll_records where id = p_roll_id for update;
  if not found then raise exception 'roll not found' using errcode = '42501'; end if;
  select * into sheet from public.character_sheets where id = roll.sheet_id for update;
  if not found or not private.can_write_sheet(sheet) then
    raise exception 'sheet not found or not writable' using errcode = '42501';
  end if;
  if roll.cell_id is not null then
    select * into cell from public.hunter_cells where id = roll.cell_id for update;
  end if;
  if not private.can_resolve_hunter_roll(roll, sheet) then
    raise exception 'only the rolling player chooses this result' using errcode = '42501';
  end if;
  if roll.resolution is not null then
    if roll.resolution <> p_choice then
      raise exception 'the Desperation result was already resolved as %', roll.resolution using errcode = '23505';
    end if;
    return jsonb_build_object('roll', to_jsonb(roll), 'cell', private.hunter_cell_json(cell),
                              'in_despair', private.hunter_in_despair(sheet.values), 'replayed', true);
  end if;
  if coalesce((roll.outcome ->> 'desperation_ones')::integer, 0) = 0 then
    raise exception 'no Desperation 1 to resolve' using errcode = '22023';
  end if;
  if p_choice = 'overreach' and not coalesce((roll.outcome ->> 'success')::boolean, false) then
    raise exception 'a failed roll cannot Overreach' using errcode = '22023';
  end if;
  -- A ficha de quem saiu da campanha não aceita mais gravação: resta Forçar a Barra, que só mexe na célula.
  if p_choice = 'despair' and not private.hunter_sheet_owner_active(sheet) then
    raise exception 'the sheet owner left the campaign: only Overreach can close this roll' using errcode = '22023';
  end if;
  if p_choice = 'overreach' then
    if cell.id is not null then
      before_danger := cell.danger;
      update public.hunter_cells set danger = least(5, danger + coalesce((roll.outcome ->> 'desperation_ones')::integer, 0)) where id = cell.id returning * into cell;
    end if;
    insert into public.hunter_events (campaign_id, cell_id, sheet_id, roll_id, actor_id, kind, danger_before, danger_after, note)
    values (roll.campaign_id, cell.id, sheet.id, roll.id, auth.uid(), 'overreach', before_danger, cell.danger,
            case when cell.id is null then 'ficha sem célula: Perigo não mudou' end);
  else
    perform set_config('rpg.atomic_adjustment', 'on', true);
    update public.character_sheets set values = values || '{"em_desespero": true}'::jsonb where id = sheet.id returning * into sheet;
    perform set_config('rpg.atomic_adjustment', 'off', true);
    insert into public.hunter_events (campaign_id, cell_id, sheet_id, roll_id, actor_id, kind)
    values (roll.campaign_id, cell.id, sheet.id, roll.id, auth.uid(), 'despair');
  end if;
  update public.hunter_roll_records
     set resolution = p_choice, resolved_by = auth.uid(), resolved_at = now(),
         outcome = outcome || jsonb_build_object('final_success', p_choice = 'overreach')
   where id = roll.id returning * into roll;
  return jsonb_build_object('roll', to_jsonb(roll), 'cell', private.hunter_cell_json(cell),
                            'in_despair', private.hunter_in_despair(sheet.values), 'replayed', false);
end;
$$;
revoke all on function public.resolve_hunter_desperation(uuid, text) from public, anon;
grant execute on function public.resolve_hunter_desperation(uuid, text) to authenticated;
