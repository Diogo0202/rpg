begin;
select plan(71);

insert into auth.users(id,aud,role,email) values
 ('07900000-0000-4000-8000-000000000001','authenticated','authenticated','mapa-dono@example.test'),
 ('07900000-0000-4000-8000-000000000002','authenticated','authenticated','mapa-mestre@example.test'),
 ('07900000-0000-4000-8000-000000000003','authenticated','authenticated','mapa-jogador@example.test'),
 ('07900000-0000-4000-8000-000000000004','authenticated','authenticated','mapa-convidado@example.test'),
 ('07900000-0000-4000-8000-000000000005','authenticated','authenticated','mapa-fora@example.test');
insert into public.campaigns(id,owner_id,name) values
 ('07910000-0000-4000-8000-000000000001','07900000-0000-4000-8000-000000000001','Mapa'),
 ('07910000-0000-4000-8000-000000000002','07900000-0000-4000-8000-000000000005','Outra');
insert into public.campaign_members(campaign_id,user_id,role) values
 ('07910000-0000-4000-8000-000000000001','07900000-0000-4000-8000-000000000002','master'),
 ('07910000-0000-4000-8000-000000000001','07900000-0000-4000-8000-000000000003','player'),
 ('07910000-0000-4000-8000-000000000001','07900000-0000-4000-8000-000000000004','guest');
insert into public.world_entities(id,campaign_id,kind,name,created_by) values
 ('07950000-0000-4000-8000-000000000001','07910000-0000-4000-8000-000000000001','npc','Capitão','07900000-0000-4000-8000-000000000001'),
 ('07950000-0000-4000-8000-000000000002','07910000-0000-4000-8000-000000000002','npc','Alheio','07900000-0000-4000-8000-000000000005');
insert into public.narrative_maps(id,campaign_id,title) values('07920000-0000-4000-8000-000000000002','07910000-0000-4000-8000-000000000002','Alheio');
insert into public.narrative_map_regions(id,campaign_id,map_id,name) values('07930000-0000-4000-8000-00000000000d','07910000-0000-4000-8000-000000000002','07920000-0000-4000-8000-000000000002','Alheia');
insert into public.narrative_map_blessings(id,campaign_id,map_id,name) values('07940000-0000-4000-8000-000000000003','07910000-0000-4000-8000-000000000002','07920000-0000-4000-8000-000000000002','Alheia');

set local role authenticated;
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000002',true);
select lives_ok($$insert into public.narrative_maps(id,campaign_id,title,narrator_notes) values('07920000-0000-4000-8000-000000000001','07910000-0000-4000-8000-000000000001','Mapa','SEGREDO-mapa')$$,'mestre cria o mapa');
select is((select (select count(*) from public.narrative_map_regions)+(select count(*) from public.narrative_map_encounters)+(select count(*) from public.narrative_map_blessings)+(select count(*) from public.narrative_map_routes)),0::bigint,'o mapa nasce vazio');
select throws_ok($$insert into public.narrative_maps(campaign_id,title) values('07910000-0000-4000-8000-000000000001','Outro')$$,'23505',null,'um mapa por campanha');
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000001',true);
select lives_ok($$insert into public.narrative_map_regions(id,campaign_id,map_id,name,narrator_notes,revealed) values
 ('07930000-0000-4000-8000-00000000000a','07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','Alfa','SEGREDO-a',true),('07930000-0000-4000-8000-00000000000b','07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','Beta','',true),('07930000-0000-4000-8000-00000000000c','07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','Oculta','SEGREDO-h',false)$$,'dono cria regiões');
select lives_ok($$insert into public.narrative_map_routes(campaign_id,map_id,from_region_id,to_region_id,label,narrator_notes,revealed) values
 ('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','07930000-0000-4000-8000-00000000000b','aberta','SEGREDO-rota',true),('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','07930000-0000-4000-8000-00000000000c','para-oculta','',true),('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000b','07930000-0000-4000-8000-00000000000a','fechada','',false)$$,'dono cria rotas');
select lives_ok($$insert into public.narrative_map_blessings(id,campaign_id,map_id,name,narrator_notes,revealed) values
 ('07940000-0000-4000-8000-000000000001','07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','Visivel','SEGREDO-bencao',true),('07940000-0000-4000-8000-000000000002','07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','Escondida','',false)$$,'dono cria bênçãos');
select lives_ok($$insert into public.narrative_map_encounters(campaign_id,map_id,region_id,name,narrator_notes,entity_id,blessing_id,revealed) values
 ('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','Vigia','SEGREDO-enc','07950000-0000-4000-8000-000000000001','07940000-0000-4000-8000-000000000001',true),('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','Sombrio','',null,'07940000-0000-4000-8000-000000000002',true),
 ('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','Guardado','',null,null,false),('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000c','Na oculta','',null,null,true)$$,'dono cria encontros');
select lives_ok($$update public.narrative_map_encounters set difficulty=13, threat='alto', signal='sino ao longe', response='SEGREDO-resposta', consequence='SEGREDO-consequencia' where name='Vigia'$$,'dono preenche o encontro');
select lives_ok($$update public.narrative_map_blessings set effect='efeito visivel', source='Caderno, p. 2' where name='Visivel'$$,'dono preenche a bênção');
select throws_ok($$update public.narrative_map_encounters set difficulty=31 where name='Vigia'$$,'23514',null,'dificuldade tem limite');
select throws_ok($$update public.narrative_map_encounters set difficulty=-1 where name='Vigia'$$,'23514',null,'dificuldade não é negativa');
select throws_ok($$update public.narrative_map_encounters set threat='extremo' where name='Vigia'$$,'23514',null,'ameaça só aceita três níveis');
select lives_ok($$update public.narrative_map_encounters set difficulty=null, threat=null where name='Sombrio'$$,'dificuldade e ameaça são opcionais');
select throws_ok($$insert into public.narrative_map_routes(campaign_id,map_id,from_region_id,to_region_id) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','07930000-0000-4000-8000-00000000000a')$$,'23514',null,'rota precisa de duas regiões');
select throws_ok($$insert into public.narrative_map_routes(campaign_id,map_id,from_region_id,to_region_id) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','07930000-0000-4000-8000-00000000000d')$$,'23503',null,'rota não sai do mapa');
select throws_ok($$insert into public.narrative_map_encounters(campaign_id,map_id,region_id,name,entity_id) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','x','07950000-0000-4000-8000-000000000002')$$,'23503',null,'antagonista de outra campanha é recusado');
select throws_ok($$insert into public.narrative_map_encounters(campaign_id,map_id,region_id,name,blessing_id) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','07930000-0000-4000-8000-00000000000a','x','07940000-0000-4000-8000-000000000003')$$,'23503',null,'bênção de outra campanha é recusada');
select throws_ok($$insert into public.narrative_map_regions(campaign_id,map_id,name) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000002','x')$$,'23503',null,'região não entra no mapa alheio');
select throws_ok($$update public.narrative_maps set tension=7 where id='07920000-0000-4000-8000-000000000001'$$,'23514',null,'tensão não passa do limite');
select lives_ok($$update public.narrative_maps set tension_limit=8, tension=8 where id='07920000-0000-4000-8000-000000000001'$$,'o limite é configurável');
select throws_ok($$update public.narrative_maps set tension_limit=4 where id='07920000-0000-4000-8000-000000000001'$$,'23514',null,'limite não fica abaixo da tensão');
select is((select version from public.narrative_maps where id='07920000-0000-4000-8000-000000000001'),2,'o banco conta a versão');
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000003',true);
select is((select public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->>'map'),null,'mapa oculto não aparece ao jogador');
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000002',true);
update public.narrative_maps set revealed=true where id='07920000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000003',true);
select is((select coalesce(string_agg(i->>'name',',' order by i->>'name'),'') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'regions') i),'Alfa,Beta','jogador vê só regiões reveladas');
select is((select string_agg(i->>'label',',') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'routes') i),'aberta','jogador vê rota só com as duas pontas reveladas');
select is((select coalesce(string_agg(i->>'name',',' order by i->>'name'),'') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'blessings') i),'Visivel','jogador vê só bênção revelada');
select is((select coalesce(string_agg(i->>'name',',' order by i->>'name'),'') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i),'Sombrio,Vigia','jogador vê só encontro revelado em região revelada');
select is((select i->>'blessing_id' from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i where i->>'name'='Sombrio'),null,'jogador não recebe o id da bênção oculta');
select is((select public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')::text ~ 'SEGREDO|narrator_notes|Escondida|Oculta|Guardado'),false,'jogador não recebe notas nem nomes ocultos');
select is((select (i->>'signal') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i where i->>'name'='Vigia'),'sino ao longe','jogador recebe o sinal');
select is((select count(*) from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i where i ?| array['response','consequence','difficulty','threat']),0::bigint,'jogador não recebe resposta, consequência, dificuldade nem ameaça');
select is((select (i->>'effect')||' | '||(i->>'source') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'blessings') i),'efeito visivel | Caderno, p. 2','jogador recebe efeito e fonte da bênção');
select is((select count(*) from public.narrative_maps),0::bigint,'jogador não lê narrative_maps direto');
select is((select count(*) from public.narrative_map_regions),0::bigint,'jogador não lê narrative_map_regions direto');
select is((select count(*) from public.narrative_map_routes),0::bigint,'jogador não lê narrative_map_routes direto');
select is((select count(*) from public.narrative_map_blessings),0::bigint,'jogador não lê narrative_map_blessings direto');
select is((select count(*) from public.narrative_map_encounters),0::bigint,'jogador não lê narrative_map_encounters direto');
select throws_ok($$insert into public.narrative_map_blessings(campaign_id,map_id,name) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','x')$$,'42501',null,'jogador não cria linha');
update public.narrative_map_regions set revealed=true;
delete from public.narrative_map_regions;
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000004',true);
select is((select coalesce(string_agg(i->>'name',',' order by i->>'name'),'') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'regions') i),'Alfa,Beta','convidado vê só regiões reveladas');
select is((select string_agg(i->>'label',',') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'routes') i),'aberta','convidado vê rota só com as duas pontas reveladas');
select is((select coalesce(string_agg(i->>'name',',' order by i->>'name'),'') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'blessings') i),'Visivel','convidado vê só bênção revelada');
select is((select coalesce(string_agg(i->>'name',',' order by i->>'name'),'') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i),'Sombrio,Vigia','convidado vê só encontro revelado em região revelada');
select is((select i->>'blessing_id' from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i where i->>'name'='Sombrio'),null,'convidado não recebe o id da bênção oculta');
select is((select public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')::text ~ 'SEGREDO|narrator_notes|Escondida|Oculta|Guardado'),false,'convidado não recebe notas nem nomes ocultos');
select is((select (i->>'signal') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i where i->>'name'='Vigia'),'sino ao longe','convidado recebe o sinal');
select is((select count(*) from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'encounters') i where i ?| array['response','consequence','difficulty','threat']),0::bigint,'convidado não recebe resposta, consequência, dificuldade nem ameaça');
select is((select (i->>'effect')||' | '||(i->>'source') from jsonb_array_elements(public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')->'blessings') i),'efeito visivel | Caderno, p. 2','convidado recebe efeito e fonte da bênção');
select is((select count(*) from public.narrative_maps),0::bigint,'convidado não lê narrative_maps direto');
select is((select count(*) from public.narrative_map_regions),0::bigint,'convidado não lê narrative_map_regions direto');
select is((select count(*) from public.narrative_map_routes),0::bigint,'convidado não lê narrative_map_routes direto');
select is((select count(*) from public.narrative_map_blessings),0::bigint,'convidado não lê narrative_map_blessings direto');
select is((select count(*) from public.narrative_map_encounters),0::bigint,'convidado não lê narrative_map_encounters direto');
select throws_ok($$insert into public.narrative_map_blessings(campaign_id,map_id,name) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','x')$$,'42501',null,'convidado não cria linha');
update public.narrative_map_regions set revealed=true;
delete from public.narrative_map_regions;
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000001',true);
select is((select count(*)||' '||count(*) filter (where revealed) from public.narrative_map_regions),'3 2','jogador e convidado não mudaram nem apagaram regiões');
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000005',true);
select throws_ok($$select public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')$$,'42501',null,'conta de fora não usa a visão');
select is((select count(*) from public.narrative_maps where campaign_id='07910000-0000-4000-8000-000000000001'),0::bigint,'conta de fora não lê narrative_maps');
select is((select count(*) from public.narrative_map_regions where campaign_id='07910000-0000-4000-8000-000000000001'),0::bigint,'conta de fora não lê narrative_map_regions');
select is((select count(*) from public.narrative_map_routes where campaign_id='07910000-0000-4000-8000-000000000001'),0::bigint,'conta de fora não lê narrative_map_routes');
select is((select count(*) from public.narrative_map_blessings where campaign_id='07910000-0000-4000-8000-000000000001'),0::bigint,'conta de fora não lê narrative_map_blessings');
select is((select count(*) from public.narrative_map_encounters where campaign_id='07910000-0000-4000-8000-000000000001'),0::bigint,'conta de fora não lê narrative_map_encounters');
select throws_ok($$insert into public.narrative_map_regions(campaign_id,map_id,name) values('07910000-0000-4000-8000-000000000001','07920000-0000-4000-8000-000000000001','x')$$,'42501',null,'conta de fora não cria região');
select set_config('request.jwt.claim.sub','07900000-0000-4000-8000-000000000002',true);
select lives_ok($$delete from public.world_entities where id='07950000-0000-4000-8000-000000000001'$$,'entidade ligada pode ser excluída');
select is((select count(*) from public.narrative_map_encounters where name='Vigia' and entity_id is null and campaign_id is not null),1::bigint,'o encontro fica sem antagonista');
select lives_ok($$delete from public.narrative_map_blessings where id='07940000-0000-4000-8000-000000000001'$$,'bênção ligada pode ser excluída');
select is((select count(*) from public.narrative_map_encounters where name='Vigia' and blessing_id is null),1::bigint,'o encontro fica sem bênção');
set local role anon;
select throws_ok($$select public.narrative_map_player_view('07910000-0000-4000-8000-000000000001')$$,'42501',null,'anon não usa a visão');
select throws_ok($$select 1 from public.narrative_maps$$,'42501',null,'anon não lê narrative_maps');
select throws_ok($$select 1 from public.narrative_map_regions$$,'42501',null,'anon não lê narrative_map_regions');
select throws_ok($$select 1 from public.narrative_map_routes$$,'42501',null,'anon não lê narrative_map_routes');
select throws_ok($$select 1 from public.narrative_map_blessings$$,'42501',null,'anon não lê narrative_map_blessings');
select throws_ok($$select 1 from public.narrative_map_encounters$$,'42501',null,'anon não lê narrative_map_encounters');

select * from finish();
rollback;
