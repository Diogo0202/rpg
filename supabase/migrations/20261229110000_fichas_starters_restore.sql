-- Correções achadas na frente C (pré-requisito de FIC-08/09 e FIC-17).

-- 1. O starter V5 tem um caso com 110 opções (Disciplina do Caitiff). O limite passa a
--    128 por caso, o mesmo da API (models.py) e do validador de backup da web.
create or replace function private.validate_sheet_template_dependencies(p_schema jsonb)
returns void
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  field_definition jsonb;
  dependency jsonb;
  controller_id text;
  controller jsonb;
  option_case jsonb;
  case_value text;
  option_value jsonb;
  seen_cases text[];
  seen_options text[];
  field_count integer;
  key_count integer;
begin
  if jsonb_typeof(p_schema -> 'fields') is distinct from 'array' then
    raise exception 'template schema must contain a fields array';
  end if;
  select count(*) into field_count from jsonb_array_elements(p_schema -> 'fields');
  if field_count > 200 or (
    select count(distinct field ->> 'id') from jsonb_array_elements(p_schema -> 'fields') as fields(field)
  ) <> field_count then
    raise exception 'template fields must have unique ids and at most 200 fields';
  end if;

  for field_definition in select field from jsonb_array_elements(p_schema -> 'fields') as fields(field)
  loop
    dependency := field_definition -> 'depends_on';
    if dependency is null or jsonb_typeof(dependency) = 'null' then
      continue;
    end if;
    if jsonb_typeof(dependency) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(dependency)) <> 2
       or not (dependency ? 'field_id' and dependency ? 'cases')
       or field_definition ->> 'kind' <> 'select'
       or field_definition -> 'options' is distinct from '[]'::jsonb
       or jsonb_typeof(dependency -> 'field_id') is distinct from 'string'
       or (dependency ->> 'field_id') !~ '^[a-z][a-z0-9_]{1,63}$'
       or jsonb_typeof(dependency -> 'cases') is distinct from 'array'
       or jsonb_array_length(dependency -> 'cases') < 1
       or jsonb_array_length(dependency -> 'cases') > 100 then
      raise exception 'invalid dependency declaration for field %', field_definition ->> 'id';
    end if;

    controller_id := dependency ->> 'field_id';
    if controller_id = field_definition ->> 'id' then
      raise exception 'a field cannot depend on itself: %', controller_id;
    end if;
    select field into controller
      from jsonb_array_elements(p_schema -> 'fields') as fields(field)
     where field ->> 'id' = controller_id
     limit 1;
    if controller is null or controller ->> 'kind' <> 'select' then
      raise exception 'dependency controller must be an existing select field: %', controller_id;
    end if;

    seen_cases := array[]::text[];
    for option_case in select value from jsonb_array_elements(dependency -> 'cases')
    loop
      if jsonb_typeof(option_case) is distinct from 'object'
         or (select count(*) from jsonb_object_keys(option_case)) <> 2
         or not (option_case ? 'equals' and option_case ? 'options')
         or jsonb_typeof(option_case -> 'equals') is distinct from 'string'
         or char_length(option_case ->> 'equals') not between 1 and 160
         or jsonb_typeof(option_case -> 'options') is distinct from 'array'
         or jsonb_array_length(option_case -> 'options') < 1
         or jsonb_array_length(option_case -> 'options') > 128 then
        raise exception 'invalid dependency case for field %', field_definition ->> 'id';
      end if;
      case_value := option_case ->> 'equals';
      if controller -> 'depends_on' is null or jsonb_typeof(controller -> 'depends_on') = 'null' then
        if not (coalesce(controller -> 'options', '[]'::jsonb) @> jsonb_build_array(to_jsonb(case_value))) then
          raise exception 'dependency case value is not an option of controller %', controller_id;
        end if;
      elsif not exists (
        select 1
          from jsonb_array_elements(controller -> 'depends_on' -> 'cases') as parent_cases(value)
          cross join jsonb_array_elements(parent_cases.value -> 'options') as parent_options(value)
         where parent_options.value = to_jsonb(case_value)
      ) then
        raise exception 'dependency case value is not a possible option of controller %', controller_id;
      end if;
      if case_value = any(seen_cases) then
        raise exception 'dependency case values must be unique for field %', field_definition ->> 'id';
      end if;
      seen_cases := array_append(seen_cases, case_value);
      seen_options := array[]::text[];
      for option_value in select value from jsonb_array_elements(option_case -> 'options')
      loop
        if jsonb_typeof(option_value) is distinct from 'string'
           or char_length(option_value #>> '{}') not between 1 and 160
           or (option_value #>> '{}') = any(seen_options) then
          raise exception 'dependency options must be unique nonempty strings of at most 160 characters';
        end if;
        seen_options := array_append(seen_options, option_value #>> '{}');
      end loop;
    end loop;
  end loop;

  if exists (
    with recursive dependency_walk(start_id, current_id, path, has_cycle) as (
      select field ->> 'id', field ->> 'id', array[field ->> 'id'], false
        from jsonb_array_elements(p_schema -> 'fields') as fields(field)
      union all
      select walk.start_id, parent.field_id, walk.path || parent.field_id,
             parent.field_id = any(walk.path)
        from dependency_walk walk
        join jsonb_array_elements(p_schema -> 'fields') as fields(field)
          on field ->> 'id' = walk.current_id
        cross join lateral jsonb_to_record(field -> 'depends_on') as parent(field_id text, cases jsonb)
       where jsonb_typeof(field -> 'depends_on') = 'object'
         and not walk.has_cycle
         and cardinality(walk.path) <= field_count
    )
    select 1 from dependency_walk where has_cycle
  ) then
    raise exception 'circular field dependencies are not allowed';
  end if;
end;
$$;

-- 2. Restaurar uma ficha de O Um Anel v3 não recria o inventário inicial.
create or replace function private.one_ring_create_inventory()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare template_schema jsonb; prepared jsonb; item jsonb; ordinal integer:=0;
begin
 select schema into template_schema from public.system_templates where id=new.template_id and campaign_id=new.campaign_id and status='approved';
 if not private.one_ring_v3(template_schema) then return new; end if;
 -- Na restauração o inventário vem do arquivo; criar o inicial duplicaria os itens.
 -- A marca só deixa de acrescentar itens: a_one_ring_creation continua validando a ficha.
 if current_setting('rpg.restoring_backup',true)='on' then return new; end if;
 prepared:=private.one_ring_creation(new.values,new.name);
 for item in select x from jsonb_array_elements(prepared->'inventory') x loop
  insert into public.character_inventory(sheet_id,campaign_id,name,category,quantity,acquired,equipped,damage_bonus,protection,custom_values,sort_order)
   values(new.id,new.campaign_id,item->>'name',item->>'category',1,true,true,(item->>'damage_bonus')::integer,(item->>'protection')::integer,item->'custom_values',ordinal);
  ordinal:=ordinal+1;
 end loop;
 return new;
end $$;

-- 3. Restauração de backup.
-- Arquivos v1 antigos não trazem os limites nem a privacidade dos campos. Chave ausente
-- no arquivo é aceita; chave presente precisa repetir o modelo aprovado (ou o padrão,
-- quando o modelo a omite). Os valores são validados pelos triggers contra o modelo.
create or replace function private.sheet_backup_fields_match(p_template jsonb, p_backup jsonb)
returns boolean
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public
as $$
declare
  approved jsonb := public.normalize_sheet_backup_fields(p_template);
  filed jsonb := public.normalize_sheet_backup_fields(p_backup);
  expected jsonb;
  received jsonb;
  optional_key text;
  fallback jsonb;
begin
  if approved is null or filed is null or jsonb_array_length(approved) <> jsonb_array_length(filed) then
    return false;
  end if;
  for field_index in 0 .. jsonb_array_length(approved) - 1 loop
    expected := approved -> field_index;
    received := filed -> field_index;
    if jsonb_typeof(expected) = 'object' and jsonb_typeof(received) = 'object' then
      foreach optional_key in array array['min','max','max_length','min_items','max_items','item_options','paired_with','private'] loop
        fallback := case optional_key when 'private' then 'false'::jsonb else 'null'::jsonb end;
        if received ? optional_key
           and received -> optional_key is distinct from coalesce(expected -> optional_key, fallback) then
          return false;
        end if;
        expected := expected - optional_key;
        received := received - optional_key;
      end loop;
    end if;
    if expected is distinct from received then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function private.sheet_backup_fields_match(jsonb, jsonb) from public, anon;
grant execute on function private.sheet_backup_fields_match(jsonb, jsonb) to authenticated;

create or replace function public.restore_character_backup(p_campaign_id uuid,p_template_id uuid,p_backup jsonb)
returns public.character_sheets
language plpgsql security invoker set search_path=pg_catalog,public,auth as $$
declare template_schema jsonb; result public.character_sheets; inventory jsonb; item jsonb;
begin
  if auth.uid() is null then raise exception 'session required' using errcode='42501'; end if;
  if p_backup is null or jsonb_typeof(p_backup)<>'object' or octet_length(p_backup::text)>1048576
    or p_backup->>'format' is distinct from 'rpg-nexus-sheet'
    or p_backup->>'format_version' is distinct from '1'
    or jsonb_typeof(p_backup->'name') is distinct from 'string'
    or jsonb_typeof(p_backup->'values') is distinct from 'object'
    or jsonb_typeof(p_backup->'effects') is distinct from 'array' then
    raise exception 'invalid backup format';
  end if;
  select schema into template_schema from public.system_templates
    where id=p_template_id and campaign_id=p_campaign_id and status='approved';
  if not found or jsonb_typeof(template_schema->'fields') is distinct from 'array'
    or jsonb_typeof(p_backup->'template'->'fields') is distinct from 'array'
    or not private.sheet_backup_fields_match(template_schema->'fields',p_backup->'template'->'fields') then
    raise exception 'an identical approved campaign template is required';
  end if;
  inventory:=coalesce(p_backup->'inventory','[]'::jsonb);
  if jsonb_typeof(inventory)<>'array' or jsonb_array_length(inventory)>500 then raise exception 'invalid inventory'; end if;
  perform set_config('rpg.restoring_backup','on',true);
  insert into public.character_sheets(campaign_id,template_id,owner_id,name,values,effects)
    values(p_campaign_id,p_template_id,auth.uid(),p_backup->>'name',p_backup->'values',p_backup->'effects') returning * into result;
  perform set_config('rpg.restoring_backup','off',true);
  for item in select value from jsonb_array_elements(inventory) loop
    if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'name') is distinct from 'string'
      or jsonb_typeof(item->'notes') is distinct from 'string'
      or jsonb_typeof(item->'acquired') is distinct from 'boolean'
      or jsonb_typeof(item->'equipped') is distinct from 'boolean'
      or (item ? 'damage_type' and coalesce(item->>'damage_type','') not in ('superficial','aggravated')) then
      raise exception 'invalid inventory item';
    end if;
    insert into public.character_inventory(sheet_id,campaign_id,name,category,quantity,resource_cost,damage_bonus,damage_type,protection,notes,acquired,equipped,sort_order,custom_values)
      values(result.id,p_campaign_id,item->>'name',item->>'category',(item->>'quantity')::integer,(item->>'resource_cost')::integer,
        (item->>'damage_bonus')::integer,coalesce(item->>'damage_type','superficial'),(item->>'protection')::integer,item->>'notes',
        (item->>'acquired')::boolean,(item->>'equipped')::boolean,(item->>'sort_order')::integer,coalesce(item->'custom_values','{}'::jsonb));
  end loop;
  return result;
end;
$$;
