-- Mesmo corpo de 20261018200000, sem jsonb_strip_nulls no envelope de cada mudança.
-- A função é recursiva e apagava os campos nulos do registro, e a API recusava a página
-- porque o registro não trazia todas as chaves. A única chave que o registro omite é
-- companion nulo, por decisão de mobile_sync_record_dto (20270114112000).
create or replace function public.mobile_sync_changes(p_campaign_id uuid, p_cursor bigint, p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, auth as $$
declare
  output jsonb := '[]'::jsonb;
  item record;
  next_cursor bigint := greatest(coalesce(p_cursor,0),0);
  revision_head bigint;
  delivered integer := 0;
  row_data jsonb;
  can_read boolean;
begin
  if auth.uid() is null or not private.is_campaign_member(p_campaign_id) then raise exception 'campaign access denied' using errcode='42501'; end if;
  if p_limit<1 or p_limit>500 then raise exception 'limit must be between 1 and 500'; end if;
  select coalesce(max(revision),0) into revision_head from private.sync_changes where campaign_id=p_campaign_id;
  for item in select * from private.sync_changes where campaign_id=p_campaign_id and revision>next_cursor order by revision limit p_limit+1 loop
    next_cursor:=item.revision;
    if item.visibility_only then
      can_read:=item.owner_id=auth.uid() and not private.can_manage_campaign(p_campaign_id);
    elsif item.entity_type='character_sheets' then
      can_read:=item.owner_id=auth.uid() or private.can_manage_campaign(p_campaign_id);
    elsif item.entity_type='character_inventory' then
      can_read:=item.owner_id=auth.uid() or private.can_manage_campaign(p_campaign_id);
    elsif item.entity_type in ('maps','map_pins') then
      can_read:=private.can_manage_campaign(p_campaign_id);
    else can_read:=private.is_campaign_member(p_campaign_id); end if;
    if can_read then
    if item.action='delete' then row_data:=null;
      elsif item.entity_type='campaigns' then
        select to_jsonb(t) into row_data from public.campaigns t where t.id=item.entity_id;
      else
        execute format('select to_jsonb(t) from public.%I t where t.id=$1 and t.campaign_id=$2',item.entity_type) into row_data using item.entity_id,p_campaign_id;
      end if;
      if item.action<>'delete' and item.entity_type='character_sheets' and row_data is not null then
        can_read:=(row_data->>'owner_id')::uuid=auth.uid() or private.can_manage_campaign(p_campaign_id);
      elsif item.action<>'delete' and item.entity_type='character_inventory' and row_data is not null then
        select s.owner_id=auth.uid() or private.can_manage_campaign(p_campaign_id)
          into can_read from public.character_sheets s where s.id=(row_data->>'sheet_id')::uuid and s.campaign_id=p_campaign_id;
      end if;
      if item.action='delete' or row_data is not null then
        if not can_read then row_data:=null; end if;
      end if;
      if item.action='delete' and can_read or item.action<>'delete' and can_read and row_data is not null then
        output:=output||jsonb_build_array(jsonb_build_object('revision',item.revision,'entity_type',item.entity_type,'entity_id',item.entity_id,'version',item.entity_version,'action',item.action)
          || case when item.action='delete' then jsonb_build_object('tombstone',true) else jsonb_build_object('record',private.mobile_sync_record_dto(item.entity_type,row_data)) end);
        delivered:=delivered+1;
      end if;
    end if;
    exit when delivered>=p_limit;
  end loop;
  return jsonb_build_object('protocol_version',1,'campaign_id',p_campaign_id,'cursor',next_cursor,'has_more',next_cursor<revision_head,'changes',output);
end;
$$;
revoke all on function public.mobile_sync_changes(uuid,bigint,integer) from public, anon, service_role;
grant execute on function public.mobile_sync_changes(uuid,bigint,integer) to authenticated;
