-- O sync devolve o texto do gatilho que recusou a operação; o que cita objeto interno
-- continua genérico.
begin;
select plan(4);

insert into auth.users (id) values ('1a100000-0000-4000-8000-000000000001');
insert into public.campaigns (id, owner_id, name) values ('2a100000-0000-4000-8000-000000000001', '1a100000-0000-4000-8000-000000000001', 'Recusas');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3a100000-0000-4000-8000-000000000001', '2a100000-0000-4000-8000-000000000001', '1a100000-0000-4000-8000-000000000001', 'Regras', 'approved',
   '{"fields":[{"id":"forca","label":"Força","kind":"number","min":0,"max":9}],
     "creation_rules":[{"type":"points_budget","id":"orcamento","label":"Orçamento","fields":["forca"],"costs":{"0":0,"3":3},"budget":3}]}');

create function pg_temp.recusa(n integer, entity text, dados jsonb) returns text language sql as $$
  select public.mobile_sync_push('2a100000-0000-4000-8000-000000000001', '4a100000-0000-4000-8000-000000000001', jsonb_build_array(jsonb_build_object(
    'operation_id', ('6a100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'entity_type', entity,
    'entity_id', ('5a100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'action', 'create', 'base_version', 0, 'depends_on', '[]'::jsonb,
    'changes', (select jsonb_agg(jsonb_build_object('path', jsonb_build_array(key), 'before', '{"exists":false}'::jsonb, 'after', jsonb_build_object('exists', true, 'value', value))) from jsonb_each(dados))))) -> 'results' -> 0 ->> 'message'
$$;
create function pg_temp.ficha(n integer, forca integer) returns text language sql as $$
  select pg_temp.recusa(n, 'character_sheets', jsonb_build_object('template_id', '3a100000-0000-4000-8000-000000000001', 'name', 'Ficha', 'values', jsonb_build_object('forca', forca)))
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1a100000-0000-4000-8000-000000000001', true);
select is(pg_temp.ficha(1, 8), 'creation rules violated: orcamento', 'diz qual regra de criação falhou');
select is(pg_temp.ficha(2, 10), 'field forca is outside its limits', 'diz qual campo passou do limite');
select is(pg_temp.recusa(3, 'system_templates', '{"name":"Ruim","schema":{"fields":[{"id":"forca","label":"Força","kind":"script"}]}}'), 'invalid template field', 'diz o que o modelo tem de errado');
select is(pg_temp.recusa(4, 'campaign_factions', '{"name":""}'), 'domain validation failed', 'restrição de tabela continua genérica');

select * from finish();
rollback;
