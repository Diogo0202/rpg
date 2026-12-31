-- Equipar item: O Um Anel v3 acumula armadura e elmo; os outros sistemas trocam por categoria.
begin;
select plan(13);

insert into auth.users (id) values ('1c000000-0000-4000-8000-000000000001');
insert into public.campaigns (id, owner_id, name) values ('2c000000-0000-4000-8000-000000000001', '1c000000-0000-4000-8000-000000000001', 'Equipar');
insert into public.system_templates (id, campaign_id, owner_id, name, version, status, schema)
select '3c000000-0000-4000-8000-000000000001', '2c000000-0000-4000-8000-000000000001', '1c000000-0000-4000-8000-000000000001',
  template ->> 'name', 3, 'approved', template from test_fixtures.system_starters where id = 'one-ring';
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3c000000-0000-4000-8000-000000000002', '2c000000-0000-4000-8000-000000000001', '1c000000-0000-4000-8000-000000000001', 'Comum', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null}]}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '1c000000-0000-4000-8000-000000000001', true);

create temporary table heroi as select id from public.create_one_ring_sheet(
  '2c000000-0000-4000-8000-000000000001', '3c000000-0000-4000-8000-000000000001', 'Herói', '{"nome":"Herói SQL","idade":100,"linhagem":"Anões do Povo de Durin","vocacao":"Caçador de Tesouros","anel_atributos":"1","anel_favorecida_cultura":"travel","anel_favorecidas_chamado":["explore","scan"],"anel_combate_principal":"machados","anel_combate_secundario":"arcos","tracos_distintivos":["Astuto","Cauteloso"],"anel_virtude":"resilience","anel_recompensa":"keen","anel_recompensa_alvo":"axe","anel_armas":["axe"],"anel_armadura":"leather_shirt","anel_escudo":"none","anel_elmo":false,"anel_itens_uteis":[],"corpo":7,"coracao":2,"astucia":5,"base_vigor":22,"base_esperanca":8,"base_aparar":10,"bencao_cultural":"Formidável","padrao_vida":"Próspero","idiomas":["Língua Comum","Khuzdul"],"tesouro":90,"caminho_sombra":"Doença do Dragão","traco_chamado":"Ladroagem","awe":2,"enhearten":0,"persuade":0,"athletics":1,"travel":3,"stealth":0,"awareness":0,"insight":0,"scan":3,"hunting":0,"healing":0,"explore":2,"song":1,"courtesy":1,"riddle":2,"craft":2,"battle":1,"lore":1,"machados":2,"arcos":1,"lancas":0,"espadas":0,"pericias_favorecidas":["Viagem","Exploração","Busca"],"virtudes":["Resiliência"],"valor":1,"sabedoria":1,"bonus_vigor":2,"bonus_esperanca":0,"bonus_aparar":0,"desconto_tn_corpo":0,"desconto_tn_coracao":0,"desconto_tn_astucia":0,"recompensas":["Afiada"],"bonus_escudo":0,"bonus_protecao":0,"armadura":1,"carga":4,"equipamento":["Machado","Camisa de Couro"],"vigor_marcha":31,"esperanca":10,"sombra":0,"cicatrizes":0,"cansaco":0,"ferimento_dias":0,"pontos_aventura":0,"pontos_habilidade":0,"experiencia":0,"ferido":false}'::jsonb);
-- A criação do teste não traz elmo; ele entra como item da ficha, na mesma categoria da armadura.
insert into public.character_inventory (sheet_id, campaign_id, name, category, acquired) values
  ((select id from heroi), '2c000000-0000-4000-8000-000000000001', 'Elmo', 'armor', true),
  ((select id from heroi), '2c000000-0000-4000-8000-000000000001', 'Escudo', 'equipment', true),
  ((select id from heroi), '2c000000-0000-4000-8000-000000000001', 'Elmo pendente', 'armor', false);
create function pg_temp.equipar(p_name text, p_sheet uuid) returns public.character_inventory language sql as $$
  select public.equip_character_item(id, version) from public.character_inventory where sheet_id = p_sheet and name = p_name
$$;
create function pg_temp.equipados(p_sheet uuid) returns text language sql as $$
  select string_agg(name, ',' order by name) from public.character_inventory where sheet_id = p_sheet and equipped
$$;

select lives_ok($$select pg_temp.equipar('Elmo', (select id from heroi))$$, 'O Um Anel: equipar o elmo');
select is(pg_temp.equipados((select id from heroi)), 'Camisa de Couro,Elmo,Machado', 'armadura continua equipada com o elmo');
select lives_ok($$select pg_temp.equipar('Escudo', (select id from heroi))$$, 'O Um Anel: categoria equipamento pode ser equipada');
select is(pg_temp.equipados((select id from heroi)), 'Camisa de Couro,Elmo,Escudo,Machado', 'escudo soma aos demais');
select throws_ok($$select pg_temp.equipar('Elmo pendente', (select id from heroi))$$, 'P0001', 'item cannot be equipped', 'item pendente não é equipado');

insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('4c000000-0000-4000-8000-000000000001', '2c000000-0000-4000-8000-000000000001', '3c000000-0000-4000-8000-000000000002',
   '1c000000-0000-4000-8000-000000000001', 'Comum', '{}');
insert into public.character_inventory (sheet_id, campaign_id, name, category, acquired) values
  ('4c000000-0000-4000-8000-000000000001', '2c000000-0000-4000-8000-000000000001', 'Colete', 'armor', true),
  ('4c000000-0000-4000-8000-000000000001', '2c000000-0000-4000-8000-000000000001', 'Capacete', 'armor', true),
  ('4c000000-0000-4000-8000-000000000001', '2c000000-0000-4000-8000-000000000001', 'Faca', 'weapon', true),
  ('4c000000-0000-4000-8000-000000000001', '2c000000-0000-4000-8000-000000000001', 'Corda', 'equipment', true);
select lives_ok($$select pg_temp.equipar('Colete', '4c000000-0000-4000-8000-000000000001')$$, 'sistema comum: primeira armadura');
select lives_ok($$select pg_temp.equipar('Faca', '4c000000-0000-4000-8000-000000000001')$$, 'sistema comum: arma');
select lives_ok($$select pg_temp.equipar('Capacete', '4c000000-0000-4000-8000-000000000001')$$, 'sistema comum: segunda armadura');
select is(pg_temp.equipados('4c000000-0000-4000-8000-000000000001'), 'Capacete,Faca', 'sistema comum mantém uma armadura');
select throws_ok($$select pg_temp.equipar('Corda', '4c000000-0000-4000-8000-000000000001')$$, 'P0001', 'item cannot be equipped', 'sistema comum recusa equipamento');
select is(pg_temp.equipados('4c000000-0000-4000-8000-000000000001'), 'Capacete,Faca', 'recusa não altera o que estava equipado');
select ok((select bool_and(one_ring_loadout) from public.character_inventory where sheet_id = (select id from heroi)), 'a marca vem do modelo aprovado');
select ok((select not bool_or(one_ring_loadout) from public.character_inventory where sheet_id = '4c000000-0000-4000-8000-000000000001'), 'sistema comum não recebe a marca');

select * from finish();
rollback;
