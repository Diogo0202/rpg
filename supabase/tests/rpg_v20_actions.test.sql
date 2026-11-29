begin;
select plan(32);
insert into auth.users (id,email) values
('13000000-0000-0000-0000-000000002001','v20-owner@example.test'), ('13000000-0000-0000-0000-000000002002','v20-player@example.test'), ('13000000-0000-0000-0000-000000002003','v20-outsider@example.test');
insert into public.campaigns (id,owner_id,name) values ('23000000-0000-0000-0000-000000002001','13000000-0000-0000-0000-000000002001','V20 rules');
insert into public.campaign_members (campaign_id,user_id,role) values ('23000000-0000-0000-0000-000000002001','13000000-0000-0000-0000-000000002002','player');
insert into public.system_templates (id,campaign_id,owner_id,name,status,schema) values
('33000000-0000-0000-0000-000000002001','23000000-0000-0000-0000-000000002001','13000000-0000-0000-0000-000000002001','V20 rules','approved',
'{"system_key":"vampire-v20","experience_field":"experiencia","fields":[{"id":"pontos_sangue","kind":"number","min":0,"max":50},{"id":"ant_geracao","kind":"number","min":0,"max":50},{"id":"dano_letal","kind":"number","min":0,"max":50},{"id":"dano_contundente","kind":"number","min":0,"max":50},{"id":"dano_agravado","kind":"number","min":0,"max":50},{"id":"forca_vontade","kind":"number","min":0,"max":50},{"id":"vontade_gasta","kind":"number","min":0,"max":50},{"id":"experiencia","kind":"number","min":0,"max":50},{"id":"autocontrole","kind":"number","min":0,"max":50},{"id":"instintos","kind":"number","min":0,"max":50},{"id":"consciencia","kind":"number","min":0,"max":50},{"id":"coragem","kind":"number","min":0,"max":50},{"id":"conviccao","kind":"number","min":0,"max":50},{"id":"humanidade","kind":"number","min":0,"max":50},{"id":"trilha","kind":"text"},{"id":"presciencia","kind":"number","min":0,"max":50}]}');
insert into public.character_sheets (id,campaign_id,template_id,owner_id,name,values) values
('43000000-0000-0000-0000-000000002001','23000000-0000-0000-0000-000000002001','33000000-0000-0000-0000-000000002001','13000000-0000-0000-0000-000000002002','Lia','{"pontos_sangue":0,"ant_geracao":0,"dano_letal":0,"dano_contundente":0,"dano_agravado":0,"forca_vontade":4,"vontade_gasta":0,"experiencia":0,"autocontrole":2,"instintos":1,"consciencia":2,"coragem":2,"conviccao":1,"humanidade":4,"trilha":"Humanidade","presciencia":0}');

select is(private.v20_read_dice(array[1, 1, 6], 6, false, false)->>'outcome','failure','canceled natural success prevents a botch');
select is(private.v20_read_dice(array[1, 4], 6, false, false)->>'outcome','botch','one with no natural successes botches');
select is(private.v20_read_dice(array[10, 1], 6, true, false)->>'successes','1','specialty makes ten count twice');
select is(private.v20_read_dice(array[1, 1], 6, false, true)->>'successes','1','Willpower success survives cancellation');
set local role authenticated;
select set_config('request.jwt.claim.sub','13000000-0000-0000-0000-000000002002',true);
select is(public.v20_state('43000000-0000-0000-0000-000000002001')->>'state','active','new V20 sheet is active');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001',
  '53000000-0000-0000-0000-000000000011', 'diablerie',
  '{"subject":"Ancião","note":"Decisão registrada na mesa","victim_generation":10,"target_generation":12}')$$,
  '42501',null,'player cannot approve generation reduction');
select throws_ok($$update public.character_sheets set values = values || '{"pontos_sangue":9}'
  where id = '43000000-0000-0000-0000-000000002001'$$,'42501',null,'player cannot modify blood directly');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000001', 'roll', '{"pool":3,"difficulty":6,"use_willpower":true,"turn":"turn-1"}')->>'willpower_spent','true','paid roll consumes Willpower atomically');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000001', 'roll', '{"pool":3,"difficulty":6,"use_willpower":true,"turn":"turn-1"}'),(select result from public.v20_operations where operation_id = '53000000-0000-0000-0000-000000000001'),'replay preserves the original dice');
select is(public.v20_state('43000000-0000-0000-0000-000000002001')->'sheet'->'values'->>'vontade_gasta','1','replay does not spend Willpower twice');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000001', 'roll', '{"pool":4,"difficulty":6,"use_willpower":true,"turn":"turn-1"}')$$,'23505',null,'different payload cannot reuse the operation');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000002', 'roll', '{"pool":3,"difficulty":6,"use_willpower":true,"turn":"turn-1"}')$$,'23514',null,'one Willpower can be spent per turn');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000003', 'alimentar', '{"amount":6,"note":"Presa confirmada na sessão"}')$$,'42501',null,'player cannot award themselves feeding');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000004', 'sangue', '{"amount":2,"kind":"agravado","turn":"turn-2"}')$$,'22023',null,'simple blood action rejects an unrelated damage kind');
select set_config('request.jwt.claim.sub','13000000-0000-0000-0000-000000002001',true);
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000005', 'alimentar', '{"amount":6,"note":"Presa confirmada na sessão"}')->'sheet'->'values'->>'pontos_sangue','6','narrator can confirm feeding');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000006', 'laco_sangue', '{"subject":"Inês","turn":"night-1","note":"Consumo de sangue confirmado"}')->>'blood_bond','1','first contact is recorded');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000007', 'laco_sangue', '{"subject":"Inês","turn":"night-2","note":"Consumo de sangue confirmado"}')->>'blood_bond','2','second contact is recorded on a distinct night');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000008', 'laco_sangue', '{"subject":"Inês","turn":"night-3","note":"Consumo de sangue confirmado"}')->>'blood_bond','3','third night establishes blood bond');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001',
  '53000000-0000-0000-0000-000000000012', 'diablerie',
  '{"subject":"Ancião","note":"Decisão registrada na mesa"}')->'sheet'->'values'->>'ant_geracao','0',
  'diablerie does not lower generation without an explicit decision');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001',
  '53000000-0000-0000-0000-000000000013', 'diablerie',
  '{"subject":"Ancião","note":"Decisão registrada na mesa","victim_generation":10,"target_generation":11}')$$,
  '22023',null,'multiple steps require a gap of five generations');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001',
  '53000000-0000-0000-0000-000000000014', 'diablerie',
  '{"subject":"Ancião","note":"Decisão registrada na mesa","victim_generation":10,"target_generation":12}')->>'generation_after',
  '12','a confirmed one-step reduction applies against a lower-generation victim');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001',
  '53000000-0000-0000-0000-000000000015', 'diablerie',
  '{"subject":"Antigo","note":"Decisão registrada na mesa","victim_generation":7,"target_generation":8}')->>'generation_applied',
  'true','a confirmed multiple-step reduction can reach eighth generation');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001',
  '53000000-0000-0000-0000-000000000016', 'diablerie',
  '{"subject":"Antigo","note":"Decisão registrada na mesa","victim_generation":7,"target_generation":7}')->>'generation_limit',
  '8','an unsupported generation change is recorded with an explicit limit');
select is(public.v20_state('43000000-0000-0000-0000-000000002001')->>'blood_max','15',
  'supported eighth generation persists without corrupting the blood pool');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000009', 'dano', '{"amount":8,"kind":"letal"}')->>'state','torpor','lethal overflow enters torpor');
select is(public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000010', 'dano', '{"amount":1,"kind":"agravado"}')->>'state','final_death','aggravated damage in torpor causes final death');
select set_config('request.jwt.claim.sub','13000000-0000-0000-0000-000000002003',true);
select is(public.v20_state('43000000-0000-0000-0000-000000002001'),null,'outsider cannot read state');
select throws_ok($$select public.v20_execute('43000000-0000-0000-0000-000000002001', '53000000-0000-0000-0000-000000000001', 'roll', '{"pool":3,"difficulty":6,"use_willpower":true,"turn":"turn-1"}')$$,'42501',null,'outsider cannot replay a receipt');
reset role;
select is((select new_cost from public.experience_cost_rules where system_key='vampire-v20' and category='skill'),3,'new skills cost three V20 XP');
select is(private.quote_advance_for(
  '{"system_key":"vampire-v20","fields":[{"id":"trilha_necromancia_secundaria","kind":"number","max":5}]}',
  '{"disc_necromancia":2,"nome_trilha_necromancia":"Trilha dos Ossos"}',
  'trilha_necromancia_secundaria', 1, null)->>'cost','7','new secondary paths cost seven XP');
select is(private.quote_advance_for(
  '{"system_key":"vampire-v20","fields":[{"id":"trilha_taumaturgia_secundaria","kind":"number","max":5}]}',
  '{"disc_taumaturgia":3,"nome_trilha_taumaturgia":"Elemento","trilha_taumaturgia_secundaria":2}',
  'trilha_taumaturgia_secundaria', 3, null)->>'cost','8','secondary path progression costs four times current level');
select throws_ok($$select private.quote_advance_for(
  '{"system_key":"vampire-v20","fields":[{"id":"trilha_taumaturgia_secundaria","kind":"number"}]}',
  '{"disc_taumaturgia":1,"nome_trilha_taumaturgia":"Elemento"}',
  'trilha_taumaturgia_secundaria', 2, null)$$,'22023',null,'a secondary path cannot outrank its Discipline');
select * from finish();
rollback;
