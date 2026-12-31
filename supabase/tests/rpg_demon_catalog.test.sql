begin;
select plan(34);

insert into auth.users(id,aud,role,email) values
 ('0d500000-0000-4000-8000-000000000001','authenticated','authenticated','demo-dono@example.test'),
 ('0d500000-0000-4000-8000-000000000002','authenticated','authenticated','demo-mestre@example.test'),
 ('0d500000-0000-4000-8000-000000000003','authenticated','authenticated','demo-jogador@example.test'),
 ('0d500000-0000-4000-8000-000000000004','authenticated','authenticated','demo-convidado@example.test'),
 ('0d500000-0000-4000-8000-000000000005','authenticated','authenticated','demo-fora@example.test');
insert into public.campaigns(id,owner_id,name) values
 ('0d510000-0000-4000-8000-000000000001','0d500000-0000-4000-8000-000000000001','Demônio'),
 ('0d510000-0000-4000-8000-000000000002','0d500000-0000-4000-8000-000000000001','Sem modelo');
insert into public.campaign_members(campaign_id,user_id,role) values
 ('0d510000-0000-4000-8000-000000000001','0d500000-0000-4000-8000-000000000002','master'),
 ('0d510000-0000-4000-8000-000000000001','0d500000-0000-4000-8000-000000000003','player'),
 ('0d510000-0000-4000-8000-000000000001','0d500000-0000-4000-8000-000000000004','guest');
insert into public.system_templates(id,campaign_id,owner_id,name,status,schema) values
 ('0d520000-0000-4000-8000-000000000001','0d510000-0000-4000-8000-000000000001','0d500000-0000-4000-8000-000000000001',
  'Demônio','approved','{"system_key":"demon-the-fallen","fields":[{"id":"nome","kind":"text"},{"id":"dou_carne","kind":"number"}]}');

set local role authenticated;
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000001',true);
select is((select count(*) from public.demon_reference_entries), 15::bigint, 'referência tem 15 entradas');
select is((select count(*) from public.demon_reference_entries where source_page is null or source_title = ''), 0::bigint, 'toda entrada tem página');
select is((select string_agg(name || ':' || coalesce(lore_field, 'pendente'), ', ' order by position) from public.demon_reference_entries where kind = 'forma'),
  'Ellil:pendente, Antu:pendente, Zaltu:pendente, Kishar:dou_terra, Anshar:dou_firmamento', 'Doutrina sem fonte fica pendente');
select is(public.import_demon_reference('0d510000-0000-4000-8000-000000000001'), 15, 'dono importa tudo');
select is(public.import_demon_reference('0d510000-0000-4000-8000-000000000001'), 0, 'segundo clique não duplica');
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000002',true);
select is(public.import_demon_reference('0d510000-0000-4000-8000-000000000001'), 0, 'segunda pessoa não duplica');
select is((select count(*) from public.demon_evocation_catalog) + (select count(*) from public.demon_campaign_entries), 15::bigint, '15 entradas na campanha');
select is((select count(*) from public.demon_evocation_catalog where required_rank is not null or faith_cost is not null), 0::bigint, 'nível e custo não são inventados');
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000001',true);
select throws_ok($$select public.import_demon_reference('0d510000-0000-4000-8000-000000000002')$$, '22023', null, 'sem modelo aprovado não importa');
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000002',true);

select lives_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',null,null,
  '{"name":"Rito da mesa","note":"Anotado do livro da mesa.","source_title":"Livro da mesa","source_page":"12"}')$$, 'mestre cadastra');
select throws_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',null,null,
  '{"name":"Sem página","note":"Anotado do livro da mesa.","source_title":"Livro da mesa"}')$$, '22023', null, 'cadastro exige página');
select throws_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',null,null,
  '{"name":"Sem fonte","note":"Anotado do livro da mesa.","source_page":"3"}')$$, '22023', null, 'cadastro exige fonte');
select throws_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',null,null,
  '{"name":"RITO DA MESA","note":"Anotado do livro da mesa.","source_title":"Livro da mesa","source_page":"12"}')$$, '23505', null, 'nome repetido é recusado');
select lives_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',
  (select id from public.demon_campaign_entries where name='Rito da mesa'), 1,
  '{"name":"Rito da mesa","note":"Texto revisto pelo mestre.","source_title":"Livro da mesa","source_page":"13"}')$$, 'mestre edita');
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000001',true);
select throws_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',
  (select id from public.demon_campaign_entries where name='Rito da mesa'), 1,
  '{"name":"Rito da mesa","note":"Versão velha do dono.","source_title":"Livro da mesa","source_page":"13"}')$$, '40001', null, 'versão velha não sobrescreve');
select is((select note||'|'||version from public.demon_campaign_entries where name='Rito da mesa'), 'Texto revisto pelo mestre.|2', 'o texto do mestre fica');
select lives_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',
  (select id from public.demon_campaign_entries where name='Rito da mesa'), 2,
  '{"name":"Rito da mesa","note":"Revisão do dono da mesa.","source_title":"Livro da mesa","source_page":"13"}')$$, 'dono edita com a versão atual');
select is((select created_by||' '||updated_by from public.demon_campaign_entries where name='Rito da mesa'),
  '0d500000-0000-4000-8000-000000000002 0d500000-0000-4000-8000-000000000001', 'autoria original é preservada');
select lives_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','evocacao',
  (select id from public.demon_evocation_catalog where name='Fade'), 1,
  '{"name":"Fade","lore_field":"dou_humanidade","required_rank":"3","faith_cost":"1","note":"Nível e custo conferidos na mesa.","source_title":"Módulo básico","source_page":"174"}')$$, 'narrador completa a evocação');
select is(public.import_demon_reference('0d510000-0000-4000-8000-000000000001'), 0, 'importar de novo não desfaz a edição');
select is((select required_rank::text||'|'||version from public.demon_evocation_catalog where name='Fade'), '3|2', 'edição mantida');

select throws_ok($$insert into public.demon_campaign_entries(campaign_id,kind,name,note,source_title,source_page)
  values ('0d510000-0000-4000-8000-000000000001','pacto','Direto','Gravação direta na tabela.','x y',1)$$, '42501', null, 'sem gravação direta');

select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.demon_campaign_entries), 11::bigint, 'jogador lê');
select throws_ok($$select public.import_demon_reference('0d510000-0000-4000-8000-000000000001')$$, '42501', null, 'jogador não importa');
select throws_ok($$select public.save_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',null,null,'{}')$$, '42501', null, 'jogador não cadastra');
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.demon_evocation_catalog), 5::bigint, 'convidado lê');
select throws_ok($$select public.delete_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',
  (select id from public.demon_campaign_entries where name='Rito da mesa'), 3)$$, '42501', null, 'convidado não exclui');
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000005',true);
select is((select count(*) from public.demon_campaign_entries) + (select count(*) from public.demon_evocation_catalog), 0::bigint, 'quem está fora não lê');
select throws_ok($$select public.import_demon_reference('0d510000-0000-4000-8000-000000000001')$$, '42501', null, 'quem está fora não importa');

reset role;
set local role anon;
select throws_ok($$select * from public.demon_reference_entries$$, '42501', null, 'anônimo não lê a referência');
select throws_ok($$select public.import_demon_reference('0d510000-0000-4000-8000-000000000001')$$, '42501', null, 'anônimo não importa');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','0d500000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.delete_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',
  (select id from public.demon_campaign_entries where name='Rito da mesa'), 1)$$, '40001', null, 'exclusão com versão velha é recusada');
select lives_ok($$select public.delete_demon_entry('0d510000-0000-4000-8000-000000000001','ritual',
  (select id from public.demon_campaign_entries where name='Rito da mesa'), 3)$$, 'mestre exclui');
select is((select count(*) from public.demon_campaign_entries where name='Rito da mesa'), 0::bigint, 'excluído');
select * from finish();
rollback;
