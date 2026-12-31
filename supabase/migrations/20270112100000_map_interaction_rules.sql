-- SIS-08: pedidos de interação no mapa.
-- A névoa e a permissão passam a valer para quem pediu, portas em qualquer
-- trecho de muro, repetição sem pedido dobrado e passagem sem apagar pins.

create or replace function private.map_object_hidden(p_doc jsonb, p_item jsonb)
returns boolean language sql immutable security invoker set search_path = pg_catalog as $$
  select coalesce((p_item ->> 'gm_only')::boolean, false) or (p_item ->> 'type' = 'door' and not exists (
    select 1 from jsonb_array_elements(p_doc -> 'structures') w
     where w ->> 'id' = p_item ->> 'wall_id' and not coalesce((w ->> 'gm_only')::boolean, false)));
$$;
revoke all on function private.map_object_hidden(jsonb, jsonb) from public, anon, authenticated;

-- A porta não tem pontos próprios: segue a névoa do muro em que está.
create or replace function private.map_object_revealed(p_doc jsonb, p_item jsonb, p_viewer uuid)
returns boolean language plpgsql stable security definer set search_path = pg_catalog, public, private as $$
declare shape jsonb := p_item; polygons polygon[] := '{}'; reveal boolean[] := '{}'; region jsonb;
begin
  if not coalesce((p_doc -> 'fog' ->> 'enabled')::boolean, false) then return true; end if;
  if p_item ->> 'type' = 'door' then
    select w into shape from jsonb_array_elements(p_doc -> 'structures') w where w ->> 'id' = p_item ->> 'wall_id';
  end if;
  for region in select value from jsonb_array_elements(coalesce(p_doc -> 'fog' -> 'regions', '[]'::jsonb)) loop
    if region -> 'players' is null or jsonb_typeof(region -> 'players') = 'null' or region -> 'players' ? p_viewer::text then
      polygons := polygons || private.map_jsonb_polygon(region -> 'points');
      reveal := reveal || (region ->> 'mode' = 'reveal');
    end if;
  end loop;
  return private.map_structure_visible(shape, polygons, reveal);
end;
$$;
revoke all on function private.map_object_revealed(jsonb, jsonb, uuid) from public, anon, authenticated;

-- Ponto do vão mais próximo do personagem, em qualquer trecho do muro.
create or replace function private.map_door_target(p_points jsonb, p_at double precision, p_width double precision, p_actor point)
returns point language plpgsql immutable security invoker set search_path = pg_catalog as $$
declare
  total float8 := 0; walked float8 := 0; len float8; low float8; high float8; t float8; d float8; best_d float8;
  p0 point; p1 point; candidate point; best point; n integer := jsonb_array_length(p_points);
begin
  for k in 0..n - 2 loop
    total := total + (point((p_points -> k ->> 0)::float8, (p_points -> k ->> 1)::float8) <-> point((p_points -> (k + 1) ->> 0)::float8, (p_points -> (k + 1) ->> 1)::float8));
  end loop;
  for k in 0..n - 2 loop
    p0 := point((p_points -> k ->> 0)::float8, (p_points -> k ->> 1)::float8);
    p1 := point((p_points -> (k + 1) ->> 0)::float8, (p_points -> (k + 1) ->> 1)::float8);
    len := p0 <-> p1;
    -- Uma unidade para dentro do vão, para o arredondamento não cair no muro.
    low := greatest(walked, p_at * total - p_width / 2 + 1);
    high := least(walked + len, p_at * total + p_width / 2 - 1);
    if len > 0 and low <= high then
      t := ((p_actor[0] - p0[0]) * (p1[0] - p0[0]) + (p_actor[1] - p0[1]) * (p1[1] - p0[1])) / (len * len);
      t := greatest((low - walked) / len, least((high - walked) / len, t));
      candidate := point(p0[0] + t * (p1[0] - p0[0]), p0[1] + t * (p1[1] - p0[1]));
      d := greatest(abs(p_actor[0] - candidate[0]), abs(p_actor[1] - candidate[1]));
      if best_d is null or d < best_d then best := candidate; best_d := d; end if;
    end if;
    walked := walked + len;
  end loop;
  return best;
end;
$$;
revoke all on function private.map_door_target(jsonb, double precision, double precision, point) from public, anon, authenticated;

create or replace function private.map_pins_without(p_doc jsonb, p_sheet uuid)
returns jsonb language sql immutable security invoker set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(value order by ordinality), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_doc -> 'pins', '[]'::jsonb)) with ordinality
   where value ->> 'kind' is distinct from 'character' or value ->> 'sheet_id' is distinct from p_sheet::text;
$$;
revoke all on function private.map_pins_without(jsonb, uuid) from public, anon, authenticated;

create or replace function private.map_action_valid(p_map public.maps,p_object public.map_interactive_objects,p_sheet uuid,p_actor uuid,p_action text,p_item text,p_quantity integer)
returns text language plpgsql stable security definer set search_path=pg_catalog,public,private,auth as $$
declare cfg jsonb:=p_object.config; kind text:=cfg->>'kind'; pin jsonb; prop jsonb; wall jsonb; distance float8; reach float8; target point; actor point; item jsonb; doc jsonb:=p_map.document;
begin
 -- Quem vale é o solicitante: na aprovação, auth.uid() é o narrador.
 if not private.user_manages_campaign(p_map.campaign_id,p_actor) and not exists(select 1 from public.campaign_members cm where cm.campaign_id=p_map.campaign_id and cm.user_id=p_actor and cm.role='player') then return 'campaign access denied'; end if;
 if not exists(select 1 from public.character_sheets s where s.id=p_sheet and s.campaign_id=p_map.campaign_id and s.owner_id=p_actor) then return 'own character required'; end if;
 select value into pin from jsonb_array_elements(doc->'pins') where value->>'kind'='character' and value->>'sheet_id'=p_sheet::text and not coalesce((value->>'gm_only')::boolean,false) limit 1;
 if pin is null then return 'character pin is not on this map'; end if;
 actor:=point((pin->>'x')::float8,(pin->>'y')::float8);
 select value into prop from jsonb_array_elements(doc->'structures') where value->>'id'=p_object.element_id;
 if prop is null or private.map_object_hidden(doc,prop) then return 'object is not present'; end if;
 if not private.map_object_revealed(doc,prop,p_actor) then return 'object is not revealed'; end if;
 reach:=coalesce((cfg->>'reach_cells')::float8,1)*coalesce((doc->'grid'->>'size')::float8,100);
 if prop->>'type'='door' then
  select s into wall from jsonb_array_elements(doc->'structures') s where s->>'id'=prop->>'wall_id';
  target:=private.map_door_target(wall->'points',(prop->>'at')::float8,coalesce((prop->>'width')::float8,300),actor);
  -- A própria porta conta como vão; o restante do muro continua bloqueando.
  doc:=jsonb_set(doc,'{structures}',(select jsonb_agg(case when s->>'id'=prop->>'id' then s||'{"state":"open"}'::jsonb else s end order by ordinality) from jsonb_array_elements(doc->'structures') with ordinality as e(s,ordinality)));
 else
  target:=point((prop->>'x')::float8,(prop->>'y')::float8);
 end if;
 distance:=greatest(abs(actor[0]-target[0]),abs(actor[1]-target[1]));
 distance:=greatest(0,distance-coalesce((cfg->>'interaction_radius')::float8,0));
 if distance>reach then return 'object is out of reach'; end if;
 if not private.map_sight_clear(doc,actor,target) then return 'a wall or closed door blocks access'; end if;
 if kind='door' then
   if prop->>'type'<>'door' or p_action not in ('open','close') then return 'invalid door action'; end if;
   if p_action='open' and prop->>'state'='open' then return 'door is already open'; end if;
   if p_action='close' and prop->>'state'<>'open' then return 'door is not open'; end if;
 elsif kind='container' and p_action in ('examine','take') then
   if p_action='take' then
     select value into item from jsonb_array_elements(coalesce(cfg->'items','[]'::jsonb)) where value->>'id'=p_item;
     if item is null or coalesce((item->>'quantity')::int,0)<p_quantity then return 'container stock changed'; end if;
   end if;
 elsif kind='clue' and p_action='examine' then null;
 elsif kind='passage' and p_action='travel' then
   if not exists(select 1 from public.maps m where m.id=(cfg->>'target_map_id')::uuid and m.campaign_id=p_map.campaign_id) then return 'passage destination changed'; end if;
 else return 'action does not match object';
 end if;
 return null;
end $$;
revoke all on function private.map_action_valid(public.maps,public.map_interactive_objects,uuid,uuid,text,text,integer) from public,anon,authenticated;

create or replace function public.get_map_objects(p_map_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,private,auth as $$
declare m public.maps; out jsonb;
begin
 select * into m from public.maps where id=p_map_id;
 if not found or not private.is_campaign_member(m.campaign_id) or not (m.shared_with_players or private.can_manage_campaign(m.campaign_id)) then raise exception 'map access denied' using errcode='42501'; end if;
 if private.can_manage_campaign(m.campaign_id) then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'element_id',element_id,'kind',config->'kind','label',config->'label','reach_cells',config->'reach_cells','config',config)), '[]'::jsonb) into out from public.map_interactive_objects where map_id=p_map_id;
 else
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'element_id',o.element_id,'kind',o.config->'kind','label',o.config->'label','reach_cells',o.config->'reach_cells')), '[]'::jsonb) into out
   from public.map_interactive_objects o join lateral jsonb_array_elements(m.document->'structures') s on s->>'id'=o.element_id
   where o.map_id=p_map_id and not private.map_object_hidden(m.document,s) and private.map_object_revealed(m.document,s,auth.uid());
 end if;
 return out;
end $$;

create or replace function public.request_map_action(p_map_id uuid,p_object_id uuid,p_sheet_id uuid,p_action text,p_operation_id uuid,p_item_id text default null,p_quantity integer default 1)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private,auth as $$
declare m public.maps; o public.map_interactive_objects; err text; rid uuid; existing public.map_action_requests;
begin
 select * into m from public.maps where id=p_map_id for update;
 if not found or not m.shared_with_players or not private.is_campaign_member(m.campaign_id) then raise exception 'map access denied' using errcode='42501'; end if;
 -- A repetição devolve o pedido original, mesmo que o mapa já tenha mudado por causa dele.
 select * into existing from public.map_action_requests where requester_id=auth.uid() and operation_id=p_operation_id;
 if found then
  if (existing.map_id,existing.object_id,existing.sheet_id,existing.action,existing.item_id,existing.quantity) is distinct from (p_map_id,p_object_id,p_sheet_id,p_action,p_item_id,p_quantity) then
   raise exception 'operation id already used by another request' using errcode='22023';
  end if;
  return jsonb_build_object('id',existing.id,'status',existing.status);
 end if;
 select * into o from public.map_interactive_objects where id=p_object_id and map_id=p_map_id;
 if not found then raise exception 'object not found' using errcode='P0002'; end if;
 err:=private.map_action_valid(m,o,p_sheet_id,auth.uid(),p_action,p_item_id,p_quantity);
 if err is not null then raise exception '%',err using errcode='42501'; end if;
 -- O mesmo pedido ainda sem resposta não entra duas vezes na fila do narrador.
 select * into existing from public.map_action_requests where requester_id=auth.uid() and status='pending'
  and map_id=p_map_id and object_id=p_object_id and sheet_id=p_sheet_id and action=p_action and item_id is not distinct from p_item_id and quantity=p_quantity limit 1;
 if found then return jsonb_build_object('id',existing.id,'status',existing.status); end if;
 insert into public.map_action_requests(map_id,campaign_id,object_id,sheet_id,requester_id,operation_id,action,item_id,quantity)
 values(p_map_id,m.campaign_id,p_object_id,p_sheet_id,auth.uid(),p_operation_id,p_action,p_item_id,p_quantity) returning id into rid;
 return jsonb_build_object('id',rid,'status','pending');
end $$;

create or replace function public.decide_map_action(p_request_id uuid,p_approve boolean,p_note text default '')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private,auth as $$
declare r public.map_action_requests; m public.maps; o public.map_interactive_objects; err text; prop jsonb; idx integer; cfg jsonb; item jsonb; inv public.character_inventory; dst jsonb;
begin
 select * into r from public.map_action_requests where id=p_request_id;
 if not found or not private.can_manage_campaign(r.campaign_id) then raise exception 'narrator access required' using errcode='42501'; end if;
 -- Mapa primeiro, na mesma ordem de request_map_action e save_map_object.
 select * into m from public.maps where id=r.map_id for update;
 select * into r from public.map_action_requests where id=p_request_id for update;
 if r.status<>'pending' then return jsonb_build_object('id',r.id,'status',r.status,'result',r.result); end if;
 select * into o from public.map_interactive_objects where id=r.object_id for update;
 if not p_approve then update public.map_action_requests set status='rejected',note=left(p_note,1000),decided_at=now(),decided_by=auth.uid() where id=r.id; return jsonb_build_object('id',r.id,'status','rejected'); end if;
 if not found then update public.map_action_requests set status='stale',note='object configuration removed',decided_at=now(),decided_by=auth.uid() where id=r.id; return jsonb_build_object('id',r.id,'status','stale','reason','object configuration removed'); end if;
 err:=private.map_action_valid(m,o,r.sheet_id,r.requester_id,r.action,r.item_id,r.quantity);
 if err is not null then update public.map_action_requests set status='stale',note=err,decided_at=now(),decided_by=auth.uid() where id=r.id; return jsonb_build_object('id',r.id,'status','stale','reason',err); end if;
 cfg:=o.config;
 if r.action in ('open','close') then
  select ordinality-1,value into idx,prop from jsonb_array_elements(m.document->'structures') with ordinality where value->>'id'=o.element_id;
  update public.maps set document=jsonb_set(document,array['structures',idx::text,'state'],to_jsonb(case when r.action='open' then 'open' else 'closed' end)) where id=m.id;
  update public.map_interactive_objects set config=jsonb_set(config,'{door_state}',to_jsonb(case when r.action='open' then 'open' else 'closed' end)) where id=o.id;
  dst:=jsonb_build_object('door_state',case when r.action='open' then 'open' else 'closed' end);
 elsif r.action='examine' and cfg->>'kind'='clue' then dst:=jsonb_build_object('clue_text',cfg->>'clue_text');
 elsif r.action='examine' and cfg->>'kind'='container' then dst:=jsonb_build_object('items',cfg->'items');
 elsif r.action='take' then
  select ordinality-1,value into idx,item from jsonb_array_elements(cfg->'items') with ordinality where value->>'id'=r.item_id;
  if item is null or (item->>'quantity')::int<r.quantity then err:='container stock changed';
  else
   cfg:=jsonb_set(cfg,array['items',idx::text,'quantity'],to_jsonb((item->>'quantity')::int-r.quantity));
   update public.map_interactive_objects set config=cfg where id=o.id;
   insert into public.character_inventory(sheet_id,campaign_id,name,category,quantity,acquired,notes)
   values(r.sheet_id,r.campaign_id,left(item->>'name',160),case when item->>'category' in ('weapon','armor','equipment','clothing','dwelling','vehicle','mount','animal') then item->>'category' else 'equipment' end,r.quantity,true,'Obtido de recipiente no mapa') returning * into inv;
   dst:=jsonb_build_object('inventory_item_id',inv.id,'name',inv.name,'quantity',r.quantity);
  end if;
 elsif r.action='travel' then
  select value into prop from jsonb_array_elements(m.document->'pins') where value->>'kind'='character' and value->>'sheet_id'=r.sheet_id::text limit 1;
  -- Só o personagem do pedido muda de mapa; NPCs e itens, que não têm ficha, ficam.
  update public.maps set document=jsonb_set(document,'{pins}',private.map_pins_without(document,r.sheet_id)) where id=m.id;
  update public.maps set document=jsonb_set(document,'{pins}',private.map_pins_without(document,r.sheet_id)||jsonb_build_array(prop||jsonb_build_object('x',cfg->'target_x','y',cfg->'target_y'))) where id=(cfg->>'target_map_id')::uuid;
  dst:=jsonb_build_object('map_id',cfg->'target_map_id','x',cfg->'target_x','y',cfg->'target_y');
 end if;
 if err is not null then update public.map_action_requests set status='stale',note=err,decided_at=now(),decided_by=auth.uid() where id=r.id; return jsonb_build_object('id',r.id,'status','stale','reason',err); end if;
 update public.map_action_requests set status='approved',note=left(p_note,1000),result=dst,decided_at=now(),decided_by=auth.uid() where id=r.id;
 return jsonb_build_object('id',r.id,'status','approved','result',dst);
end $$;
