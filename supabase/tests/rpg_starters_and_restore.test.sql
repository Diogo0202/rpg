-- Starters aprováveis, restauração sem inventário duplicado e arquivos v1 antigos.
-- test_fixtures.system_starters vem de shared/rules/system-starters.ts (scripts/test-db.mjs).
begin;
select plan((select count(*)::integer from test_fixtures.system_starters) + 24);

insert into auth.users (id) values
  ('1f000000-0000-4000-8000-000000000001'), ('1f000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name)
values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Starters e backup');
insert into public.campaign_members (campaign_id, user_id, role)
values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000002', 'player');

-- Modelo com os limites opcionais.
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
values ('3f000000-0000-4000-8000-000000000001', '2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001',
  'Com limites', 'approved', '{"fields":[
    {"id":"nome","label":"Nome","kind":"text","required":true,"options":[],"expression":null,"max_length":20},
    {"id":"forca","label":"Força","kind":"number","required":false,"options":[],"expression":null,"min":0,"max":5},
    {"id":"posses","label":"Posses","kind":"collection","required":false,"options":[],"expression":null,"min_items":0,"max_items":2,"max_length":10,"item_options":["corda","faca","mapa"],"private":true}]}');

create function pg_temp.caso(total integer) returns jsonb language sql as $$
  select jsonb_build_object('name', 'Limite', 'version', 1, 'fields', jsonb_build_array(
    jsonb_build_object('id','pai','label','Pai','kind','select','required',false,'options',jsonb_build_array('a'),'expression',null),
    jsonb_build_object('id','filho','label','Filho','kind','select','required',false,'options','[]'::jsonb,'expression',null,
      'depends_on', jsonb_build_object('field_id','pai','cases', jsonb_build_array(jsonb_build_object('equals','a',
        'options', (select jsonb_agg('op' || n) from generate_series(1, total) n)))))))
$$;

-- Arquivo v1 antigo: sem nenhuma chave opcional. p_patch altera um campo.
create function pg_temp.arquivo(p_field integer default null, p_patch jsonb default '{}', p_values jsonb default '{"nome":"Lia","forca":3}')
returns jsonb language sql as $$
  select jsonb_build_object('format','rpg-nexus-sheet','format_version',1,'name','Lia','values',p_values,'effects','[]'::jsonb,
    'template', jsonb_build_object('name','Com limites','version',1,'fields', (
      select jsonb_agg((f - array['min','max','max_length','min_items','max_items','item_options','paired_with','private'])
        || case when ord - 1 = p_field then p_patch else '{}'::jsonb end order by ord)
      from public.system_templates t, jsonb_array_elements(t.schema -> 'fields') with ordinality x(f, ord)
      where t.id = '3f000000-0000-4000-8000-000000000001')))
$$;
create function pg_temp.restaurar(backup jsonb, template uuid default '3f000000-0000-4000-8000-000000000001')
returns text language sql as $$
  select format('select public.restore_character_backup(%L, %L, %L::jsonb)', '2f000000-0000-4000-8000-000000000001', template, backup)
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1f000000-0000-4000-8000-000000000001', true);

-- Todos os starters são aprovados sem alteração.
select lives_ok(format(
  'insert into public.system_templates (campaign_id, owner_id, name, version, status, approved_at, schema) '
  'select %L, %L, template ->> ''name'', (template ->> ''version'')::integer, ''approved'', now(), template '
  'from test_fixtures.system_starters where id = %L',
  '2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', id), 'starter aprovado: ' || id)
from test_fixtures.system_starters order by id;

select lives_ok(format($$insert into public.system_templates (campaign_id, owner_id, name, status, schema)
  values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Caso 128', 'approved', %L)$$, pg_temp.caso(128)),
  '128 opções por caso são aceitas');
select throws_ok(format($$insert into public.system_templates (campaign_id, owner_id, name, status, schema)
  values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Caso 129', 'approved', %L)$$, pg_temp.caso(129)),
  'P0001', null, '129 opções por caso são recusadas');

-- Arquivo antigo, sem limites.
select lives_ok(pg_temp.restaurar(pg_temp.arquivo()), 'arquivo sem as chaves opcionais é aceito');
select lives_ok(pg_temp.restaurar(pg_temp.arquivo(1, '{"min":0,"max":5,"private":false}')), 'chaves iguais ao modelo são aceitas');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(1, '{"max":50}')), 'P0001', 'an identical approved campaign template is required', 'max divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(1, '{"min":null}')), 'P0001', 'an identical approved campaign template is required', 'min nulo diverge de min 0');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(0, '{"max_length":500}')), 'P0001', 'an identical approved campaign template is required', 'max_length divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(2, '{"min_items":1}')), 'P0001', 'an identical approved campaign template is required', 'min_items divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(2, '{"max_items":9}')), 'P0001', 'an identical approved campaign template is required', 'max_items divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(2, '{"item_options":["corda"]}')), 'P0001', 'an identical approved campaign template is required', 'item_options divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(2, '{"private":false}')), 'P0001', 'an identical approved campaign template is required', 'private divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(0, '{"paired_with":"forca"}')), 'P0001', 'an identical approved campaign template is required', 'paired_with divergente é recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(1, '{"label":"Vigor"}')), 'P0001', 'an identical approved campaign template is required', 'rótulo divergente continua recusado');
select throws_ok(pg_temp.restaurar(pg_temp.arquivo(p_values => '{"nome":"Lia","forca":9}')), '23514', null, 'o valor é validado pelo limite do modelo aprovado');

-- O Um Anel v3: o inventário é o do arquivo.
select set_config('request.jwt.claim.sub', '1f000000-0000-4000-8000-000000000002', true);
create temporary table heroi as
  select id, template_id from public.create_one_ring_sheet('2f000000-0000-4000-8000-000000000001',
    (select t.id from public.system_templates t, test_fixtures.system_starters s where s.id = 'one-ring' and t.schema = s.template limit 1),
    'Herói SQL', '{"nome":"Herói SQL","idade":100,"linhagem":"Anões do Povo de Durin","vocacao":"Caçador de Tesouros","anel_atributos":"1","anel_favorecida_cultura":"travel","anel_favorecidas_chamado":["explore","scan"],"anel_combate_principal":"machados","anel_combate_secundario":"arcos","tracos_distintivos":["Astuto","Cauteloso"],"anel_virtude":"resilience","anel_recompensa":"keen","anel_recompensa_alvo":"axe","anel_armas":["axe"],"anel_armadura":"leather_shirt","anel_escudo":"none","anel_elmo":false,"anel_itens_uteis":[],"corpo":7,"coracao":2,"astucia":5,"base_vigor":22,"base_esperanca":8,"base_aparar":10,"bencao_cultural":"Formidável","padrao_vida":"Próspero","idiomas":["Língua Comum","Khuzdul"],"tesouro":90,"caminho_sombra":"Doença do Dragão","traco_chamado":"Ladroagem","awe":2,"enhearten":0,"persuade":0,"athletics":1,"travel":3,"stealth":0,"awareness":0,"insight":0,"scan":3,"hunting":0,"healing":0,"explore":2,"song":1,"courtesy":1,"riddle":2,"craft":2,"battle":1,"lore":1,"machados":2,"arcos":1,"lancas":0,"espadas":0,"pericias_favorecidas":["Viagem","Exploração","Busca"],"virtudes":["Resiliência"],"valor":1,"sabedoria":1,"bonus_vigor":2,"bonus_esperanca":0,"bonus_aparar":0,"desconto_tn_corpo":0,"desconto_tn_coracao":0,"desconto_tn_astucia":0,"recompensas":["Afiada"],"bonus_escudo":0,"bonus_protecao":0,"armadura":1,"carga":4,"equipamento":["Machado","Camisa de Couro"],"vigor_marcha":31,"esperanca":10,"sombra":0,"cicatrizes":0,"cansaco":0,"ferimento_dias":0,"pontos_aventura":0,"pontos_habilidade":0,"experiencia":0,"ferido":false}'::jsonb);
select is((select count(*) from public.character_inventory where sheet_id = (select id from heroi)), 2::bigint, 'a criação normal mantém o inventário inicial');
create temporary table arquivo_anel as
  select jsonb_build_object('format','rpg-nexus-sheet','format_version',1,'name','Cópia','values',s.values,'effects','[]'::jsonb,
    'template', jsonb_build_object('fields', t.schema -> 'fields'),
    'inventory', (select jsonb_agg(to_jsonb(i) - array['id','sheet_id','campaign_id','version','updated_at','one_ring_loadout'] order by i.sort_order)
      from public.character_inventory i where i.sheet_id = s.id)) as backup
  from public.character_sheets s join public.system_templates t on t.id = s.template_id where s.id = (select id from heroi);
select lives_ok(pg_temp.restaurar((select backup from arquivo_anel), (select template_id from heroi)), 'o jogador restaura o próprio herói');
select is((select count(*) from public.character_inventory i join public.character_sheets s on s.id = i.sheet_id where s.name = 'Cópia'),
  2::bigint, 'a restauração grava só os itens do arquivo');
select throws_ok(pg_temp.restaurar((select jsonb_set(backup, '{values,corpo}', '6') from arquivo_anel), (select template_id from heroi)),
  '23514', null, 'restaurar não pula a regra de criação de O Um Anel');
select is(current_setting('rpg.restoring_backup', true), 'off', 'a marca de restauração é desligada');

-- Depois de restaurar, a criação normal volta a gerar o inventário.
select lives_ok($$select public.create_one_ring_sheet('2f000000-0000-4000-8000-000000000001', (select template_id from heroi), 'Herói SQL',
  (select values from public.character_sheets where id = (select id from heroi)))$$, 'segunda criação após restaurar');
select is((select count(*) from public.character_inventory), 6::bigint, 'a segunda criação recebe o inventário inicial');
reset role;

-- Duas funções ligam a marca, cada uma com valor fixo, e nenhuma função exposta deixa o cliente
-- escolher a variável. A segunda é o sync do celular (FIC-17), que confere o papel antes.
select is((select string_agg(p.proname::text, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.prosrc ~ 'set_config\s*\(\s*''rpg\.restoring_backup'''),
  'mobile_sync_apply_one,restore_character_backup', 'só as duas restaurações ligam a marca');
select ok((select prosrc ~ 'can_manage_campaign\(p_campaign\) then perform set_config\(''rpg\.restoring_backup'',''on''' from pg_proc where oid = 'private.mobile_sync_apply_one(uuid,uuid,jsonb)'::regprocedure),
  'o sync só liga a marca para quem administra a campanha');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','graphql_public') and p.prosrc ~ 'set_config\s*\(\s*[^''\s]'), 0,
  'nenhuma função exposta passa um nome de variável dinâmico');

select * from finish();
rollback;
