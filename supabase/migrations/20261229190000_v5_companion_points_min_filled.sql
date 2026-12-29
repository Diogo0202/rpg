-- FIC-15: espelho SQL de duas opções de collection_points (points_by e set_aside) e
-- da regra min_filled. A referência é backend/app/domain/creation_rules.py. Modelo
-- sem as chaves novas continua com a mesma conta de pontos.

create or replace function private.set_aside_items(p_schema jsonb, p_values jsonb, p_rule jsonb)
returns text[] language plpgsql immutable set search_path = pg_catalog, public, private as $$
declare
  items jsonb := p_values -> (p_rule ->> 'collection');
  extra text[];
  names text[];
begin
  if jsonb_typeof(p_rule -> 'set_aside') is distinct from 'object' or jsonb_typeof(items) is distinct from 'array' then
    return array[]::text[];
  end if;
  extra := private.granted_collection_items(p_schema, p_values, p_rule ->> 'collection');
  names := array(select lower(private.creation_item_name(name))
                   from jsonb_array_elements_text(p_rule -> 'set_aside' -> 'names') as listed(name));
  return array(select value #>> '{}' from jsonb_array_elements(items)
                where jsonb_typeof(value) = 'string' and not (value #>> '{}') = any(extra)
                  and lower(private.creation_item_name(value #>> '{}')) = any(names));
end;
$$;

create or replace function private.collection_point_violations(p_schema jsonb, p_values jsonb)
returns text[] language plpgsql immutable set search_path = pg_catalog, public, private as $$
declare
  rule jsonb;
  other jsonb;
  aside jsonb;
  items jsonb;
  extra text[];
  own_aside text[];
  spent numeric;
  total numeric;
  band_value numeric;
  violations text[] := array[]::text[];
begin
  for rule in select value from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]'::jsonb))
               where value ->> 'type' = 'collection_points' loop
    items := coalesce(p_values -> (rule ->> 'collection'), '[]'::jsonb);
    if jsonb_typeof(items) <> 'array'
       or exists (select 1 from jsonb_array_elements(items) where jsonb_typeof(value) <> 'string')
       or exists (select 1 from jsonb_array_elements_text(coalesce(rule -> 'fields', '[]'::jsonb)) as ids(id)
                   where p_values ? ids.id and jsonb_typeof(p_values -> ids.id) <> 'number') then
      violations := array_append(violations, rule ->> 'id');
      continue;
    end if;
    extra := private.granted_collection_items(p_schema, p_values, rule ->> 'collection');
    if exists (select 1 from jsonb_array_elements_text(items) as own(item)
                where not own.item = any(extra) and private.creation_item_points(own.item) = 0) then
      violations := array_append(violations, rule ->> 'id');
      continue;
    end if;

    total := (rule ->> 'points')::numeric;
    if jsonb_typeof(rule -> 'points_by') = 'object' then
      -- Como na API: campo ausente vale 0 e campo que não é número não entra em faixa.
      band_value := case
        when not p_values ? (rule -> 'points_by' ->> 'field') then 0
        when jsonb_typeof(p_values -> (rule -> 'points_by' ->> 'field')) = 'number'
          then (p_values ->> (rule -> 'points_by' ->> 'field'))::numeric
      end;
      total := total + coalesce((
        select (band.value -> 'add' ->> 'points')::numeric
          from jsonb_array_elements(rule -> 'points_by' -> 'bands') with ordinality as band(value, position)
         where band_value between (band.value ->> 'min')::numeric and (band.value ->> 'max')::numeric
         order by band.position limit 1), 0);
    end if;

    own_aside := private.set_aside_items(p_schema, p_values, rule);
    spent := coalesce((select sum(private.creation_item_points(own.item)) from jsonb_array_elements_text(items) as own(item)
                        where not own.item = any(extra) and not own.item = any(own_aside)), 0)
           + coalesce((select sum(coalesce((p_values ->> ids.id)::numeric, 0))
                         from jsonb_array_elements_text(coalesce(rule -> 'fields', '[]'::jsonb)) as ids(id)), 0);
    if spent > total or (coalesce((rule ->> 'exact')::boolean, true) and spent <> total) then
      violations := array_append(violations, rule ->> 'id');
      continue;
    end if;

    aside := rule -> 'set_aside';
    if jsonb_typeof(aside) is distinct from 'object' then continue; end if;
    if not coalesce(jsonb_typeof(p_values -> (aside ->> 'field')) = 'string'
                    and (aside -> 'equals') ? (p_values ->> (aside ->> 'field')), false) then
      if cardinality(own_aside) > 0 then violations := array_append(violations, rule ->> 'id'); end if;
      continue;
    end if;
    if (select count(distinct lower(private.creation_item_name(item))) from unnest(own_aside) as listed(item))
         <> cardinality(own_aside)
       or cardinality(own_aside) not between (aside ->> 'min')::integer and (aside ->> 'max')::integer then
      violations := array_append(violations, rule ->> 'id');
      continue;
    end if;
    select value into other from jsonb_array_elements(p_schema -> 'creation_rules')
     where value ->> 'type' = 'collection_points' and value ->> 'id' = aside ->> 'same_count_as' limit 1;
    if found and cardinality(private.set_aside_items(p_schema, p_values, other)) <> cardinality(own_aside) then
      violations := array_append(violations, rule ->> 'id');
    end if;
  end loop;
  return violations;
end;
$$;

-- min_filled: ao menos `min` alvos com texto. Espaço de qualquer tipo conta como vazio.
create or replace function private.min_filled_violations(p_schema jsonb, p_values jsonb)
returns text[] language sql immutable set search_path = pg_catalog, public, private as $$
  select coalesce(array_agg(rules.value ->> 'id' order by rules.position), array[]::text[])
    from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]'::jsonb)) with ordinality as rules(value, position)
   where rules.value ->> 'type' = 'min_filled'
     and (select count(*) from jsonb_array_elements_text(rules.value -> 'targets') as target(id)
           where jsonb_typeof(p_values -> target.id) = 'string'
             and (p_values ->> target.id) !~ '^[\s\u001c-\u001f\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'
         ) < (rules.value ->> 'min')::integer;
$$;

create or replace function private.creation_rule_violations(p_schema jsonb, p_values jsonb)
returns text[] language plpgsql immutable set search_path = pg_catalog, public, private as $$
begin
  return private.creation_rule_violations_base(p_schema, p_values)
      || private.priority_point_violations(p_schema, p_values)
      || private.collection_point_violations(p_schema, p_values)
      || private.collection_catalog_violations(p_schema, p_values)
      || private.select_range_violations(p_schema, p_values)
      || private.specialty_violations(p_schema, p_values)
      || private.priority_choice_violations(p_schema, p_values)
      || private.linear_limit_violations(p_schema, p_values)
      || private.min_filled_violations(p_schema, p_values);
end;
$$;

-- A validação do modelo ganha uma camada: confere as chaves novas e min_filled, e
-- entrega o restante à validação anterior.
alter function private.validate_template_creation_rules(jsonb) rename to validate_template_creation_rules_pre_companion;

create or replace function private.validate_template_creation_rules(p_schema jsonb)
returns void language plpgsql immutable set search_path = pg_catalog, public, private as $$
declare
  rule jsonb;
  band jsonb;
  spec jsonb;
  list_key text;
  limit_key text;
  number_value numeric;
begin
  if jsonb_typeof(p_schema -> 'creation_rules') is distinct from 'array' then
    perform private.validate_template_creation_rules_pre_companion(p_schema);
    return;
  end if;
  if jsonb_array_length(p_schema -> 'creation_rules') > 50 then
    raise exception 'creation_rules must be an array of at most 50 rules' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_schema -> 'creation_rules'))
     <> (select count(distinct value ->> 'id') from jsonb_array_elements(p_schema -> 'creation_rules')) then
    raise exception 'creation rule ids must be unique' using errcode = '22023';
  end if;

  for rule in select value from jsonb_array_elements(p_schema -> 'creation_rules') where jsonb_typeof(value) = 'object' loop
    if rule ->> 'type' = 'min_filled' then
      if coalesce(rule ->> 'id', '') !~ '^[a-z][a-z0-9_]{1,63}$'
         or coalesce(length(rule ->> 'label'), 0) not between 1 and 80
         or exists (select 1 from jsonb_object_keys(rule) as keys(key) where key not in ('type', 'id', 'label', 'targets', 'min', 'fields'))
         or (rule ? 'fields' and rule -> 'fields' <> '[]'::jsonb)
         or jsonb_typeof(rule -> 'targets') is distinct from 'array'
         or jsonb_typeof(rule -> 'min') is distinct from 'number' then
        raise exception 'invalid creation rule %', rule ->> 'id' using errcode = '22023';
      end if;
      number_value := (rule ->> 'min')::numeric;
      if jsonb_array_length(rule -> 'targets') not between 1 and 20
         or number_value <> trunc(number_value) or number_value < 1 or number_value > jsonb_array_length(rule -> 'targets')
         or (select count(distinct value) from jsonb_array_elements(rule -> 'targets')) <> jsonb_array_length(rule -> 'targets')
         or exists (select 1 from jsonb_array_elements(rule -> 'targets') as target(value)
                     where jsonb_typeof(target.value) <> 'string'
                        or not exists (select 1 from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field)
                                        where field ->> 'id' = target.value #>> '{}' and field ->> 'kind' = 'text')) then
        raise exception 'invalid creation rule %', rule ->> 'id' using errcode = '22023';
      end if;
    end if;

    if rule ->> 'type' <> 'collection_points' then continue; end if;

    spec := rule -> 'points_by';
    if spec is not null and spec <> 'null'::jsonb then
      if jsonb_typeof(spec) <> 'object'
         or not exists (select 1 from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field)
                         where field ->> 'id' = spec ->> 'field' and field ->> 'kind' = 'number')
         or jsonb_typeof(spec -> 'bands') is distinct from 'array' then
        raise exception 'invalid points_by in rule %', rule ->> 'id' using errcode = '22023';
      end if;
      if jsonb_array_length(spec -> 'bands') not between 1 and 20 then
        raise exception 'invalid points_by in rule %', rule ->> 'id' using errcode = '22023';
      end if;
      for band in select value from jsonb_array_elements(spec -> 'bands') loop
        if jsonb_typeof(band) <> 'object'
           or jsonb_typeof(band -> 'min') is distinct from 'number' or jsonb_typeof(band -> 'max') is distinct from 'number'
           or jsonb_typeof(band -> 'add') is distinct from 'object' then
          raise exception 'invalid points_by band in rule %', rule ->> 'id' using errcode = '22023';
        end if;
        if (band ->> 'min')::numeric > (band ->> 'max')::numeric
           or (select array_agg(key) from jsonb_object_keys(band -> 'add') as keys(key)) is distinct from array['points']
           or jsonb_typeof(band -> 'add' -> 'points') <> 'number' then
          raise exception 'invalid points_by band in rule %', rule ->> 'id' using errcode = '22023';
        end if;
        number_value := (band -> 'add' ->> 'points')::numeric;
        if number_value < 0 or number_value <> trunc(number_value) then
          raise exception 'invalid points_by band in rule %', rule ->> 'id' using errcode = '22023';
        end if;
      end loop;
    end if;

    spec := rule -> 'set_aside';
    if spec is null or spec = 'null'::jsonb then continue; end if;
    if jsonb_typeof(spec) <> 'object'
       or exists (select 1 from jsonb_object_keys(spec) as keys(key)
                   where key not in ('field', 'equals', 'names', 'min', 'max', 'same_count_as'))
       or not exists (select 1 from jsonb_array_elements(coalesce(p_schema -> 'fields', '[]'::jsonb)) as fields(field)
                       where field ->> 'id' = spec ->> 'field' and field ->> 'kind' = 'select') then
      raise exception 'invalid set_aside in rule %', rule ->> 'id' using errcode = '22023';
    end if;
    foreach list_key in array array['equals', 'names'] loop
      if jsonb_typeof(spec -> list_key) is distinct from 'array' then
        raise exception 'invalid set_aside in rule %', rule ->> 'id' using errcode = '22023';
      end if;
      if jsonb_array_length(spec -> list_key) not between 1 and (case list_key when 'equals' then 20 else 50 end)
         or exists (select 1 from jsonb_array_elements(spec -> list_key)
                     where jsonb_typeof(value) <> 'string' or length(value #>> '{}') < 1) then
        raise exception 'invalid set_aside in rule %', rule ->> 'id' using errcode = '22023';
      end if;
    end loop;
    foreach limit_key in array array['min', 'max'] loop
      if jsonb_typeof(spec -> limit_key) is distinct from 'number' then
        raise exception 'invalid set_aside in rule %', rule ->> 'id' using errcode = '22023';
      end if;
      number_value := (spec ->> limit_key)::numeric;
      if number_value <> trunc(number_value) or number_value > 20
         or number_value < (case limit_key when 'min' then 0 else 1 end) then
        raise exception 'invalid set_aside in rule %', rule ->> 'id' using errcode = '22023';
      end if;
    end loop;
    if (spec ->> 'min')::numeric > (spec ->> 'max')::numeric
       or (spec ->> 'same_count_as' is not null and not exists (
             select 1 from jsonb_array_elements(p_schema -> 'creation_rules') as others(other)
              where other ->> 'type' = 'collection_points' and other ->> 'id' = spec ->> 'same_count_as'
                and jsonb_typeof(other -> 'set_aside') = 'object')) then
      raise exception 'invalid set_aside in rule %', rule ->> 'id' using errcode = '22023';
    end if;
  end loop;

  perform private.validate_template_creation_rules_pre_companion(jsonb_set(p_schema, '{creation_rules}', coalesce((
    select jsonb_agg(listed.value order by listed.position)
      from jsonb_array_elements(p_schema -> 'creation_rules') with ordinality as listed(value, position)
     where listed.value ->> 'type' is distinct from 'min_filled'), '[]'::jsonb)));
end;
$$;

-- Funções de invoker chamadas pelos gatilhos da ficha e do modelo.
revoke all on function private.set_aside_items(jsonb, jsonb, jsonb), private.min_filled_violations(jsonb, jsonb),
  private.validate_template_creation_rules(jsonb) from public, anon;
grant execute on function private.set_aside_items(jsonb, jsonb, jsonb), private.min_filled_violations(jsonb, jsonb),
  private.validate_template_creation_rules(jsonb) to authenticated;
