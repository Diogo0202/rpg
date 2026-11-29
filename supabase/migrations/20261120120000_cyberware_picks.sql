-- Cyberpunk RED: two new creation rule types, mirrored in backend/app/services/creation_rules.py and
-- frontend/mobile lib/cyberware.ts.
--   weighted_budget  sum(value x weight) must equal (or not exceed) the budget; skills that cost 2 per level.
--   cyberware_picks  implants from a catalog or homebrew "Nome (PH 7, 500eb, categoria[, requer X])", optionally
--                    placed on the body map with a " @ regiao" suffix;
--                    humanity = humanity_from x humanity_per_point - loss, options need their foundation and
--                    fit its slots, and the player's own picks fit `budget` (granted items are free once).
-- The previous entry points keep every older rule unchanged and never see the new types.

create or replace function private.weighted_budget_violations(p_schema jsonb, p_values jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  field_id text;
  spent numeric;
  broken boolean;
  violations text[] := array[]::text[];
begin
  for rule in select value from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]'::jsonb))
               where value ->> 'type' = 'weighted_budget' loop
    spent := 0;
    broken := false;
    for field_id in select value from jsonb_array_elements_text(rule -> 'fields') loop
      if p_values ? field_id and jsonb_typeof(p_values -> field_id) <> 'number' then broken := true; exit; end if;
      spent := spent + coalesce((p_values ->> field_id)::numeric, 0) * coalesce((rule -> 'weights' ->> field_id)::numeric, 1);
    end loop;
    if broken or spent > (rule ->> 'budget')::numeric
       or (coalesce((rule ->> 'exact')::boolean, true) and spent <> (rule ->> 'budget')::numeric) then
      violations := array_append(violations, rule ->> 'id');
    end if;
  end loop;
  return violations;
end;
$$;
revoke all on function private.weighted_budget_violations(jsonb, jsonb) from public;
grant execute on function private.weighted_budget_violations(jsonb, jsonb) to authenticated;

create or replace function private.cyberware_violations(p_schema jsonb, p_values jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  items jsonb;
  item text;
  entry jsonb;
  parts text[];
  free_items text[];
  found_at integer;
  loss numeric;
  cost numeric;
  foundation_slots jsonb;
  foundation_used jsonb;
  requirement text;
  expected numeric;
  broken boolean;
  slot record;
  entries jsonb;
  violations text[] := array[]::text[];
begin
  for rule in select value from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]'::jsonb))
               where value ->> 'type' = 'cyberware_picks' loop
    items := coalesce(p_values -> (rule ->> 'collection'), '[]'::jsonb);
    if jsonb_typeof(items) <> 'array' or exists (select 1 from jsonb_array_elements(items) where jsonb_typeof(value) <> 'string') then
      violations := array_append(violations, rule ->> 'id');
      continue;
    end if;
    free_items := private.granted_collection_items(p_schema, p_values, rule ->> 'collection');
    loss := 0; cost := 0; broken := false;
    entries := '[]'::jsonb;
    -- " @ braco_esq" places an implant on the body map and is not part of its name.
    for item in select btrim(regexp_replace(value, ' @ [a-z_]{2,40}$', '')) from jsonb_array_elements_text(items) loop
      select listed.value into entry from jsonb_array_elements(coalesce(rule -> 'catalog', '[]'::jsonb)) as listed(value)
       where lower(btrim(listed.value ->> 'name')) = lower(btrim(item)) limit 1;
      if entry is null and coalesce((rule ->> 'allow_homebrew')::boolean, false) then
        parts := regexp_match(btrim(item), '^(.+?) \(PH (\d{1,3}), (\d{1,7}) ?eb, ([a-z]+)(?:, requer ([^,()]+))?\)$');
        if parts is not null and parts[4] in ('moda', 'neural', 'optico', 'audio', 'interno', 'externo', 'membros', 'borgware') then
          entry := jsonb_build_object('name', btrim(parts[1]), 'humanity_loss', parts[2]::numeric, 'cost', parts[3]::numeric,
                                      'requires', nullif(btrim(coalesce(parts[5], '')), ''));
        end if;
      end if;
      if entry is null then broken := true; exit; end if;
      loss := loss + coalesce((entry ->> 'humanity_loss')::numeric, 0);
      found_at := array_position(free_items, item);
      if found_at is null then
        cost := cost + coalesce((entry ->> 'cost')::numeric, 0);
      else
        free_items := free_items[:found_at - 1] || free_items[found_at + 1:];
      end if;
      entries := entries || jsonb_build_array(entry);
    end loop;
    if not broken then
      foundation_slots := '{}'::jsonb;
      foundation_used := '{}'::jsonb;
      for entry in select value from jsonb_array_elements(entries) loop
        if coalesce((entry ->> 'slots')::numeric, 0) > 0 then
          foundation_slots := jsonb_set(foundation_slots, array[lower(btrim(entry ->> 'name'))],
            to_jsonb(coalesce((foundation_slots ->> lower(btrim(entry ->> 'name')))::numeric, 0) + (entry ->> 'slots')::numeric));
        end if;
      end loop;
      for entry in select value from jsonb_array_elements(entries) where nullif(value ->> 'requires', '') is not null loop
        requirement := lower(btrim(entry ->> 'requires'));
        if not foundation_slots ? requirement then broken := true; exit; end if;
        foundation_used := jsonb_set(foundation_used, array[requirement],
          to_jsonb(coalesce((foundation_used ->> requirement)::numeric, 0) + coalesce((entry ->> 'slot_cost')::numeric, 1)));
      end loop;
    end if;
    if not broken then
      for slot in select key, value from jsonb_each(foundation_used) loop
        if (slot.value #>> '{}')::numeric > (foundation_slots ->> slot.key)::numeric then broken := true; exit; end if;
      end loop;
    end if;
    expected := coalesce(case when jsonb_typeof(p_values -> (rule ->> 'humanity_from')) = 'number'
                              then (p_values ->> (rule ->> 'humanity_from'))::numeric end, 0)
                * coalesce((rule ->> 'humanity_per_point')::numeric, 10) - loss;
    if broken
       or coalesce(jsonb_typeof(p_values -> (rule ->> 'humanity_field')), '') <> 'number'
       or (p_values ->> (rule ->> 'humanity_field'))::numeric <> expected
       or (jsonb_typeof(rule -> 'budget') = 'number' and cost > (rule ->> 'budget')::numeric) then
      violations := array_append(violations, rule ->> 'id');
    end if;
  end loop;
  return violations;
end;
$$;
revoke all on function private.cyberware_violations(jsonb, jsonb) from public;
grant execute on function private.cyberware_violations(jsonb, jsonb) to authenticated;

-- Template validation: check the two new types here, hand every other rule to the previous entry point.
alter function private.validate_template_creation_rules(jsonb) rename to validate_template_creation_rules_pre_cpr;

create or replace function private.validate_template_creation_rules(p_schema jsonb)
returns void
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  field_id text;
  number_fields text[];
  kinds jsonb;
begin
  if jsonb_typeof(p_schema -> 'creation_rules') = 'array' then
    select coalesce(array_agg(field ->> 'id'), array[]::text[]) into number_fields
      from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field) where field ->> 'kind' = 'number';
    select coalesce(jsonb_object_agg(field ->> 'id', field ->> 'kind'), '{}'::jsonb) into kinds
      from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field) where jsonb_typeof(field -> 'id') = 'string';
    for rule in select value from jsonb_array_elements(p_schema -> 'creation_rules') loop
      if jsonb_typeof(rule) <> 'object' or rule ->> 'type' not in ('weighted_budget', 'cyberware_picks') then continue; end if;
      if coalesce(rule ->> 'id', '') !~ '^[a-z][a-z0-9_]{1,63}$' or jsonb_typeof(rule -> 'fields') <> 'array'
         or jsonb_array_length(rule -> 'fields') > 100 then
        raise exception 'invalid creation rule %', rule ->> 'id' using errcode = '22023';
      end if;
      for field_id in select value from jsonb_array_elements_text(rule -> 'fields') loop
        if not field_id = any(number_fields) then
          raise exception 'creation rule % references a non-number field %', rule ->> 'id', field_id using errcode = '22023';
        end if;
      end loop;
      if rule ->> 'type' = 'weighted_budget' then
        if jsonb_array_length(rule -> 'fields') < 1
           or jsonb_typeof(rule -> 'budget') <> 'number' or (rule ->> 'budget')::numeric not between 0 and 10000
           or (rule ? 'weights' and (jsonb_typeof(rule -> 'weights') <> 'object' or exists (
                 select 1 from jsonb_each(rule -> 'weights') as weights(key, value)
                  where jsonb_typeof(weights.value) <> 'number' or (weights.value #>> '{}')::numeric not between 0 and 100
                     or not (rule -> 'fields') ? weights.key)))
           or (rule ? 'exact' and jsonb_typeof(rule -> 'exact') not in ('boolean', 'null')) then
          raise exception 'invalid weighted_budget rule %', rule ->> 'id' using errcode = '22023';
        end if;
      else
        if kinds ->> (rule ->> 'collection') is distinct from 'collection'
           or kinds ->> (rule ->> 'humanity_field') is distinct from 'number'
           or kinds ->> (rule ->> 'humanity_from') is distinct from 'number'
           or (rule ? 'humanity_per_point' and (jsonb_typeof(rule -> 'humanity_per_point') <> 'number'
               or (rule ->> 'humanity_per_point')::numeric not between 1 and 100))
           or (rule ? 'budget' and jsonb_typeof(rule -> 'budget') not in ('number', 'null'))
           or (rule ? 'allow_homebrew' and jsonb_typeof(rule -> 'allow_homebrew') not in ('boolean', 'null'))
           or jsonb_typeof(coalesce(rule -> 'catalog', '[]'::jsonb)) <> 'array'
           or jsonb_array_length(coalesce(rule -> 'catalog', '[]'::jsonb)) > 300
           or exists (select 1 from jsonb_array_elements(coalesce(rule -> 'catalog', '[]'::jsonb)) as listed(entry)
                       where jsonb_typeof(listed.entry) <> 'object' or jsonb_typeof(listed.entry -> 'name') <> 'string'
                          or length(listed.entry ->> 'name') not between 1 and 80
                          or jsonb_typeof(listed.entry -> 'humanity_loss') <> 'number'
                          or (listed.entry ->> 'humanity_loss')::numeric not between 0 and 100
                          or jsonb_typeof(listed.entry -> 'cost') <> 'number'
                          or (listed.entry ->> 'cost')::numeric not between 0 and 1000000
                          or listed.entry ->> 'category' not in ('moda', 'neural', 'optico', 'audio', 'interno', 'externo', 'membros', 'borgware'))
           or (select count(*) from jsonb_array_elements(coalesce(rule -> 'catalog', '[]'::jsonb)))
              <> (select count(distinct lower(btrim(value ->> 'name'))) from jsonb_array_elements(coalesce(rule -> 'catalog', '[]'::jsonb))) then
          raise exception 'invalid cyberware_picks rule %', rule ->> 'id' using errcode = '22023';
        end if;
      end if;
    end loop;
    if (select count(*) from jsonb_array_elements(p_schema -> 'creation_rules'))
       <> (select count(distinct value ->> 'id') from jsonb_array_elements(p_schema -> 'creation_rules')) then
      raise exception 'creation rule ids must be unique' using errcode = '22023';
    end if;
    perform private.validate_template_creation_rules_pre_cpr(jsonb_set(p_schema, '{creation_rules}', coalesce((
      select jsonb_agg(listed.value order by listed.position)
        from jsonb_array_elements(p_schema -> 'creation_rules') with ordinality as listed(value, position)
       where not (jsonb_typeof(listed.value) = 'object' and listed.value ->> 'type' in ('weighted_budget', 'cyberware_picks'))), '[]'::jsonb)));
    return;
  end if;
  perform private.validate_template_creation_rules_pre_cpr(p_schema);
end;
$$;
revoke all on function private.validate_template_creation_rules(jsonb) from public;
grant execute on function private.validate_template_creation_rules(jsonb) to authenticated;
revoke all on function private.validate_template_creation_rules_pre_cpr(jsonb) from public;
grant execute on function private.validate_template_creation_rules_pre_cpr(jsonb) to authenticated;

-- Same chain as 20261029150000_demon_initial_choices.sql plus the two checks above.
create or replace function private.creation_rule_violations(p_schema jsonb, p_values jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
begin
  return private.creation_rule_violations_base(p_schema, p_values)
      || private.priority_point_violations(p_schema, p_values)
      || private.collection_point_violations(p_schema, p_values)
      || private.collection_catalog_violations(p_schema, p_values)
      || private.select_range_violations(p_schema, p_values)
      || private.specialty_violations(p_schema, p_values)
      || private.priority_choice_violations(p_schema, p_values)
      || private.weighted_budget_violations(p_schema, p_values)
      || private.cyberware_violations(p_schema, p_values);
end;
$$;
revoke all on function private.creation_rule_violations(jsonb, jsonb) from public;
grant execute on function private.creation_rule_violations(jsonb, jsonb) to authenticated;
