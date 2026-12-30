-- FIC-10: o sync cria e edita ficha em modelo aprovado com qualquer chave de campo, e a
-- criação de MODELO pelo sync continua recusando esquema inválido.
begin;
select plan(19);

insert into auth.users (id) values ('1d000000-0000-4000-8000-000000000001'), ('1d000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name) values ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Celular');
insert into public.campaign_members (campaign_id, user_id, role) values ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000002', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Limites', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text","max_length":20},{"id":"forca","label":"Força","kind":"number","min":0,"max":5},
     {"id":"segredo","label":"Segredo","kind":"text","private":true}]}');

create function pg_temp.op(n integer, entity text, action text, id uuid, base bigint, changes jsonb) returns jsonb language sql as $$
  select public.mobile_sync_push('2d000000-0000-4000-8000-000000000001', '4d000000-0000-4000-8000-000000000001', jsonb_build_array(jsonb_build_object(
    'operation_id', ('6d000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'entity_type', entity, 'entity_id', id,
    'action', action, 'base_version', base, 'depends_on', '[]'::jsonb, 'changes', changes))) -> 'results' -> 0
$$;
create function pg_temp.novo(data jsonb) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('path', jsonb_build_array(key), 'before', '{"exists":false}'::jsonb, 'after', jsonb_build_object('exists', true, 'value', value))) from jsonb_each(data)
$$;
create function pg_temp.ficha(n integer, forca integer) returns text language sql as $$
  select pg_temp.op(n, 'character_sheets', 'create', ('5d000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 0,
    pg_temp.novo(jsonb_build_object('template_id', '3d000000-0000-4000-8000-000000000001', 'name', 'Ficha ' || n, 'values', jsonb_build_object('forca', forca)))) ->> 'status'
$$;
create function pg_temp.modelo(n integer, schema jsonb) returns text language sql as $$
  select pg_temp.op(n, 'system_templates', 'create', ('7d000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 0,
    pg_temp.novo(jsonb_build_object('name', 'Modelo ' || n, 'schema', schema))) ->> 'status'
$$;

select lives_ok(format('select private.mobile_sync_validate_template_schema(%L::jsonb)', template), 'o sync aceita o modelo base ' || id)
  from test_fixtures.system_starters order by id;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000002', true);
select is(pg_temp.ficha(1, 3), 'applied', 'o jogador cria ficha em modelo com limites e campo private');
select is(pg_temp.ficha(2, 6), 'invalid', 'acima do máximo é recusada');
select is(pg_temp.op(3, 'character_sheets', 'update', '5d000000-0000-4000-8000-000000000001', 1,
  '[{"path":["values","forca"],"before":{"exists":true,"value":3},"after":{"exists":true,"value":4}}]') ->> 'status', 'applied', 'e edita a ficha pelo sync');
select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000001', true);
select is(pg_temp.modelo(10, '{"fields":[{"id":"forca","label":"Força","kind":"number","min":0,"max":5}]}'), 'applied', 'modelo com limites é criado');
select is(pg_temp.modelo(11, '{"fields":[{"id":"forca","label":"Força","kind":"number","min":5,"max":1}]}'), 'invalid', 'limites invertidos são recusados');
select is(pg_temp.modelo(12, '{"fields":[{"id":"forca","label":"Força","kind":"script"}]}'), 'invalid', 'tipo desconhecido é recusado');
select is(pg_temp.modelo(13, '{"fields":[{"id":"aa","label":"A","kind":"text"},{"id":"aa","label":"B","kind":"text"}]}'), 'invalid', 'ID repetido é recusado');
select is(pg_temp.modelo(14, '{"fields":[{"id":"cor","label":"Cor","kind":"select","options":[]}]}'), 'invalid', 'select sem opção é recusado');
select is(pg_temp.modelo(15, '{"fields":[{"id":"nome","label":"Nome","kind":"text"}],"creation_rules":[{"type":"script","id":"xx","fields":["nome"]}]}'), 'invalid', 'regra desconhecida é recusada');
reset role;
select is((select count(*) from public.system_templates where campaign_id = '2d000000-0000-4000-8000-000000000001' and status = 'needs_review'), 1::bigint, 'só o modelo válido entrou');

select * from finish();
rollback;
