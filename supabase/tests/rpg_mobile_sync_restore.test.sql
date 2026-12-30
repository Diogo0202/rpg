-- FIC-17: a marca "restore" do sync dispensa só as regras de criação, só para quem
-- administra a campanha e só na operação que a leva.
begin;
select plan(12);

insert into auth.users (id) values ('1f000000-0000-4000-8000-000000000001'), ('1f000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name) values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Restaurar');
insert into public.campaign_members (campaign_id, user_id, role) values ('2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000002', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3f000000-0000-4000-8000-000000000001', '2f000000-0000-4000-8000-000000000001', '1f000000-0000-4000-8000-000000000001', 'Orçamento', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text"},{"id":"forca","label":"Força","kind":"number","min":0,"max":9},
     {"id":"cla","label":"Clã","kind":"select","options":["a","b"]}],
     "creation_rules":[{"type":"points_budget","id":"orcamento","label":"Orçamento","fields":["forca"],"costs":{"0":0,"1":1,"2":2,"3":3},"budget":3}]}');

create function pg_temp.op(n integer, valores jsonb, marca jsonb) returns jsonb language sql as $$
  select jsonb_build_object('operation_id', ('6f000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'entity_type', 'character_sheets',
    'entity_id', ('5f000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'action', 'create', 'base_version', 0, 'depends_on', '[]'::jsonb,
    'changes', (select jsonb_agg(jsonb_build_object('path', jsonb_build_array(key), 'before', '{"exists":false}'::jsonb, 'after', jsonb_build_object('exists', true, 'value', value)))
      from jsonb_each(jsonb_build_object('template_id', '3f000000-0000-4000-8000-000000000001', 'name', 'Ficha ' || n, 'values', valores)
        || case when marca is null then '{}'::jsonb else jsonb_build_object('restore', marca) end)))
$$;
create function pg_temp.lote(variadic ops jsonb[]) returns text language sql as $$
  select string_agg(result ->> 'status', ',' order by position)
  from jsonb_array_elements(public.mobile_sync_push('2f000000-0000-4000-8000-000000000001', '4f000000-0000-4000-8000-000000000001', to_jsonb(ops)) -> 'results')
    with ordinality as list(result, position)
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1f000000-0000-4000-8000-000000000001', true);
select is(pg_temp.lote(pg_temp.op(1, '{"forca":7}', null)), 'invalid', 'sem a marca, a ficha evoluída é recusada até do mestre');
select is(pg_temp.lote(pg_temp.op(2, '{"forca":7}', 'true'), pg_temp.op(3, '{"forca":7}', null)), 'applied,invalid', 'a marca vale para a própria operação');
select is(pg_temp.lote(pg_temp.op(4, '{"forca":10}', 'true'), pg_temp.op(5, '{"forca":7}', null)), 'invalid,invalid', 'o limite continua, e o erro não deixa a marca ligada');
select is(current_setting('rpg.restoring_backup', true), '', 'o ajuste termina desligado');
select is(pg_temp.lote(pg_temp.op(6, '{"forca":"muito"}', 'true')), 'invalid', 'o tipo continua conferido');
select is(pg_temp.lote(pg_temp.op(7, '{"cla":"z"}', 'true')), 'invalid', 'a opção continua conferida');
select is(pg_temp.lote(pg_temp.op(8, '{"forca":1}', '"sim"')), 'invalid', 'marca com outro valor não é campo da ficha');
select is(pg_temp.lote(pg_temp.op(2, '{"forca":7}', 'true')), 'duplicate', 'reenvio da operação marcada é idempotente');
select is((select count(*) from public.character_sheets where campaign_id = '2f000000-0000-4000-8000-000000000001'), 1::bigint, 'só a restauração válida gravou');

select set_config('request.jwt.claim.sub', '1f000000-0000-4000-8000-000000000002', true);
select is(pg_temp.lote(pg_temp.op(9, '{"forca":7}', 'true')), 'invalid', 'o jogador com a marca é recusado');
select is(pg_temp.lote(pg_temp.op(10, '{"forca":3}', 'true')), 'applied', 'o jogador importa ficha dentro das regras');
select is(pg_temp.lote(pg_temp.op(11, '{"forca":3}', null)), 'applied', 'cliente sem a marca funciona como antes');

select * from finish();
rollback;
