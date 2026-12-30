-- SIS-03: o banco confere o avanço de Mutantes & Malfeitores como a API. Os casos vêm de
-- shared/rules/mm-advance-cases.json, lidos também pelo Python e pelo TypeScript.
begin;
select no_plan();

insert into auth.users (id) select ('1d000000-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 5) n;
insert into public.campaigns (id, owner_id, name) values ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Avanço');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000002', 'master'),
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000003', 'player'),
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000004', 'guest');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
  select ('3d000000-0000-4000-8000-00000000000' || n)::uuid, '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001',
         template ->> 'name' || ' ' || n, 'approved', template
    from test_fixtures.system_starters, generate_series(1, 2) n where id = 'mutantes-malfeitores';
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3d000000-0000-4000-8000-000000000009', '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Outro', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text"},{"id":"nivel_poder","label":"Nível","kind":"number"},{"id":"np_inicial","label":"Inicial","kind":"number"}]}');

-- Os casos compartilhados, direto na função.
select case when item -> 'refusal' = 'null'::jsonb
         then lives_ok(call, item ->> 'name')
         else throws_matching(call, '(?i)' || (item ->> 'refusal'), item ->> 'name') end
  from (
    select item, format('select private.check_mm_advance(%L::jsonb, %L::jsonb, %L::jsonb)',
             (select template from test_fixtures.system_starters where id = 'mutantes-malfeitores'),
             (document -> 'base') || (item -> 'before'),
             ((document -> 'base') || (item -> 'before') || (item -> 'after'))
               - array(select jsonb_array_elements_text(coalesce(item -> 'omit', '[]')))) as call
      from test_fixtures.mm_advance_cases, jsonb_array_elements(document -> 'cases') as cases(item)
  ) as shared;

-- A ficha do jogador e uma de outro sistema.
create temporary table hero as
  select (document -> 'base') || '{"nome":"Teste","sistema":"Mutantes & Malfeitores 3e","complicacoes":["Motivação","Segredo"],"motivacao":"Justiça","fortitude":5,"vontade":5,"poderes":["Voo (34)"]}' as values
    from test_fixtures.mm_advance_cases;
grant select on hero to authenticated;
insert into public.character_sheets (id, campaign_id, owner_id, template_id, name, values)
  select '5d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000003',
         '3d000000-0000-4000-8000-000000000001', 'Teste', values from hero;
insert into public.character_sheets (id, campaign_id, owner_id, template_id, name, values) values
  ('5d000000-0000-4000-8000-000000000009', '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000003',
   '3d000000-0000-4000-8000-000000000009', 'Outra', '{"nome":"Outra","np_inicial":1,"nivel_poder":1}');

create function pg_temp.login(n integer) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-00000000000' || n, true)
$$;
create function pg_temp.gravar(mudanca jsonb) returns integer language plpgsql as $$
declare affected integer;
begin
  update public.character_sheets set values = values || mudanca where id = '5d000000-0000-4000-8000-000000000001';
  get diagnostics affected = row_count;
  return affected;
end;
$$;
create function pg_temp.campo(nome text) returns text language sql as $$
  select values ->> nome from public.character_sheets where id = '5d000000-0000-4000-8000-000000000001'
$$;
create function pg_temp.sync(n integer, campo text, antes jsonb, depois jsonb) returns jsonb language sql as $$
  select public.mobile_sync_push('2d000000-0000-4000-8000-000000000001', '4d000000-0000-4000-8000-000000000001',
    jsonb_build_array(jsonb_build_object('operation_id', ('6d000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
      'entity_type', 'character_sheets', 'entity_id', '5d000000-0000-4000-8000-000000000001', 'action', 'update', 'depends_on', '[]'::jsonb,
      'base_version', (select sync_version from public.character_sheets where id = '5d000000-0000-4000-8000-000000000001'),
      'changes', jsonb_build_array(jsonb_build_object('path', case when campo = 'template_id' then jsonb_build_array(campo) else jsonb_build_array('values', campo) end,
        'before', jsonb_build_object('exists', true, 'value', antes), 'after', jsonb_build_object('exists', true, 'value', depois)))))) -> 'results' -> 0
$$;

set local role authenticated;

-- PostgREST: dono, mestre e jogador passam pela mesma conferência da API.
select pg_temp.login(3);
select throws_ok($$ select pg_temp.gravar('{"forca":6}') $$, '23514', 'faltam 2 pontos de poder para essa compra', 'jogador dono da ficha é recusado');
select pg_temp.login(2);
select throws_ok($$ select pg_temp.gravar('{"forca":6}') $$, '23514', 'faltam 2 pontos de poder para essa compra', 'mestre também é recusado');
select pg_temp.login(1);
select throws_ok($$ select pg_temp.gravar('{"np_inicial":11}') $$, '23514', 'o nível de poder inicial não muda depois da criação', 'dono da campanha também é recusado');
select pg_temp.login(4);
select is(pg_temp.gravar('{"forca":4}'), 0, 'convidado não grava');
select pg_temp.login(5);
select is(pg_temp.gravar('{"forca":4}'), 0, 'conta de fora não grava');
select pg_temp.login(3);
select is(pg_temp.campo('forca'), '5', 'a ficha segue como estava');
select throws_ok($$ select pg_temp.gravar('{"experiencia":15}') $$, '42501', 'only the campaign master can raise experiencia', 'jogador não concede pontos a si mesmo');

-- Funções de ajuste.
select throws_ok($$ select public.adjust_sheet_number_idempotent('5d000000-0000-4000-8000-000000000001', gen_random_uuid(), 'nivel_poder', 1, null) $$,
  '23514', 'esse nível de poder pede 15 pontos de poder ganhos', 'ajuste atômico também é conferido');
select lives_ok($$ select public.adjust_sheet_number_idempotent('5d000000-0000-4000-8000-000000000001', gen_random_uuid(), 'forca', -1, null) $$, 'ajuste que só devolve pontos passa');

-- Sync do celular.
select is(pg_temp.sync(1, 'per_percepcao', '10', '30') ->> 'status', 'invalid', 'sync recusa a compra sem saldo');
select is(pg_temp.sync(2, 'per_percepcao', '10', '30') ->> 'message', 'faltam 8 pontos de poder para essa compra', 'o aparelho recebe a mensagem da regra');
select is(pg_temp.sync(3, 'per_percepcao', '10', '12') ->> 'status', 'applied', 'sync grava o que cabe no saldo');
-- Trocar o modelo é só do mestre (auditoria NV-2); em M&M nem o mestre troca.
select pg_temp.login(2);
select is(pg_temp.sync(4, 'template_id', '"3d000000-0000-4000-8000-000000000001"', '"3d000000-0000-4000-8000-000000000002"') ->> 'message',
  'o modelo de uma ficha de Mutantes & Malfeitores não muda depois da criação', 'sync não troca o modelo');
select throws_ok($$ update public.character_sheets set template_id = '3d000000-0000-4000-8000-000000000009', values = '{"nome":"Teste"}'
  where id = '5d000000-0000-4000-8000-000000000001' $$, '23514', 'o modelo de uma ficha de Mutantes & Malfeitores não muda depois da criação',
  'nem o PostgREST leva a ficha para fora da conferência');
select throws_ok($$ update public.character_sheets set template_id = '3d000000-0000-4000-8000-000000000001', values = (select values from hero)
  where id = '5d000000-0000-4000-8000-000000000009' $$,
  '23514', 'o modelo de uma ficha de Mutantes & Malfeitores não muda depois da criação', 'nem traz uma ficha de fora para dentro');

-- O mestre abre espaço somando pontos ganhos; o jogador compra.
select is(pg_temp.gravar('{"experiencia":15}'), 1, 'mestre concede pontos');
select pg_temp.login(3);
select is(pg_temp.gravar('{"nivel_poder":11,"per_percepcao":16}'), 1, 'jogador sobe o nível e compra');

-- Outra ficha segue sem essa conferência.
select lives_ok($$ update public.character_sheets set values = values || '{"nivel_poder":99,"np_inicial":50}' where id = '5d000000-0000-4000-8000-000000000009' $$,
  'ficha de outro sistema não é afetada');

-- Restaurar versão e backup continua funcionando. O mestre zera os pontos ganhos e volta ao
-- estado anterior: restaurar não é um avanço.
select pg_temp.login(2);
create temporary table marco on commit drop as select version from public.character_sheets where id = '5d000000-0000-4000-8000-000000000001';
select is(pg_temp.gravar('{"nivel_poder":10,"per_percepcao":10,"experiencia":0}'), 1, 'mestre desfaz o avanço');
select lives_ok($$ select public.restore_character_sheet_version('5d000000-0000-4000-8000-000000000001', (select version from marco),
  (select version from public.character_sheets where id = '5d000000-0000-4000-8000-000000000001')) $$, 'restaurar versão continua funcionando');
select is(pg_temp.campo('nivel_poder'), '11', 'a versão restaurada vale');
select is(current_setting('rpg.sheet_restored_from', true), '', 'a marca da restauração não fica ligada');
select throws_ok($$ select pg_temp.gravar('{"nivel_poder":12}') $$, '23514', 'esse nível de poder pede 30 pontos de poder ganhos', 'depois de restaurar, a conferência continua');
select lives_ok($$ select public.restore_character_backup('2d000000-0000-4000-8000-000000000001', '3d000000-0000-4000-8000-000000000001',
  jsonb_build_object('format', 'rpg-nexus-sheet', 'format_version', 1, 'name', 'Copiada', 'effects', '[]'::jsonb, 'inventory', '[]'::jsonb,
    'values', (select values from hero) || '{"nivel_poder":12,"experiencia":30}',
    'template', (select schema from public.system_templates where id = '3d000000-0000-4000-8000-000000000001'))) $$,
  'restaurar backup evoluído continua funcionando');

-- Pontos ganhos são do mestre: o jogador não os põe na criação nem os aumenta por ajuste.
select pg_temp.login(3);
create function pg_temp.criar(pontos jsonb) returns void language sql as $$
  insert into public.character_sheets (campaign_id, owner_id, template_id, name, values)
  select '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000003', '3d000000-0000-4000-8000-000000000001',
         'Teste', values || pontos from hero
$$;
select lives_ok($$ select pg_temp.criar('{"experiencia":0}') $$, 'o jogador cria a ficha sem pontos ganhos');
select throws_ok($$ select pg_temp.criar('{"experiencia":1}') $$, '42501', 'only the campaign master can raise experiencia',
  'o jogador não cria ficha com pontos ganhos');
select is((public.mobile_sync_push('2d000000-0000-4000-8000-000000000001', '4d000000-0000-4000-8000-000000000001',
    jsonb_build_array(jsonb_build_object('operation_id', '6d000000-0000-4000-8000-000000000050', 'entity_type', 'character_sheets',
      'entity_id', '5d000000-0000-4000-8000-000000000050', 'action', 'create', 'depends_on', '[]'::jsonb, 'base_version', null,
      'changes', (select jsonb_agg(jsonb_build_object('path', jsonb_build_array(key), 'before', '{"exists":false}'::jsonb,
          'after', jsonb_build_object('exists', true, 'value', value)))
        from jsonb_each(jsonb_build_object('name', 'Teste', 'template_id', '3d000000-0000-4000-8000-000000000001',
          'values', (select values || '{"experiencia":1}' from hero))))))) -> 'results' -> 0) ->> 'message',
  'only the campaign master can raise experiencia', 'o sync também não cria com pontos ganhos');
select throws_ok($$ select public.adjust_sheet_number('5d000000-0000-4000-8000-000000000001', 'experiencia', 1) $$, '22023',
  'field experiencia is managed by increment_xp or spend_meta_currency', 'o ajuste simples recusa o campo');
select throws_ok($$ select public.adjust_sheet_number_idempotent('5d000000-0000-4000-8000-000000000001',
  '6d000000-0000-4000-8000-000000000051', 'experiencia', 1) $$, '22023', 'field has a dedicated adjustment endpoint',
  'o ajuste atômico recusa o campo');
select throws_ok($$ select public.increment_xp('5d000000-0000-4000-8000-000000000001', 1) $$, '42501',
  'only the campaign master can grant experience', 'o jogador não se concede pontos');
select throws_ok($$ select public.spend_meta_currency('5d000000-0000-4000-8000-000000000001', 'pontos_heroicos', -1) $$, '42501',
  'only the campaign master can grant Pontos heroicos', 'nem pontos heroicos');
select throws_ok($$ select public.restore_character_backup('2d000000-0000-4000-8000-000000000001', '3d000000-0000-4000-8000-000000000001',
  jsonb_build_object('format', 'rpg-nexus-sheet', 'format_version', 1, 'name', 'Copiada', 'effects', '[]'::jsonb, 'inventory', '[]'::jsonb,
    'values', (select values from hero) || '{"experiencia":15}',
    'template', (select schema from public.system_templates where id = '3d000000-0000-4000-8000-000000000001'))) $$,
  '42501', 'only the campaign master can raise experiencia', 'um backup montado à mão não traz pontos');
select is(pg_temp.campo('experiencia'), '15', 'nada mudou: valem os pontos que o mestre deu');

select * from finish();
rollback;
