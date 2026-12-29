-- Herói de O Um Anel v3 já evoluído: quem mestra restaura; o jogador segue as regras de criação.
begin;
select plan(17);

insert into auth.users (id) values
  ('1d000000-0000-4000-8000-000000000001'), ('1d000000-0000-4000-8000-000000000002'), ('1d000000-0000-4000-8000-000000000003');
insert into public.campaigns (id, owner_id, name) values ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Anel evoluído');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000002', 'master'),
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000003', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, version, status, schema)
select '3d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001',
  template ->> 'name', 3, 'approved', template from test_fixtures.system_starters where id = 'one-ring';

set local role authenticated;
select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000002', true);
create temporary table heroi as select * from public.create_one_ring_sheet(
  '2d000000-0000-4000-8000-000000000001', '3d000000-0000-4000-8000-000000000001', 'Herói', '{"nome":"Herói SQL","idade":100,"linhagem":"Anões do Povo de Durin","vocacao":"Caçador de Tesouros","anel_atributos":"1","anel_favorecida_cultura":"travel","anel_favorecidas_chamado":["explore","scan"],"anel_combate_principal":"machados","anel_combate_secundario":"arcos","tracos_distintivos":["Astuto","Cauteloso"],"anel_virtude":"resilience","anel_recompensa":"keen","anel_recompensa_alvo":"axe","anel_armas":["axe"],"anel_armadura":"leather_shirt","anel_escudo":"none","anel_elmo":false,"anel_itens_uteis":[],"corpo":7,"coracao":2,"astucia":5,"base_vigor":22,"base_esperanca":8,"base_aparar":10,"bencao_cultural":"Formidável","padrao_vida":"Próspero","idiomas":["Língua Comum","Khuzdul"],"tesouro":90,"caminho_sombra":"Doença do Dragão","traco_chamado":"Ladroagem","awe":2,"enhearten":0,"persuade":0,"athletics":1,"travel":3,"stealth":0,"awareness":0,"insight":0,"scan":3,"hunting":0,"healing":0,"explore":2,"song":1,"courtesy":1,"riddle":2,"craft":2,"battle":1,"lore":1,"machados":2,"arcos":1,"lancas":0,"espadas":0,"pericias_favorecidas":["Viagem","Exploração","Busca"],"virtudes":["Resiliência"],"valor":1,"sabedoria":1,"bonus_vigor":2,"bonus_esperanca":0,"bonus_aparar":0,"desconto_tn_corpo":0,"desconto_tn_coracao":0,"desconto_tn_astucia":0,"recompensas":["Afiada"],"bonus_escudo":0,"bonus_protecao":0,"armadura":1,"carga":4,"equipamento":["Machado","Camisa de Couro"],"vigor_marcha":31,"esperanca":10,"sombra":0,"cicatrizes":0,"cansaco":0,"ferimento_dias":0,"pontos_aventura":0,"pontos_habilidade":0,"experiencia":0,"ferido":false}'::jsonb);

-- A mesa joga: esperança gasta, sombra, ferimento, experiência e perícia comprada.
update public.character_sheets set values = values || jsonb_build_object(
  'esperanca', (values ->> 'esperanca')::integer - 1, 'sombra', 2, 'ferido', true, 'experiencia', 3, 'awe', 4)
 where id = (select id from heroi);

create temporary table arquivo as
  select jsonb_build_object('format','rpg-nexus-sheet','format_version',1,'name','Cópia','values',s.values,'effects','[]'::jsonb,
    'template', jsonb_build_object('fields', t.schema -> 'fields')) as backup
  from public.character_sheets s join public.system_templates t on t.id = s.template_id where s.id = (select id from heroi);
grant select on arquivo to authenticated;

create function pg_temp.restaurar(p_values jsonb default '{}', p_name text default 'Cópia') returns text language sql as $$
  select format('select public.restore_character_backup(%L, %L, %L::jsonb)', '2d000000-0000-4000-8000-000000000001',
    '3d000000-0000-4000-8000-000000000001', jsonb_set(backup || jsonb_build_object('name', p_name), '{values}', (backup -> 'values') || p_values))
  from arquivo
$$;

select lives_ok(pg_temp.restaurar('{"tn_corpo":99}', '  Cópia  '), 'o mestre restaura o herói evoluído');
select is((select name from public.character_sheets where id <> (select id from heroi)), 'Cópia', 'o nome perde os espaços das pontas');
create temporary view copia as select values from public.character_sheets where name = 'Cópia';
select is((select values ->> 'nome' from copia), 'Cópia', 'o campo nome acompanha o nome da ficha');
select ok(not (select values ? 'tn_corpo' from copia), 'fórmula não é gravada como valor');
select is((select values ->> 'esperanca' from copia), (select ((values ->> 'esperanca')::integer - 1)::text from heroi), 'esperança gasta preservada');
select is((select values ->> 'sombra' from copia), '2', 'sombra preservada');
select is((select values ->> 'ferido' from copia), 'true', 'ferimento preservado');
select is((select values ->> 'experiencia' from copia), '3', 'experiência preservada');
select is((select values ->> 'awe' from copia), '4', 'perícia comprada preservada');

select throws_ok(pg_temp.restaurar('{"awe":7}'), '23514', null, 'acima do máximo é recusado mesmo para o mestre');
select throws_ok(pg_temp.restaurar('{"sombra":"muita"}'), 'P0001', null, 'tipo errado é recusado');
select throws_ok(pg_temp.restaurar('{"linhagem":"Orcs"}'), 'P0001', null, 'opção fora da lista é recusada');
select throws_ok(pg_temp.restaurar('{"campo_inventado":1}'), 'P0001', null, 'campo desconhecido é recusado');
select throws_ok($$select public.create_one_ring_sheet('2d000000-0000-4000-8000-000000000001', '3d000000-0000-4000-8000-000000000001',
    'Direto', (select values from public.character_sheets where id = (select id from heroi)))$$,
  '23514', null, 'criação comum do mestre continua validando as regras');

select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000003', true);
select throws_ok(pg_temp.restaurar(), '23514', null, 'o jogador não restaura um herói evoluído');
select throws_ok(pg_temp.restaurar('{"experiencia":999}'), '23514', null, 'o jogador não se concede experiência por arquivo');

select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000001', true);
select lives_ok(pg_temp.restaurar('{}', 'Do dono'), 'o dono também restaura');

select * from finish();
rollback;
