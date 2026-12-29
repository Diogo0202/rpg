-- O aparelho mostrava "domain validation failed" mesmo quando o gatilho dizia a regra.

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
  is_restore boolean := false;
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
    -- A marca de restauração (FIC-17) viaja como uma mudança, para a fila offline não
    -- mudar de formato. Ela não é coluna: sai da lista antes da montagem do registro.
    if entity='character_sheets' then
      is_restore := exists(select 1 from jsonb_array_elements(changes) c
        where c->'path'='["restore"]'::jsonb and c->'after'->'value'='true'::jsonb);
      if is_restore then
        changes := coalesce((select jsonb_agg(c order by position) from jsonb_array_elements(changes) with ordinality as list(c,position)
          where c->'path'<>'["restore"]'::jsonb), '[]'::jsonb);
      end if;
    end if;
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
    -- Vale só para este INSERT. Num erro, o bloco da função desfaz o ajuste junto.
    if is_restore and private.can_manage_campaign(p_campaign) then perform set_config('rpg.restoring_backup','on',true); end if;
    execute format('insert into public.%I as t (%s) select %s from jsonb_populate_record(null::public.%I,$1) r returning to_jsonb(t)',entity,columns_sql,values_sql,entity)
       into new_row using candidate;
    if is_restore then perform set_config('rpg.restoring_backup','',true); end if;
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
exception
-- As recusas dos gatilhos dizem qual regra falhou, e o aparelho mostra esse texto. As de
-- restrição de tabela e de RLS ("new row ...") citam objetos internos e ficam genéricas.
when check_violation or raise_exception or invalid_parameter_value or insufficient_privilege then
  return jsonb_build_object('status',case when sqlstate='42501' then 'denied' else 'invalid' end,'operation_id',p_operation->>'operation_id')
    || case when sqlerrm like 'new row %' or sqlerrm like 'permission denied %'
         then jsonb_build_object('error',sqlerrm) else jsonb_build_object('message',left(sqlerrm,500)) end;
when others then
  return jsonb_build_object('status','invalid','operation_id',p_operation->>'operation_id','error','domain validation failed');
end;
$function$;
