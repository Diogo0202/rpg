-- Em conexão nova current_setting('rpg.restoring_backup', true) é NULL, e a regra de
-- criação era pulada para dono e mestre. Depois do primeiro uso a variável vale '' e o
-- defeito some. Por isso este arquivo ordena antes de todos os outros.
begin;
select plan(7);
select is(current_setting('rpg.restoring_backup', true), null, 'a conexão ainda não usou a variável');

insert into auth.users (id) values ('18000000-0000-4000-8000-000000000001'), ('18000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name) values ('28000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000001', 'Conexão nova');
insert into public.campaign_members (campaign_id, user_id, role) values ('28000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', 'master');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('38000000-0000-4000-8000-000000000001', '28000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000001', 'Modelo', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text"},{"id":"forca","label":"Força","kind":"number","min":0,"max":5}],
     "creation_rules":[{"type":"points_budget","id":"forca","label":"Força","fields":["forca"],"costs":{"0":0,"1":1,"2":2},"budget":2}]}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '18000000-0000-4000-8000-000000000001', true);
select throws_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values) values
  ('28000000-0000-4000-8000-000000000001', '38000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000001', 'x', '{"nome":"x","forca":5}')$$,
  '23514', null, 'dono não cria ficha que viola a regra');
select set_config('request.jwt.claim.sub', '18000000-0000-4000-8000-000000000002', true);
select throws_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values) values
  ('28000000-0000-4000-8000-000000000001', '38000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', 'y', '{"nome":"y","forca":5}')$$,
  '23514', null, 'mestre não cria ficha que viola a regra');
select lives_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values) values
  ('28000000-0000-4000-8000-000000000001', '38000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', 'z', '{"nome":"z","forca":2}')$$,
  'ficha válida do mestre entra');
select lives_ok($$select public.restore_character_backup('28000000-0000-4000-8000-000000000001', '38000000-0000-4000-8000-000000000001',
  jsonb_build_object('format','rpg-nexus-sheet','format_version','1','name','Veterana','values','{"nome":"v","forca":5}'::jsonb,'effects','[]'::jsonb,
    'template', jsonb_build_object('fields', (select schema -> 'fields' from public.system_templates where id = '38000000-0000-4000-8000-000000000001'))))$$,
  'o mestre continua restaurando ficha evoluída');
select throws_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values) values
  ('28000000-0000-4000-8000-000000000001', '38000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', 'w', '{"nome":"w","forca":5}')$$,
  '23514', null, 'depois da restauração a regra volta a valer');
select is((select string_agg(name, ',' order by name) from public.character_sheets where campaign_id = '28000000-0000-4000-8000-000000000001'),
  'Veterana,z', 'só entraram a válida e a restaurada');

select * from finish();
rollback;
