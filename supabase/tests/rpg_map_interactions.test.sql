-- SIS-08: pedidos no mapa com os cinco papéis, porta em qualquer trecho, névoa por solicitante e passagem.
begin;
select plan(19);

insert into auth.users (id, aud, role, email) values
  ('a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'mi-dono@example.test'),
  ('a1000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'mi-mestre@example.test'),
  ('a1000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'mi-jogador@example.test'),
  ('a1000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'mi-convidado@example.test'),
  ('a1000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'mi-fora@example.test');
insert into public.campaigns (id, owner_id, name) values ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Pedidos');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'master'), ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'player'), ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000004', 'guest');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
values ('c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Ficha', 'approved', '{"fields":[{"id":"name","kind":"text"}]}'::jsonb);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
values ('d1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'A', '{"name":"A"}'::jsonb);
insert into public.maps (id, campaign_id, name, created_by, document, shared_with_players) values
  ('e1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', 'Destino', 'a1000000-0000-4000-8000-000000000001', '{"version":2,"structures":[],"pins":[]}'::jsonb, false),
  ('e1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'Sala', 'a1000000-0000-4000-8000-000000000001', '{"version":2,"width":10000,"height":7500,"grid":{"size":250},
 "structures":[{"id":"muro","type":"wall","points":[[1000,1000],[3000,1000],[3000,3000],[1000,3000],[1000,1000]]},
   {"id":"porta","type":"door","wall_id":"muro","at":0.875,"width":400,"state":"closed"},
   {"id":"arco","type":"prop","kind":"chest","x":500,"y":2000}],
 "fog":{"enabled":true,"regions":[{"id":"r","mode":"reveal","players":["a1000000-0000-4000-8000-000000000003"],"points":[[100,500],[3500,500],[3500,3500],[100,3500]]}]},
 "pins":[{"id":"pc","kind":"character","sheet_id":"d1000000-0000-4000-8000-000000000001","label":"A","x":850,"y":2000,"gm_only":false},
   {"id":"npc","kind":"npc","label":"Guarda","x":5000,"y":5000,"gm_only":true},
   {"id":"chave","kind":"item","label":"Chave","x":6000,"y":6000,"gm_only":false}]}'::jsonb, false);
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.save_map_object('e1000000-0000-4000-8000-000000000001', 'porta', '{"kind":"door","label":"Porta","reach_cells":1}'::jsonb)$$, 'mestre configura a porta');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.save_map_object('e1000000-0000-4000-8000-000000000001', 'arco', '{"kind":"passage","label":"Arco","reach_cells":3,"target_map_id":"e1000000-0000-4000-8000-000000000002","target_x":700,"target_y":800}'::jsonb)$$, 'dono configura a passagem');
select set_config('t.porta', (select id::text from public.map_interactive_objects where element_id = 'porta'), true);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000003', true);
select throws_ok($$select public.get_map_objects('e1000000-0000-4000-8000-000000000001')$$, '42501', null, 'jogador não lê objetos de mapa não compartilhado');
reset role;
update public.maps set shared_with_players = true where id = 'e1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000004', true);
select throws_ok($$select public.request_map_action('e1000000-0000-4000-8000-000000000001', current_setting('t.porta')::uuid, 'd1000000-0000-4000-8000-000000000001', 'open', '99000000-0000-4000-8000-000000000001', null, 1)$$, '42501', null, 'convidado não pede, mesmo com o id do objeto');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000005', true);
select throws_ok($$select public.get_map_objects('e1000000-0000-4000-8000-000000000001')$$, '42501', null, 'gente de fora não lê objetos');
select throws_ok($$select public.request_map_action('e1000000-0000-4000-8000-000000000001', current_setting('t.porta')::uuid, 'd1000000-0000-4000-8000-000000000001', 'open', '99000000-0000-4000-8000-000000000002')$$, '42501', 'map access denied', 'gente de fora não pede');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000003', true);
select is(jsonb_array_length(public.get_map_objects('e1000000-0000-4000-8000-000000000001')), 2, 'jogador vê a porta e a passagem reveladas para ele');
select is(public.request_map_action('e1000000-0000-4000-8000-000000000001', (select (o->>'id')::uuid from jsonb_array_elements(public.get_map_objects('e1000000-0000-4000-8000-000000000001')) o where o->>'element_id'='porta'), 'd1000000-0000-4000-8000-000000000001', 'open', '99000000-0000-4000-8000-000000000003')->>'status', 'pending', 'porta no quarto trecho do muro aceita o pedido');
select is(public.request_map_action('e1000000-0000-4000-8000-000000000001', (select (o->>'id')::uuid from jsonb_array_elements(public.get_map_objects('e1000000-0000-4000-8000-000000000001')) o where o->>'element_id'='porta'), 'd1000000-0000-4000-8000-000000000001', 'open', '99000000-0000-4000-8000-000000000004')->>'id', (select id::text from public.map_action_requests where operation_id = '99000000-0000-4000-8000-000000000003'), 'pedido igual pendente não dobra');
select throws_ok($$select public.request_map_action('e1000000-0000-4000-8000-000000000001', (select (o->>'id')::uuid from jsonb_array_elements(public.get_map_objects('e1000000-0000-4000-8000-000000000001')) o where o->>'element_id'='porta'), 'd1000000-0000-4000-8000-000000000001', 'close', '99000000-0000-4000-8000-000000000003')$$, '22023', null, 'operação reaproveitada com outra ação é recusada');
select throws_ok($$select public.decide_map_action((select id from public.map_action_requests limit 1), true)$$, '42501', null, 'jogador não decide');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
select is(public.decide_map_action((select id from public.map_action_requests where operation_id = '99000000-0000-4000-8000-000000000003'), true)->>'status', 'approved', 'aprovação usa a névoa de quem pediu');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000003', true);
select is(public.request_map_action('e1000000-0000-4000-8000-000000000001', (select (o->>'id')::uuid from jsonb_array_elements(public.get_map_objects('e1000000-0000-4000-8000-000000000001')) o where o->>'element_id'='porta'), 'd1000000-0000-4000-8000-000000000001', 'open', '99000000-0000-4000-8000-000000000003')->>'status', 'approved', 'repetir depois da decisão devolve o mesmo pedido');
select is(public.request_map_action('e1000000-0000-4000-8000-000000000001', (select (o->>'id')::uuid from jsonb_array_elements(public.get_map_objects('e1000000-0000-4000-8000-000000000001')) o where o->>'element_id'='arco'), 'd1000000-0000-4000-8000-000000000001', 'travel', '99000000-0000-4000-8000-000000000005')->>'status', 'pending', 'jogador pede a passagem');
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
select is(public.decide_map_action((select id from public.map_action_requests where operation_id = '99000000-0000-4000-8000-000000000005'), true)->>'status', 'approved', 'dono aprova a passagem');
reset role;
select is((select jsonb_path_query_array(document, '$.pins[*].id') from public.maps where id = 'e1000000-0000-4000-8000-000000000001'), '["npc","chave"]'::jsonb, 'NPC e item ficam no mapa de origem');
select is((select jsonb_path_query_array(document, '$.pins[*].id') from public.maps where id = 'e1000000-0000-4000-8000-000000000002'), '["pc"]'::jsonb, 'só o personagem chega');
select is((select document->'structures'->1->>'state' from public.maps where id = 'e1000000-0000-4000-8000-000000000001'), 'open', 'a porta ficou aberta');
select ok(not has_function_privilege('authenticated', 'private.map_object_revealed(jsonb,jsonb,uuid)', 'execute'), 'a conferência de névoa não é chamada de fora');

select * from finish();
rollback;
