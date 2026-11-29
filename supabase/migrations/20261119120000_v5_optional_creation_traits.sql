create or replace function private.collection_point_violations(p_schema jsonb, p_values jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  items jsonb;
  extra text[];
  spent numeric;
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
    spent := coalesce((select sum(private.creation_item_points(own.item)) from jsonb_array_elements_text(items) as own(item)
                        where not own.item = any(extra)), 0)
           + coalesce((select sum(coalesce((p_values ->> ids.id)::numeric, 0))
                         from jsonb_array_elements_text(coalesce(rule -> 'fields', '[]'::jsonb)) as ids(id)), 0);
    if p_schema ->> 'system_key' = 'vampire-v5'
       and rule ->> 'id' in ('vantagens_pontos', 'defeitos_pontos')
       and not exists (select 1 from jsonb_array_elements_text(items) as own(item) where not own.item = any(extra))
       and not exists (select 1 from jsonb_array_elements_text(coalesce(rule -> 'fields', '[]'::jsonb)) as ids(id)
                       where coalesce((p_values ->> ids.id)::numeric, 0) <> 0) then
      continue;
    end if;
    if spent > (rule ->> 'points')::numeric
       or (coalesce((rule ->> 'exact')::boolean, true) and spent <> (rule ->> 'points')::numeric) then
      violations := array_append(violations, rule ->> 'id');
    end if;
  end loop;
  return violations;
end;
$$;
revoke all on function private.collection_point_violations(jsonb, jsonb) from public;
grant execute on function private.collection_point_violations(jsonb, jsonb) to authenticated;
