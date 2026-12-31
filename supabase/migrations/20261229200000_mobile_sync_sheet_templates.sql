-- FIC-10: o sync do celular revalidava o modelo aprovado com uma lista antiga de dez
-- chaves por campo, e recusava criar e editar ficha em oito dos nove modelos base.
-- O modelo aprovado já passou pelos gatilhos de system_templates, então a ficha não o
-- revalida (o desvio de O Um Anel fica redundante). Na criação e edição de modelo pelo
-- sync a validação continua, sem a lista de chaves: os gatilhos da tabela conferem
-- limites, recursos, textos e regras.

CREATE OR REPLACE FUNCTION private.mobile_sync_validate_template_schema(p_schema jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  field_definition jsonb;
  field_count integer;
  name_markers integer;
  field_kind text;
begin
  if jsonb_typeof(p_schema) is distinct from 'object' or jsonb_typeof(p_schema->'fields') is distinct from 'array' then
    raise exception 'template schema must be an object with a fields array';
  end if;
  select count(*) into field_count from jsonb_array_elements(p_schema->'fields');
  if field_count<1 or field_count>200 then raise exception 'template must have between 1 and 200 fields'; end if;
  if p_schema ? 'name' and (jsonb_typeof(p_schema->'name') is distinct from 'string' or char_length(p_schema->>'name') not between 3 and 120) then
    raise exception 'template schema name is invalid';
  end if;
  if p_schema ? 'version' and ((p_schema->>'version') !~ '^[1-9][0-9]*$' or (p_schema->>'version')::numeric>2147483647) then
    raise exception 'template schema version is invalid';
  end if;
  if p_schema ? 'system_key' and jsonb_typeof(p_schema->'system_key') not in ('string','null') then raise exception 'template system key is invalid'; end if;
  if p_schema ? 'system_key' and jsonb_typeof(p_schema->'system_key')='string' and char_length(p_schema->>'system_key')>80 then raise exception 'template system key is too long'; end if;
  if p_schema ? 'rules_profile_version' and jsonb_typeof(p_schema->'rules_profile_version') not in ('number','null') then raise exception 'template rules profile version is invalid'; end if;
  if p_schema ? 'rules_profile_version' and jsonb_typeof(p_schema->'rules_profile_version')='number'
     and ((p_schema->>'rules_profile_version') !~ '^[1-9][0-9]*$' or (p_schema->>'rules_profile_version')::numeric>2147483647) then raise exception 'template rules profile version is invalid'; end if;
  select count(*) into name_markers from jsonb_array_elements(p_schema->'fields') f(value) where f.value->'character_name'='true'::jsonb;
  if name_markers>1 then raise exception 'only one character name field is allowed'; end if;
  for field_definition in select value from jsonb_array_elements(p_schema->'fields') loop
    field_kind:=field_definition->>'kind';
    if jsonb_typeof(field_definition) is distinct from 'object'
       or jsonb_typeof(field_definition->'id') is distinct from 'string'
       or (field_definition->>'id') !~ '^[a-z][a-z0-9_]{1,63}$'
       or jsonb_typeof(field_definition->'label') is distinct from 'string'
       or char_length(field_definition->>'label') not between 1 and 120
       or field_kind not in ('text','number','select','checkbox','collection','formula','roll')
       or (field_definition ? 'required' and jsonb_typeof(field_definition->'required') is distinct from 'boolean')
       or (field_definition ? 'options' and jsonb_typeof(field_definition->'options') is distinct from 'array')
       or (field_definition ? 'options' and jsonb_array_length(field_definition->'options')>100)
       or (field_definition ? 'options' and exists(select 1 from jsonb_array_elements(field_definition->'options') o(value) where jsonb_typeof(o.value) is distinct from 'string'))
       or (field_definition ? 'expression' and jsonb_typeof(field_definition->'expression') not in ('string','null'))
       or (jsonb_typeof(field_definition->'expression')='string' and char_length(field_definition->>'expression')>120)
       or (field_definition ? 'creation_step' and jsonb_typeof(field_definition->'creation_step') not in ('string','null'))
       or (jsonb_typeof(field_definition->'creation_step')='string' and field_definition->>'creation_step' not in ('identity','attributes','skills','traits','resources','story','other'))
       or (field_definition ? 'identity_kind' and jsonb_typeof(field_definition->'identity_kind') not in ('string','null'))
       or (jsonb_typeof(field_definition->'identity_kind')='string' and field_definition->>'identity_kind' not in ('race','subrace','clan','predator','creed','lineage','origin','archetype'))
       or (field_definition ? 'character_name' and jsonb_typeof(field_definition->'character_name') is distinct from 'boolean') then
      raise exception 'invalid template field';
    end if;
    if (field_definition->>'character_name')::boolean is true and field_kind<>'text' then raise exception 'character name field must be text'; end if;
    if field_kind='select' and (field_definition->'depends_on' is null or jsonb_typeof(field_definition->'depends_on')='null')
       and coalesce(jsonb_array_length(field_definition->'options'),0)=0 then raise exception 'select field needs options'; end if;
    if field_definition->'depends_on' is not null and jsonb_typeof(field_definition->'depends_on')<>'null' and field_kind<>'select' then
      raise exception 'only select fields may declare dependencies';
    end if;
    if field_definition->'depends_on' is not null and jsonb_typeof(field_definition->'depends_on')<>'null'
       and coalesce(field_definition->'options','[]'::jsonb)<>'[]'::jsonb then raise exception 'dependent selects cannot have static options'; end if;
    if field_kind in ('formula','roll') and (jsonb_typeof(field_definition->'expression') is distinct from 'string' or btrim(field_definition->>'expression')='') then
      raise exception 'formula and roll fields need expressions';
    end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(p_schema->'fields') f(value))<>field_count then raise exception 'template field IDs must be unique'; end if;
  perform private.validate_sheet_template_dependencies(p_schema);
end;
$function$;

CREATE OR REPLACE FUNCTION private.mobile_sync_apply_one(p_campaign uuid, p_user uuid, p_operation jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
declare
  entity text := p_operation->>'entity_type';
  action_name text := p_operation->>'action';
  entity_id uuid := (p_operation->>'entity_id')::uuid;
  base_version bigint := (p_operation->>'base_version')::bigint;
  allowed text[] := private.mobile_sync_field_allowlist(entity);
  changes jsonb := coalesce(p_operation->'changes','[]'::jsonb);
  current_row jsonb;
  candidate jsonb := '{}'::jsonb;
  change jsonb;
  path_parts text[];
  path_text text;
  root_field text;
  before_exists boolean;
  after_exists boolean;
  current_value jsonb;
  seen_paths text[] := '{}';
  fields text[];
  columns_sql text;
  values_sql text;
  field_name text;
  campaign_field text;
  version_value bigint;
  new_row jsonb;
  affected integer;
  record_owner uuid;
  model_schema jsonb;
  name_field_id text;
  canonical_name text;
  name_changed boolean := false;
begin
  if auth.uid() is null or auth.uid() is distinct from p_user then raise exception 'authenticated actor mismatch' using errcode='42501'; end if;
  if allowed is null or cardinality(allowed)=0 or action_name not in ('create','update','delete') or jsonb_typeof(changes) <> 'array'
     or jsonb_array_length(changes) > 200 then
    return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','unsupported operation');
  end if;
  if entity='campaigns' then campaign_field := 'id';
  elsif entity='map_pins' then campaign_field := 'map_id';
  else campaign_field := 'campaign_id'; end if;
  if entity='campaigns' and entity_id<>p_campaign then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id'); end if;

  if action_name='create' then
    if base_version <> 0 then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id'); end if;
    for change in select value from jsonb_array_elements(changes) loop
      path_parts := array(select jsonb_array_elements_text(change->'path'));
      path_text := array_to_string(path_parts,E'\x1f');
      if jsonb_typeof(change->'path')<>'array' or jsonb_typeof(change->'before')<>'object' or jsonb_typeof(change->'after')<>'object'
         or jsonb_typeof(change->'before'->'exists')<>'boolean' or jsonb_typeof(change->'after'->'exists')<>'boolean'
         or cardinality(path_parts)<1 or cardinality(path_parts)>12 or not (path_parts[1] = any(allowed))
         or exists(select 1 from unnest(path_parts) p where p='' or p ~ '^[0-9]+$' or p in ('__proto__','prototype','constructor'))
         or exists(select 1 from unnest(seen_paths) prior where prior=path_text or prior like path_text||E'\x1f%' or path_text like prior||E'\x1f%')
         or (change->'before'->>'exists')::boolean
         or not (change->'after'->>'exists')::boolean or not (change->'after' ? 'value') then
        return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','invalid create fields');
      end if;
      seen_paths:=array_append(seen_paths,path_text);
      candidate := private.mobile_sync_patch(candidate,path_parts,true,change->'after'->'value');
    end loop;
    candidate := candidate || jsonb_build_object('id',entity_id,'sync_version',1);
    if entity='campaigns' then
      candidate := candidate || jsonb_build_object('owner_id',p_user);
    elsif entity='character_sheets' then
      candidate := candidate || jsonb_build_object('campaign_id',p_campaign,'owner_id',p_user);
    elsif entity='system_templates' then
      candidate := candidate || jsonb_build_object('campaign_id',p_campaign,'owner_id',p_user,'status','needs_review','version',1);
      canonical_name:=nullif(btrim(candidate->>'name'),'');
      if canonical_name is null then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','template name is required'); end if;
      candidate:=jsonb_set(candidate,'{name}',to_jsonb(canonical_name),true);
      perform private.mobile_sync_validate_template_schema(candidate->'schema');
    elsif entity in ('world_entities','world_relations') then
      candidate := candidate || jsonb_build_object('campaign_id',p_campaign,'created_by',p_user);
    elsif entity='character_inventory' or entity='maps' or entity='campaign_sessions' or entity='campaign_factions' or entity='campaign_events' or entity='combat_sessions' then
      candidate := candidate || jsonb_build_object('campaign_id',p_campaign);
    end if;
    if entity='character_inventory' then
      candidate := candidate || jsonb_build_object('campaign_id',p_campaign);
    elsif entity='map_pins' then
      candidate := candidate || jsonb_build_object('campaign_id',p_campaign);
    end if;
    if entity='campaigns' and entity_id <> p_campaign then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id'); end if;

    if private.mobile_sync_entity_was_deleted(p_campaign,entity,entity_id) then
      return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','deleted entity ids cannot be reused');
    end if;
    if entity='campaigns' then
      new_row:=private.mobile_sync_create_campaign(entity_id,candidate->>'name',candidate->>'description');
      return jsonb_build_object('status','applied','operation_id',p_operation->>'operation_id','record',new_row);
    end if;
    if entity='character_sheets' then
      select schema into model_schema from public.system_templates where id=(candidate->>'template_id')::uuid and campaign_id=p_campaign and status='approved';
      if model_schema is null then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','an approved campaign template is required'); end if;
      if coalesce(model_schema->'rules_profile_version','null'::jsonb)<>'null'::jsonb and not private.one_ring_v3(model_schema) then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','template rules profile is unsupported for mobile sheets'); end if;
      select field->>'id' into name_field_id from jsonb_array_elements(coalesce(model_schema->'fields','[]'::jsonb)) f(field)
       where field->>'character_name'='true' and field->>'kind'='text' limit 1;
      if name_field_id is null then
        select field->>'id' into name_field_id from jsonb_array_elements(coalesce(model_schema->'fields','[]'::jsonb)) f(field)
         where field->>'id'='nome' and field->>'kind'='text' limit 1;
      end if;
      canonical_name:=nullif(btrim(candidate->>'name'),'');
      if canonical_name is null then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','sheet name is required'); end if;
      candidate:=jsonb_set(candidate,'{values}',coalesce(candidate->'values','{}'::jsonb)-array(select field->>'id' from jsonb_array_elements(coalesce(model_schema->'fields','[]'::jsonb)) f(field) where field->>'kind' in ('formula','roll')),true);
      if name_field_id is not null then candidate:=jsonb_set(candidate,array['values',name_field_id],to_jsonb(canonical_name),true); end if;
      candidate:=jsonb_set(candidate,'{name}',to_jsonb(canonical_name),true);
    end if;

    fields := array['id'];
    foreach field_name in array allowed loop
      if candidate ? field_name then fields := array_append(fields,field_name); end if;
    end loop;
    if entity not in ('campaigns','map_pins') then fields := array_append(fields,'campaign_id'); end if;
    if entity='campaigns' then fields := array_append(fields,'owner_id'); end if;
    if entity in ('character_sheets','system_templates') then fields := array_append(fields,'owner_id'); end if;
    if entity in ('world_entities','world_relations') then fields := array_append(fields,'created_by'); end if;
    select string_agg(format('%I',f),',') into columns_sql from unnest(fields) f;
    select string_agg(format('r.%I',f),',') into values_sql from unnest(fields) f;
    execute format('insert into public.%I as t (%s) select %s from jsonb_populate_record(null::public.%I,$1) r returning to_jsonb(t)',entity,columns_sql,values_sql,entity)
       into new_row using candidate;
    return jsonb_build_object('status','applied','operation_id',p_operation->>'operation_id','record',new_row);
  end if;

  if entity='campaigns' then
    execute 'select to_jsonb(t) from public.campaigns t where t.id=$1' into current_row using entity_id;
  else
    execute format('select to_jsonb(t) from public.%I t where t.id=$1 and t.campaign_id=$2',entity) into current_row using entity_id,p_campaign;
  end if;
  if current_row is null then
    return jsonb_build_object('status','denied','operation_id',p_operation->>'operation_id');
  end if;
  if entity='system_templates' and current_row->>'status'<>'needs_review' then
    return jsonb_build_object('status','denied','operation_id',p_operation->>'operation_id','message','only draft templates can sync');
  end if;
  version_value := coalesce((current_row->>'sync_version')::bigint,1);
  if action_name='delete' then
    if jsonb_array_length(changes) <> 0 or version_value <> base_version then
      return jsonb_build_object('status','conflict','operation_id',p_operation->>'operation_id','record',current_row,'conflicting_paths',jsonb_build_array(jsonb_build_array('sync_version')));
    end if;
    if entity='campaigns' then execute 'delete from public.campaigns where id=$1' using entity_id;
    else execute format('delete from public.%I where id=$1 and campaign_id=$2',entity) using entity_id,p_campaign; end if;
    get diagnostics affected = row_count;
    if affected=0 then return jsonb_build_object('status','denied','operation_id',p_operation->>'operation_id'); end if;
    return jsonb_build_object('status','applied','operation_id',p_operation->>'operation_id');
  end if;
  if action_name<>'update' or base_version<1 then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id'); end if;
  candidate := current_row;
  for change in select value from jsonb_array_elements(changes) loop
    path_parts := array(select jsonb_array_elements_text(change->'path'));
    if jsonb_typeof(change->'path')<>'array' or jsonb_typeof(change->'before')<>'object' or jsonb_typeof(change->'after')<>'object'
       or jsonb_typeof(change->'before'->'exists')<>'boolean' or jsonb_typeof(change->'after'->'exists')<>'boolean'
       or cardinality(path_parts)<1 or cardinality(path_parts)>12 then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id'); end if;
    root_field := path_parts[1];
    if not (root_field = any(allowed)) or root_field in ('id','campaign_id','owner_id','created_by','sync_version','version')
       or exists(select 1 from unnest(path_parts) p where p='' or p ~ '^[0-9]+$' or p in ('__proto__','prototype','constructor')) then
      return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','field is immutable or unsupported');
    end if;
    path_text := array_to_string(path_parts,E'\x1f');
    if exists(select 1 from unnest(seen_paths) prior where prior=path_text or prior like path_text||E'\x1f%' or path_text like prior||E'\x1f%') then
      return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','overlapping paths');
    end if;
    seen_paths := array_append(seen_paths,path_text);
    before_exists := (change->'before'->>'exists')::boolean;
    after_exists := (change->'after'->>'exists')::boolean;
    if (before_exists and not (change->'before' ? 'value')) or (after_exists and not (change->'after' ? 'value')) then
      return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id');
    end if;
    current_value := candidate #> path_parts;
    if (current_value is not null) is distinct from before_exists or (before_exists and current_value is distinct from change->'before'->'value') then
      if version_value<>base_version then seen_paths:=array_append(seen_paths,path_text||E'\x1e');
      else return jsonb_build_object('status','conflict','operation_id',p_operation->>'operation_id','record',current_row,'conflicting_paths',jsonb_build_array(to_jsonb(path_parts))); end if;
    end if;
    candidate := private.mobile_sync_patch(candidate,path_parts,after_exists,change->'after'->'value');
    if entity='character_sheets' and root_field='name' then name_changed:=true; end if;
  end loop;
  if version_value<>base_version then
    -- Fields whose before-image still matched are mergeable. Conflicting fields were marked above.
    if exists(select 1 from unnest(seen_paths) s where s like '%'||E'\x1e') then
      return jsonb_build_object('status','conflict','operation_id',p_operation->>'operation_id','record',current_row,'conflicting_paths',coalesce((select jsonb_agg(to_jsonb(string_to_array(replace(s,E'\x1e',''),E'\x1f'))) from unnest(seen_paths) s where s like '%'||E'\x1e'),'[]'::jsonb));
    end if;
  end if;
  if entity='character_sheets' then
    select schema into model_schema from public.system_templates where id=(candidate->>'template_id')::uuid and campaign_id=p_campaign and status='approved';
    if model_schema is null then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','an approved campaign template is required'); end if;
    if coalesce(model_schema->'rules_profile_version','null'::jsonb)<>'null'::jsonb and not private.one_ring_v3(model_schema) then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','template rules profile is unsupported for mobile sheets'); end if;
    select field->>'id' into name_field_id from jsonb_array_elements(coalesce(model_schema->'fields','[]'::jsonb)) f(field)
     where field->>'character_name'='true' and field->>'kind'='text' limit 1;
    if name_field_id is null then
      select field->>'id' into name_field_id from jsonb_array_elements(coalesce(model_schema->'fields','[]'::jsonb)) f(field)
       where field->>'id'='nome' and field->>'kind'='text' limit 1;
    end if;
    if name_changed then canonical_name:=nullif(btrim(candidate->>'name'),'');
    elsif name_field_id is not null and candidate->'values' ? name_field_id then canonical_name:=nullif(btrim(candidate->'values'->>name_field_id),'');
    else canonical_name:=nullif(btrim(candidate->>'name'),''); end if;
    if canonical_name is null then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','sheet name is required'); end if;
    candidate:=jsonb_set(candidate,'{values}',coalesce(candidate->'values','{}'::jsonb)-array(select field->>'id' from jsonb_array_elements(coalesce(model_schema->'fields','[]'::jsonb)) f(field) where field->>'kind' in ('formula','roll')),true);
    if name_field_id is not null then candidate:=jsonb_set(candidate,array['values',name_field_id],to_jsonb(canonical_name),true); end if;
    candidate:=jsonb_set(candidate,'{name}',to_jsonb(canonical_name),true);
  end if;
  if entity='system_templates' then
    canonical_name:=nullif(btrim(candidate->>'name'),'');
    if canonical_name is null then return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','message','template name is required'); end if;
    candidate:=jsonb_set(candidate,'{name}',to_jsonb(canonical_name),true);
    perform private.mobile_sync_validate_template_schema(candidate->'schema');
  end if;
  fields := allowed;
  select string_agg(format('%I',f),',') into columns_sql from unnest(fields) f;
  select string_agg(format('r.%I',f),',') into values_sql from unnest(fields) f;
  if entity='campaigns' then
    execute format('update public.%I as t set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1) r) where t.id=$2 returning to_jsonb(t)',entity,columns_sql,values_sql,entity) into new_row using candidate,entity_id;
  else
    execute format('update public.%I as t set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1) r) where t.id=$2 and t.campaign_id=$3 returning to_jsonb(t)',entity,columns_sql,values_sql,entity) into new_row using candidate,entity_id,p_campaign;
  end if;
  if new_row is null then return jsonb_build_object('status','denied','operation_id',p_operation->>'operation_id'); end if;
  return jsonb_build_object('status','applied','operation_id',p_operation->>'operation_id','record',new_row);
exception when insufficient_privilege then
  return jsonb_build_object('status','denied','operation_id',p_operation->>'operation_id','error',sqlerrm);
when others then
  return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','domain validation failed');
end;
$function$;
