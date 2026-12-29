-- Adds the linear_limits creation rule (M&M 3e): weighted sums of number fields and collection point
-- totals against a constant. The existing rule types cannot express one weighted budget or limits that
-- follow the power level. Mirrors backend/app/domain/creation_rules.py and shared/rules.

-- The previous validator stays for every other rule type; this entry point checks linear_limits and
-- hands the rest to it. Schemas without the new type reach it untouched.
alter function private.validate_template_creation_rules(jsonb) rename to validate_template_creation_rules_pre_linear;

create or replace function private.validate_template_creation_rules(p_schema jsonb)
returns void
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  check_row jsonb;
  term jsonb;
  number_fields text[];
  collection_fields text[];
  check_ids text[];
  cited text[];
  listed text[];
  weight numeric;
begin
  if jsonb_typeof(p_schema -> 'creation_rules') is distinct from 'array' then
    perform private.validate_template_creation_rules_pre_linear(p_schema);
    return;
  end if;
  if not exists (select 1 from jsonb_array_elements(p_schema -> 'creation_rules') where value ->> 'type' = 'linear_limits') then
    perform private.validate_template_creation_rules_pre_linear(p_schema);
    return;
  end if;
  if jsonb_array_length(p_schema -> 'creation_rules') > 50 then
    raise exception 'creation_rules must be an array of at most 50 rules' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_schema -> 'creation_rules'))
     <> (select count(distinct value ->> 'id') from jsonb_array_elements(p_schema -> 'creation_rules')) then
    raise exception 'creation rule ids must be unique' using errcode = '22023';
  end if;
  number_fields := array(select field ->> 'id' from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field)
                          where field ->> 'kind' = 'number');
  collection_fields := array(select field ->> 'id' from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field)
                              where field ->> 'kind' = 'collection');

  for rule in select value from jsonb_array_elements(p_schema -> 'creation_rules') where value ->> 'type' = 'linear_limits' loop
    if coalesce(rule ->> 'id', '') !~ '^[a-z][a-z0-9_]{1,63}$'
       or jsonb_typeof(rule -> 'fields') is distinct from 'array'
       or jsonb_typeof(rule -> 'checks') is distinct from 'array' then
      raise exception 'invalid creation rule %', rule ->> 'id' using errcode = '22023';
    end if;
    if jsonb_array_length(rule -> 'fields') > 100 or jsonb_array_length(rule -> 'checks') not between 1 and 60
       or exists (select 1 from jsonb_array_elements(rule -> 'fields') where jsonb_typeof(value) <> 'string') then
      raise exception 'invalid creation rule %', rule ->> 'id' using errcode = '22023';
    end if;
    check_ids := array[]::text[];
    cited := array[]::text[];
    for check_row in select value from jsonb_array_elements(rule -> 'checks') loop
      if jsonb_typeof(check_row) is distinct from 'object'
         or jsonb_typeof(check_row -> 'id') is distinct from 'string'
         or length(check_row ->> 'id') not between 2 and 64
         or check_row ->> 'id' = any(check_ids)
         or coalesce(check_row ->> 'relation', '') not in ('max', 'equal')
         or jsonb_typeof(check_row -> 'constant') is distinct from 'number'
         or jsonb_typeof(check_row -> 'terms') is distinct from 'array' then
        raise exception 'invalid check in rule %', rule ->> 'id' using errcode = '22023';
      end if;
      weight := (check_row ->> 'constant')::numeric;
      if weight <> trunc(weight) or weight not between -10000 and 10000
         or jsonb_array_length(check_row -> 'terms') not between 1 and 100 then
        raise exception 'invalid check in rule %', rule ->> 'id' using errcode = '22023';
      end if;
      check_ids := array_append(check_ids, check_row ->> 'id');
      for term in select value from jsonb_array_elements(check_row -> 'terms') loop
        if jsonb_typeof(term) is distinct from 'object' or jsonb_typeof(term -> 'weight') is distinct from 'number' then
          raise exception 'invalid term in rule %', rule ->> 'id' using errcode = '22023';
        end if;
        weight := (term ->> 'weight')::numeric;
        -- A JSON null counts as absent, so serialised optional keys stay valid.
        if weight = 0 or weight <> trunc(weight) or weight not between -100 and 100
           or (term ->> 'field' is null) = (term ->> 'collection' is null) then
          raise exception 'invalid term in rule %', rule ->> 'id' using errcode = '22023';
        end if;
        if term ->> 'field' is not null then
          if jsonb_typeof(term -> 'field') <> 'string' or not coalesce(term ->> 'field' = any(number_fields), false) then
            raise exception 'creation rule % references a non-number field %', rule ->> 'id', term ->> 'field' using errcode = '22023';
          end if;
          cited := array_append(cited, term ->> 'field');
        elsif jsonb_typeof(term -> 'collection') <> 'string' or not coalesce(term ->> 'collection' = any(collection_fields), false) then
          raise exception 'creation rule % counts a field that is not a collection', rule ->> 'id' using errcode = '22023';
        end if;
      end loop;
    end loop;
    listed := array(select value from jsonb_array_elements_text(rule -> 'fields') order by 1);
    if listed is distinct from array(select distinct entry from unnest(cited) as entry order by 1) then
      raise exception 'linear_limits rule % must list exactly the number fields its terms cite', rule ->> 'id' using errcode = '22023';
    end if;
  end loop;

  perform private.validate_template_creation_rules_pre_linear(jsonb_set(p_schema, '{creation_rules}', coalesce((
    select jsonb_agg(listed_rule.value order by listed_rule.position)
      from jsonb_array_elements(p_schema -> 'creation_rules') with ordinality as listed_rule(value, position)
     where listed_rule.value ->> 'type' is distinct from 'linear_limits'), '[]'::jsonb)));
end;
$$;
revoke all on function private.validate_template_creation_rules(jsonb) from public;
grant execute on function private.validate_template_creation_rules(jsonb) to authenticated;
revoke all on function private.validate_template_creation_rules_pre_linear(jsonb) from public;
grant execute on function private.validate_template_creation_rules_pre_linear(jsonb) to authenticated;

-- Violated linear_limits rule ids.
create or replace function private.linear_limit_violations(p_schema jsonb, p_values jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  check_row jsonb;
  term jsonb;
  held jsonb;
  totals jsonb;
  source text;
  amount numeric;
  total numeric;
  bad boolean;
  violations text[] := array[]::text[];
begin
  for rule in select value from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]'::jsonb))
               where value ->> 'type' = 'linear_limits' loop
    bad := false;
    totals := '{}'::jsonb;  -- each collection is read once per rule
    for check_row in select value from jsonb_array_elements(rule -> 'checks') loop
      total := 0;
      for term in select value from jsonb_array_elements(check_row -> 'terms') loop
        source := term ->> 'field';
        if source is not null then
          held := p_values -> source;
          if held is null or jsonb_typeof(held) = 'null' then continue; end if;
          if jsonb_typeof(held) <> 'number' then bad := true; exit; end if;
          amount := (held #>> '{}')::numeric;
          -- The bound keeps weight x value from overflowing numeric on hostile input.
          if amount <> trunc(amount) or abs(amount) > 1000000000000000 then bad := true; exit; end if;
        else
          source := term ->> 'collection';
          if not totals ? source then
            held := p_values -> source;
            if held is null or jsonb_typeof(held) = 'null' then held := '[]'::jsonb; end if;
            if jsonb_typeof(held) <> 'array' then bad := true; exit; end if;
            if exists (select 1 from jsonb_array_elements(held) as items(item)
                        where jsonb_typeof(items.item) <> 'string' or private.creation_item_points(items.item #>> '{}') = 0) then
              bad := true;
              exit;
            end if;
            totals := jsonb_set(totals, array[source], to_jsonb(coalesce((
              select sum(private.creation_item_points(items.item)) from jsonb_array_elements_text(held) as items(item)), 0)));
          end if;
          amount := (totals ->> source)::numeric;
        end if;
        total := total + (term ->> 'weight')::numeric * amount;
      end loop;
      if bad then exit; end if;
      if (case when check_row ->> 'relation' = 'equal' then total <> (check_row ->> 'constant')::numeric
              else total > (check_row ->> 'constant')::numeric end) then
        bad := true;
        exit;
      end if;
    end loop;
    if bad then violations := array_append(violations, rule ->> 'id'); end if;
  end loop;
  return violations;
end;
$$;
revoke all on function private.linear_limit_violations(jsonb, jsonb) from public;
grant execute on function private.linear_limit_violations(jsonb, jsonb) to authenticated;

-- Same entry point as 20261029150000_demon_initial_choices.sql, plus linear_limits.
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
      || private.linear_limit_violations(p_schema, p_values);
end;
$$;
revoke all on function private.creation_rule_violations(jsonb, jsonb) from public;
grant execute on function private.creation_rule_violations(jsonb, jsonb) to authenticated;
