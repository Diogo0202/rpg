-- ATL-05: a Willpower reroll that ends as a failure with a Desperation 1 now enters Aflição
-- (Caçador: A Revanche, pp. 127-128). The rest of the function is unchanged.
create or replace function public.reroll_hunter_roll(p_roll_id uuid, p_indices integer[])
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  roll public.hunter_roll_records;
  sheet public.character_sheets;
  template_schema jsonb;
  currency jsonb;
  new_dice integer[];
  idx integer;
  spend jsonb;
  willpower_max numeric;
  damage numeric;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  select * into roll from public.hunter_roll_records where id = p_roll_id for update;
  if not found or roll.author_id is distinct from auth.uid() then
    raise exception 'roll not found or not yours' using errcode = '42501';
  end if;
  if roll.rerolled_at is not null then
    raise exception 'this roll was already rerolled with Willpower' using errcode = '23505';
  end if;
  if roll.resolution is not null then
    raise exception 'the Desperation result was already resolved' using errcode = '55000';
  end if;
  if p_indices is null or cardinality(p_indices) not between 1 and 3
     or (select count(distinct value) from unnest(p_indices) as value) <> cardinality(p_indices)
     or exists (select 1 from unnest(p_indices) as value where value is null or value < 0 or value >= cardinality(roll.normal_dice)) then
    raise exception 'choose from one to three distinct ordinary dice' using errcode = '22023';
  end if;
  select * into sheet from public.character_sheets where id = roll.sheet_id for update;
  if not found or not private.can_write_sheet(sheet) then
    raise exception 'sheet not found or not writable' using errcode = '42501';
  end if;
  select schema into template_schema from public.system_templates where id = sheet.template_id and campaign_id = sheet.campaign_id;
  select value into currency from jsonb_array_elements(coalesce(template_schema -> 'meta_currencies', '[]'::jsonb))
   where value ->> 'id' = 'vontade' limit 1;
  if currency is not null and currency ->> 'mode' = 'track' then
    willpower_max := case
      when jsonb_typeof(currency -> 'max') = 'number' then (currency ->> 'max')::numeric
      when jsonb_typeof(sheet.values -> coalesce(currency ->> 'max_field', 'vontade_max')) = 'number'
        then (sheet.values ->> coalesce(currency ->> 'max_field', 'vontade_max'))::numeric
      when jsonb_typeof(sheet.values -> 'autocontrole') = 'number' and jsonb_typeof(sheet.values -> 'resolucao') = 'number'
        then (sheet.values ->> 'autocontrole')::numeric + (sheet.values ->> 'resolucao')::numeric
    end;
    damage := coalesce(case when jsonb_typeof(sheet.values -> (currency ->> 'field')) = 'number'
                            then (sheet.values ->> (currency ->> 'field'))::numeric end, 0)
            + coalesce(case when jsonb_typeof(sheet.values -> 'vontade_agravada') = 'number'
                            then (sheet.values ->> 'vontade_agravada')::numeric end, 0);
    if willpower_max is not null and damage + 1 > willpower_max then
      raise exception 'Willpower track is full' using errcode = '23514';
    end if;
  end if;
  new_dice := roll.normal_dice;
  foreach idx in array p_indices loop
    new_dice[idx + 1] := private.v5_random_die();
  end loop;
  update public.hunter_roll_records
     set original_normal_dice = roll.normal_dice, normal_dice = new_dice,
         rerolled_indices = (select array_agg(value order by value) from unnest(p_indices) as value),
         outcome = private.hunter_roll_outcome(new_dice, roll.desperation_dice, roll.difficulty),
         rerolled_at = now()
   where id = roll.id returning * into roll;
  if currency is not null then
    spend := public.spend_meta_currency(sheet.id, 'vontade', 1, 'Rerrolagem de Vontade (Caçador)');
  elsif exists (select 1 from jsonb_array_elements(coalesce(template_schema -> 'fields', '[]'::jsonb)) as fields(field)
                 where field ->> 'id' = 'vontade_superficial' and field ->> 'kind' = 'number') then
    spend := public.adjust_sheet_number(sheet.id, 'vontade_superficial', 1, 'Rerrolagem de Vontade (Caçador)');
  else
    raise exception 'the sheet has no Willpower to spend' using errcode = '22023';
  end if;
  update public.hunter_roll_records set willpower_event_id = (spend -> 'event' ->> 'id')::bigint
   where id = roll.id returning * into roll;
  sheet.values := spend -> 'sheet' -> 'values';
  -- A reroll that turns the test into a failure with a Desperation 1 enters Aflição at once,
  -- the same outcome record_hunter_roll gives a first roll (pp. 127-128).
  if coalesce((roll.outcome ->> 'desperation_ones')::integer, 0) > 0
     and not coalesce((roll.outcome ->> 'success')::boolean, false) then
    perform set_config('rpg.atomic_adjustment', 'on', true);
    update public.character_sheets set values = values || '{"em_desespero": true}'::jsonb where id = sheet.id returning * into sheet;
    perform set_config('rpg.atomic_adjustment', 'off', true);
    update public.hunter_roll_records set resolution = 'despair', resolved_by = auth.uid(), resolved_at = now(),
           outcome = outcome || '{"final_success": false}'::jsonb where id = roll.id returning * into roll;
    insert into public.hunter_events (campaign_id, cell_id, sheet_id, roll_id, actor_id, kind)
    values (roll.campaign_id, roll.cell_id, sheet.id, roll.id, auth.uid(), 'despair');
  end if;
  return jsonb_build_object('roll', to_jsonb(roll), 'willpower_spent', true, 'sheet_values', sheet.values);
end;
$$;
revoke all on function public.reroll_hunter_roll(uuid, integer[]) from public, anon;
grant execute on function public.reroll_hunter_roll(uuid, integer[]) to authenticated;
