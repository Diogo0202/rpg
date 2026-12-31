begin;
select plan(53);
insert into auth.users(id,email) values
('16000000-0000-0000-0000-000000000001','states-master@example.test'),
('16000000-0000-0000-0000-000000000002','states-owner@example.test'),
('16000000-0000-0000-0000-000000000003','states-other@example.test'),
('16000000-0000-0000-0000-000000000004','states-outsider@example.test'),
('16000000-0000-0000-0000-000000000005','states-guest@example.test');
insert into public.campaigns(id,owner_id,name) values
('26000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000001','Estados'),
('26000000-0000-0000-0000-000000000002','16000000-0000-0000-0000-000000000004','Outra mesa');
insert into public.campaign_members(campaign_id,user_id,role) values
('26000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000002','player'),
('26000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000003','player'),
('26000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000005','guest');
insert into public.system_templates(id,campaign_id,owner_id,name,status,schema) values
('36000000-0000-0000-0000-000000000001','26000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000001','Modelo V3','approved',
'{"system_key":"vampire-v3","fields":[{"id":"nome","kind":"text"},{"id":"pontos_sangue","kind":"number"},{"id":"ant_geracao","kind":"number"},{"id":"dano_letal","kind":"number"},{"id":"dano_contundente","kind":"number"},{"id":"dano_agravado","kind":"number"}]}'),
('36000000-0000-0000-0000-000000000002','26000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000001','Modelo livre','approved',
'{"fields":[{"id":"nome","kind":"text"}]}');
insert into public.character_sheets(id,campaign_id,template_id,owner_id,name,values,effects) values
('46000000-0000-0000-0000-000000000001','26000000-0000-0000-0000-000000000001','36000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000002','Lia',
 '{"nome":"Lia","pontos_sangue":5,"ant_geracao":0,"dano_letal":0,"dano_contundente":0,"dano_agravado":0}',
 '[{"id":"a","label":"Torpor","delta":0}]'),
('46000000-0000-0000-0000-000000000002','26000000-0000-0000-0000-000000000001','36000000-0000-0000-0000-000000000002','16000000-0000-0000-0000-000000000002','Bram','{"nome":"Bram"}',
 '[{"id":"a","label":"Envenenada!","delta":-2},{"id":"b","label":"Enfeitiçado pelo Strahd","delta":-1},{"id":"c","label":"Cego","delta":-1,"enabled":false},
   {"id":"d","label":"Surdo","delta":-1,"remaining_scenes":0},{"id":"e","label":"  EM   CHAMAS ","delta":-1,"remaining_scenes":2},{"id":"f","label":"envenenado","delta":0,"remaining_scenes":null}]');

-- Nomes ------------------------------------------------------------------------------------
select is(private.public_state_id(null,'Paralisação'),null,'unknown word has no id');
select is(private.public_state_id(null,'Maldição'),'amaldicoado','accents and cedilla are ignored');
select is(private.public_state_id(null,'Membro quebrado'),'membro_quebrado','a composed name is recognized');
select is(private.public_state_id(null,'Sem medo'),null,'a denied state is not published');
select is(private.public_state_id(null,'medo do conde'),null,'extra words keep the text private');
select is(private.public_state_id('mutantes-malfeitores','Tonto'),'dazed','M&M uses its own list');
select is(private.public_state_id('mutantes-malfeitores','Enfeitiçado'),'enfeiticado','M&M falls back to the general names');
select is(private.public_state_id(null,''),null,'empty text has no id');
select ok(not has_function_privilege('authenticated','private.public_state_id(text,text)','execute'),'members do not call the name function');

select is(private.public_sheet_conditions(null,'[{"label":"Torpor"}]'),'{torpor}'::text[],'outside V3 a written Torpor is an ordinary condition');

-- O que cada pessoa vê antes do Torpor -----------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select states->'conditions' from public.party_status_public where name='Bram'),'["em_chamas","envenenado"]'::jsonb,'the table sees active known conditions once');
select ok((select to_jsonb(p)::text from public.party_status_public p where name='Bram') not like '%Strahd%','free text never reaches the table');
select is((select states->>'system_key' from public.party_status_public where name='Lia'),'vampire-v3','the system travels with the sheet');
select is((select states->'conditions' from public.party_status_public where name='Lia'),'[]'::jsonb,'Torpor written by hand does not bypass the reveal');
select is((select states->>'life_state' from public.party_status_public where name='Lia'),null,'no life state yet');

-- Torpor oculto ----------------------------------------------------------------------------
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000001',true);
select throws_ok($$select public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true)$$,'23514',null,'an active vampire has nothing to reveal');
select is(public.v3_life_action('46000000-0000-0000-0000-000000000001','56000000-0000-0000-0000-000000000001','torpor',null,null,'Estaca no coração, mesa de acordo')->>'state','torpor','narrator puts Lia in torpor');
select is((select (states->>'life_state')||':'||(states->>'life_revealed') from public.party_status_public where name='Lia'),'torpor:false','narrator sees the hidden Torpor');
select is(public.v3_life_state('46000000-0000-0000-0000-000000000001'),'{"state":"torpor","revealed":false}'::jsonb,'life state says it is hidden');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000002',true);
select is((select (states->>'life_state')||':'||(states->>'life_revealed') from public.party_status_public where name='Lia'),'torpor:false','owner sees the hidden Torpor');
select throws_ok($$select public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true)$$,'42501',null,'owner cannot reveal');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select states->>'life_state' from public.party_status_public where name='Lia'),null,'another player does not see it');
select is((select states->>'life_revealed' from public.party_status_public where name='Lia'),null,'nor that something is hidden');
select is((select count(*)::int from public.v3_life_states),0,'nor the raw state');
select is(private.party_sheet_states('46000000-0000-0000-0000-000000000001')->>'life_state',null,'nor through the function behind the view');
select throws_ok($$select public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true)$$,'42501',null,'another player cannot reveal');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000005',true);
select is((select states->>'life_state' from public.party_status_public where name='Lia'),null,'a guest does not see it');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000004',true);
select is((select count(*)::int from public.party_status_public where name='Lia'),0,'an outsider sees nothing');
select is(private.party_sheet_states('46000000-0000-0000-0000-000000000001'),null::jsonb,'an outsider gets nothing from the function');
select throws_ok($$select public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true)$$,'42501',null,'a narrator of another campaign cannot reveal');

-- Revelar, ocultar e sair ------------------------------------------------------------------
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000001',true);
create temporary table before_reveal as select
  (select version from public.character_sheets where name='Lia') as sheet_version,
  (select revision from public.character_sheet_notifications where owner_id='16000000-0000-0000-0000-000000000002') as revision;
select is(public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true),'{"state":"torpor","revealed":true}'::jsonb,'narrator reveals');
select is((select version from public.character_sheets where name='Lia'),(select sheet_version from before_reveal),'revealing keeps the sheet version, so nobody loses an edit');
select is((select revision from public.character_sheet_notifications where owner_id='16000000-0000-0000-0000-000000000002'),(select revision+1 from before_reveal),'other windows are told once');
select throws_ok($$select public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',null)$$,'22023',null,'null is refused');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select (states->>'life_state')||':'||(states->>'life_revealed') from public.party_status_public where name='Lia'),'torpor:true','the table sees the revealed Torpor');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000001',true);
select is((public.v3_life_action('46000000-0000-0000-0000-000000000001','56000000-0000-0000-0000-000000000002','torpor',null,null,'Segue em torpor, nova estaca'))->>'state','torpor','Torpor recorded again');
select is(public.v3_life_state('46000000-0000-0000-0000-000000000001')->>'revealed','true','recording it again keeps the reveal');
select is(public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',false)->>'revealed','false','narrator hides it again');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select states->>'life_state' from public.party_status_public where name='Lia'),null,'hidden again for the table');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000001',true);
select is(public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true)->>'revealed','true','revealed once more');
select is(public.v3_life_action('46000000-0000-0000-0000-000000000001','56000000-0000-0000-0000-000000000003','despertar',null,null,'Repouso cumprido e teste aprovado')->>'state','active','Lia awakens');
select is(public.v3_life_state('46000000-0000-0000-0000-000000000001')->>'revealed','false','leaving Torpor undoes the reveal');
select is(public.v3_life_action('46000000-0000-0000-0000-000000000001','56000000-0000-0000-0000-000000000004','torpor',null,null,'Novo torpor meses depois')->>'state','torpor','a second Torpor');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select states->>'life_state' from public.party_status_public where name='Lia'),null,'the second Torpor starts hidden');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000001',true);
select public.v3_reveal_torpor('46000000-0000-0000-0000-000000000001',true);
select is(public.v3_life_action('46000000-0000-0000-0000-000000000001','56000000-0000-0000-0000-000000000005','morte_final',null,null,'Morte Final confirmada na mesa')->>'state','final_death','Final Death after a revealed Torpor');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select states->>'life_state' from public.party_status_public where name='Lia'),null,'Final Death stays with the owner and the narrator');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000001',true);
reset role;
insert into public.character_sheets(id,campaign_id,template_id,owner_id,name,values) values
('46000000-0000-0000-0000-000000000003','26000000-0000-0000-0000-000000000001','36000000-0000-0000-0000-000000000001','16000000-0000-0000-0000-000000000002','Nael',
 '{"nome":"Nael","pontos_sangue":5,"ant_geracao":0,"dano_letal":7,"dano_contundente":0,"dano_agravado":0}');
set local role authenticated;
select is(public.v3_apply_damage('46000000-0000-0000-0000-000000000003','56000000-0000-0000-0000-000000000006','letal',1)->>'state','torpor','a blow on a full track enters Torpor');
select is(public.v3_life_action('46000000-0000-0000-0000-000000000003','56000000-0000-0000-0000-000000000007','torpor',null,null,repeat('á',240))->>'state','torpor','the longest allowed note is recorded');
select throws_ok($$select public.adjust_sheet_number_idempotent('46000000-0000-0000-0000-000000000003','56000000-0000-0000-0000-000000000008','pontos_sangue',0,'v3 life torpor')$$,'22023',null,'an ordinary adjustment still refuses zero');
select is((select count(*)::int from public.v3_life_states where revealed),0,'Torpor by damage starts hidden');
select set_config('request.jwt.claim.sub','16000000-0000-0000-0000-000000000003',true);
select is((select count(*)::int from public.v3_life_states),0,'another player reads no row of the life table');
select throws_ok($$update public.party_status_public set name='x'$$,'42501',null,'the view stays read only');
reset role;
select ok(not has_function_privilege('anon','public.v3_reveal_torpor(uuid,boolean)','execute'),'visitors cannot call the reveal');
select * from finish();
rollback;
