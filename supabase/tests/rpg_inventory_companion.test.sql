-- INV-05: perfil tipado validado no banco, preservado na restauração e no celular.
begin;
select plan(24);

insert into auth.users (id) values ('1f000000-0000-4000-8000-000000000001');
insert into public.campaigns (id, owner_id, name) values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Companheiros');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3f000000-0000-4000-8000-000000000001', '2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Comum', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('4f000000-0000-4000-8000-000000000001', '2f000000-0000-4000-8000-000000000001', '3f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Lia', '{}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '1f000000-0000-4000-8000-000000000001', true);

create function pg_temp.perfil(p_category text, p_companion jsonb) returns void language sql as $$
  insert into public.character_inventory (sheet_id, campaign_id, name, category, companion)
  values ('4f000000-0000-4000-8000-000000000001', '2f000000-0000-4000-8000-000000000001', 'x', p_category, p_companion)
$$;

select lives_ok($$select pg_temp.perfil('animal', '{"species":"Canino","strength":4,"dexterity":2,"stamina":4,"health":6,"damage_taken":6,"speed":"Corrida","attack":"Mordida","traits":["Guarda"]}')$$, 'animal completo');
select lives_ok($$select pg_temp.perfil('vehicle', '{"species":"Carroça","speed":"Lenta"}')$$, 'veículo sem atributos');
select lives_ok($$select pg_temp.perfil('mount', null)$$, 'perfil é opcional');
select throws_ok($$select pg_temp.perfil('weapon', '{"species":"x"}')$$, '23514', null, 'arma não tem perfil');
select throws_ok($$select pg_temp.perfil('animal', '{"cor":"preta"}')$$, '23514', null, 'chave fora da lista');
select throws_ok($$select pg_temp.perfil('animal', '{"strength":"4"}')$$, '23514', null, 'atributo em texto');
select throws_ok($$select pg_temp.perfil('animal', '{"strength":1.5}')$$, '23514', null, 'atributo fracionário');
select throws_ok($$select pg_temp.perfil('animal', '{"health":101}')$$, '23514', null, 'acima do limite');
select throws_ok($$select pg_temp.perfil('animal', '{"health":3,"damage_taken":4}')$$, '23514', null, 'dano acima da vitalidade');
select throws_ok($$select pg_temp.perfil('animal', '{"damage_taken":1}')$$, '23514', null, 'dano sem vitalidade');
select throws_ok($$select pg_temp.perfil('animal', '{"traits":[1]}')$$, '23514', null, 'traço que não é texto');
select throws_ok($$select pg_temp.perfil('animal', '{}')$$, '23514', null, 'perfil vazio');
select throws_ok($$update public.character_inventory set category='equipment' where companion->>'species'='Canino'$$, '23514', null, 'mudar de categoria exige tirar o perfil');

select set_config('rpg.x', '', true);
create temporary table copia as select jsonb_build_object('format', 'rpg-nexus-sheet', 'format_version', 1, 'name', 'Cópia',
  'template', jsonb_build_object('name', 'Comum', 'version', 1, 'fields', (select schema -> 'fields' from public.system_templates where id = '3f000000-0000-4000-8000-000000000001')),
  'values', '{}'::jsonb, 'effects', '[]'::jsonb,
  'inventory', '[{"name":"Lobo","category":"animal","quantity":1,"resource_cost":0,"damage_bonus":0,"protection":0,"notes":"","acquired":true,"equipped":false,"sort_order":0,"companion":{"species":"Canino","health":5,"damage_taken":2}},
                 {"name":"Corda","category":"equipment","quantity":1,"resource_cost":0,"damage_bonus":0,"protection":0,"notes":"","acquired":true,"equipped":false,"sort_order":1}]'::jsonb) as doc;
create temporary table restaurada as select id from public.restore_character_backup('2f000000-0000-4000-8000-000000000001', '3f000000-0000-4000-8000-000000000001', (select doc from copia));
select is((select companion from public.character_inventory where sheet_id=(select id from restaurada) and name='Lobo'),
  '{"species":"Canino","health":5,"damage_taken":2}'::jsonb, 'a restauração preserva o perfil');
select is((select companion from public.character_inventory where sheet_id=(select id from restaurada) and name='Corda'), null::jsonb, 'cópia sem a chave continua válida');
select throws_ok($$select public.restore_character_backup('2f000000-0000-4000-8000-000000000001', '3f000000-0000-4000-8000-000000000001',
  jsonb_set((select doc from copia), '{inventory,0,companion}', '"texto"'))$$, 'P0001', 'invalid inventory item', 'perfil que não é objeto é recusado');

reset role;
select ok('companion' = any(private.mobile_sync_field_allowlist('character_inventory')), 'o celular pode gravar o perfil');
select is(private.mobile_sync_record_dto('character_inventory', '{"id":"a","companion":{"species":"x"}}') #>> '{data,companion,species}', 'x', 'o perfil desce para o aparelho');
select ok(private.valid_companion(null), 'nulo é válido');

-- O aparelho edita o nome e não apaga o perfil; trocar a categoria manda o perfil nulo.
create temporary table alvo as select id from public.character_inventory where name = 'Lobo';
create function pg_temp.aparelho(p_changes jsonb) returns text language sql as $$
  select private.mobile_sync_apply_one('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001',
    jsonb_build_object('entity_type', 'character_inventory', 'action', 'update', 'operation_id', gen_random_uuid(), 'entity_id', (select id from alvo),
      'base_version', (select sync_version from public.character_inventory where id = (select id from alvo)), 'changes', p_changes)) ->> 'status'
$$;
create function pg_temp.mudar(p_key text, p_before jsonb, p_after jsonb) returns jsonb language sql as $$
  select jsonb_build_object('path', jsonb_build_array(p_key), 'before', jsonb_build_object('exists', true, 'value', p_before), 'after', jsonb_build_object('exists', true, 'value', p_after))
$$;
select is(pg_temp.aparelho(jsonb_build_array(pg_temp.mudar('name', '"Lobo"', '"Lobo velho"'))), 'applied', 'o aparelho edita o nome');
select is((select companion ->> 'species' from public.character_inventory where id = (select id from alvo)), 'Canino', 'o perfil continua salvo');
select is(pg_temp.aparelho(jsonb_build_array(pg_temp.mudar('category', '"animal"', '"equipment"'))), 'invalid', 'trocar a categoria sem tirar o perfil é recusado');
select is(pg_temp.aparelho(jsonb_build_array(pg_temp.mudar('category', '"animal"', '"equipment"'),
  pg_temp.mudar('companion', (select companion from public.character_inventory where id = (select id from alvo)), 'null'))), 'applied', 'o aparelho tira o perfil junto com a categoria');
select ok((select companion is null from public.character_inventory where id = (select id from alvo)), 'o perfil virou nulo no banco');

select * from finish();
rollback;
