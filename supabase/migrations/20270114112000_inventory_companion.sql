-- INV-05: perfil tipado de animal, montaria e veículo.
-- Chaves fechadas; todas opcionais, porque um veículo pode não ter atributos.
alter table public.character_inventory add column companion jsonb;

create or replace function private.valid_companion(p_value jsonb)
returns boolean language plpgsql immutable set search_path = pg_catalog as $$
declare key text; value jsonb; number numeric;
begin
  if p_value is null then return true; end if;
  if jsonb_typeof(p_value) <> 'object' or p_value = '{}'::jsonb or octet_length(p_value::text) > 8192 then return false; end if;
  for key, value in select * from jsonb_each(p_value) loop
    if key in ('strength','dexterity','stamina','health','damage_taken') then
      if jsonb_typeof(value) <> 'number' then return false; end if;
      number := (value #>> '{}')::numeric;
      if number <> trunc(number) or number < 0 or number > 100 then return false; end if;
    elsif key in ('species','speed','attack') then
      if jsonb_typeof(value) <> 'string'
         or char_length(value #>> '{}') > (case key when 'species' then 120 when 'speed' then 160 else 300 end) then return false; end if;
    elsif key = 'traits' then
      if jsonb_typeof(value) <> 'array' or jsonb_array_length(value) > 20
         or exists (select 1 from jsonb_array_elements(value) trait
                     where jsonb_typeof(trait) <> 'string' or char_length(trait #>> '{}') not between 1 and 160) then return false; end if;
    else
      return false;
    end if;
  end loop;
  -- O dano sofrido nunca passa da vitalidade cadastrada.
  return coalesce((p_value ->> 'damage_taken')::numeric, 0) <= coalesce((p_value ->> 'health')::numeric, 0);
end;
$$;
revoke all on function private.valid_companion(jsonb) from public, anon;
grant execute on function private.valid_companion(jsonb) to authenticated, service_role;

alter table public.character_inventory add constraint character_inventory_companion_check
  check (companion is null or (category in ('animal','mount','vehicle') and private.valid_companion(companion)));

-- O perfil viaja na sincronização do celular.
create or replace function private.mobile_sync_field_allowlist(p_entity text)
returns text[] language sql immutable set search_path=pg_catalog as $$
select case p_entity
  when 'campaigns' then array['name','description']::text[]
  when 'system_templates' then array['name','schema','page_references']::text[]
  when 'character_sheets' then array['template_id','name','values']::text[]
  when 'character_inventory' then array['sheet_id','name','category','quantity','resource_cost','damage_bonus','damage_type','protection','notes','acquired','equipped','sort_order','custom_values','companion']::text[]
  when 'world_entities' then array['kind','name','body']::text[]
  when 'world_relations' then array['from_entity_id','to_entity_id','relation_type','notes']::text[]
  when 'maps' then array['name','document','grid_kind','isometric']::text[]
  when 'map_pins' then array['map_id','entity_id','label','x','y']::text[]
  when 'campaign_sessions' then array['sequence','title','summary','status','played_on']::text[]
  when 'campaign_factions' then array['name','description','goal','tension','limit','consequence']::text[]
  when 'campaign_events' then array['session_id','faction_id','title','description','occurred_on','status']::text[]
  when 'combat_sessions' then array['map_id','title','state','active']::text[]
  else null::text[] end;
$$;

create or replace function private.mobile_sync_record_dto(p_entity text,p_record jsonb)
returns jsonb language sql immutable set search_path=pg_catalog as $$
  select case when p_record is null then null else jsonb_build_object(
    'entity_type',p_entity,'entity_id',p_record->'id',
    'version',coalesce(p_record->'sync_version','1'::jsonb),
    -- companion nulo não viaja: o celular já instalado recusa a chave ao salvar o inventário.
    'data',coalesce((select jsonb_object_agg(key,value) from jsonb_each(p_record)
      where not (p_entity='character_inventory' and key='companion' and value='null'::jsonb) and key=any(case p_entity
      when 'campaigns' then array['created_at','description','id','name','owner_id','updated_at']::text[]
      when 'character_inventory' then array['acquired','campaign_id','category','companion','custom_values','damage_bonus','damage_type','equipped','id','name','notes','protection','quantity','resource_cost','sheet_id','sort_order','updated_at','version']::text[]
      when 'system_templates' then array['approved_at','campaign_id','created_at','id','name','owner_id','page_references','schema','source_id','status','version']::text[]
      when 'character_sheets' then array['campaign_id','effects','id','name','owner_id','template_id','updated_at','values','version']::text[]
      when 'world_entities' then array['body','campaign_id','created_at','created_by','id','kind','name','updated_at','version']::text[]
      when 'world_relations' then array['campaign_id','created_by','from_entity_id','id','notes','relation_type','to_entity_id']::text[]
      when 'maps' then array['campaign_id','created_by','document','grid_kind','id','isometric','name','updated_at','version']::text[]
      when 'map_pins' then array['campaign_id','entity_id','id','label','map_id','x','y']::text[]
      when 'combat_sessions' then array['active','campaign_id','created_at','created_by','id','map_id','state','title','version']::text[]
      when 'campaign_sessions' then array['campaign_id','created_at','id','played_on','sequence','status','summary','title','updated_at']::text[]
      when 'campaign_factions' then array['campaign_id','consequence','created_at','description','goal','id','limit','name','tension','updated_at','version']::text[]
      when 'campaign_events' then array['campaign_id','created_at','description','faction_id','id','occurred_on','session_id','status','title','updated_at']::text[]
      else array[]::text[] end)), '{}'::jsonb)) end;
$$;


-- Mesmo contrato de 20261229110000, com o perfil opcional em cada item.
-- Cópias antigas sem a chave continuam válidas.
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
      or (item ? 'damage_type' and coalesce(item->>'damage_type','') not in ('superficial','aggravated'))
      or (item ? 'companion' and jsonb_typeof(item->'companion') not in ('null','object')) then
      raise exception 'invalid inventory item';
    end if;
    insert into public.character_inventory(sheet_id,campaign_id,name,category,quantity,resource_cost,damage_bonus,damage_type,protection,notes,acquired,equipped,sort_order,custom_values,companion)
      values(result.id,p_campaign_id,item->>'name',item->>'category',(item->>'quantity')::integer,(item->>'resource_cost')::integer,
        (item->>'damage_bonus')::integer,coalesce(item->>'damage_type','superficial'),(item->>'protection')::integer,item->>'notes',
        (item->>'acquired')::boolean,(item->>'equipped')::boolean,(item->>'sort_order')::integer,coalesce(item->'custom_values','{}'::jsonb),nullif(item->'companion','null'::jsonb));
  end loop;
  return result;
end;
$$;
revoke all on function public.restore_character_backup(uuid,uuid,jsonb) from public,anon;
grant execute on function public.restore_character_backup(uuid,uuid,jsonb) to authenticated;
