-- INV-01: a ordem nova entra inteira ou não entra.
begin;
select plan(14);

insert into auth.users (id) values
  ('1d000000-0000-4000-8000-000000000001'), ('1d000000-0000-4000-8000-000000000002'), ('1d000000-0000-4000-8000-000000000003');
insert into public.campaigns (id, owner_id, name) values ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Ordem');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000002', 'player'),
  ('2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000003', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000001', 'Comum', 'approved', '{"fields":[]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('4d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', '3d000000-0000-4000-8000-000000000001', '1d000000-0000-4000-8000-000000000002', 'Lia', '{}');
insert into public.character_inventory (id, sheet_id, campaign_id, name, category) values
  ('5d000000-0000-4000-8000-000000000001', '4d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', 'A', 'equipment'),
  ('5d000000-0000-4000-8000-000000000002', '4d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', 'B', 'equipment'),
  ('5d000000-0000-4000-8000-000000000003', '4d000000-0000-4000-8000-000000000001', '2d000000-0000-4000-8000-000000000001', 'C', 'equipment');

create function pg_temp.ordem(p_ids text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', i.id, 'version', i.version) order by n.position)
    from unnest(string_to_array(p_ids, ',')) with ordinality as n(name, position)
    join public.character_inventory i on i.name = n.name and i.sheet_id = '4d000000-0000-4000-8000-000000000001'
$$;
create function pg_temp.lista() returns text language sql as $$
  select string_agg(name, ',' order by sort_order, name) from public.character_inventory where sheet_id = '4d000000-0000-4000-8000-000000000001'
$$;
create function pg_temp.reordenar(p_items jsonb) returns setof public.character_inventory language sql as $$
  select * from public.reorder_character_inventory('4d000000-0000-4000-8000-000000000001', p_items)
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000002', true);

select lives_ok($$select pg_temp.reordenar(pg_temp.ordem('C,A,B'))$$, 'a dona reordena');
select is(pg_temp.lista(), 'C,A,B', 'a ordem nova foi gravada');
select results_eq($$select sort_order from public.character_inventory where sheet_id='4d000000-0000-4000-8000-000000000001' order by sort_order$$,
  $$values (0),(1),(2)$$, 'posições contíguas');
select throws_ok($$select pg_temp.reordenar(pg_temp.ordem('A,B'))$$, '22023', 'the new order must list every item of the sheet', 'lista incompleta');
select throws_ok($$select pg_temp.reordenar(pg_temp.ordem('A,B,B'))$$, '22023', 'repeated item in the new order', 'item repetido');
select throws_ok($$select pg_temp.reordenar('[{"id":"x","version":1}]')$$, '22023', 'items must be a list of {id, version}', 'formato inválido');
create temporary table antiga as select pg_temp.ordem('A,B,C') as itens;
update public.character_inventory set notes = 'mudou' where id = '5d000000-0000-4000-8000-000000000002';
select throws_ok($$select pg_temp.reordenar((select itens from antiga))$$, '40001', 'item version conflict', 'versão velha recusa tudo');
select is(pg_temp.lista(), 'C,A,B', 'a recusa não move nada');

select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000003', true);
select throws_ok($$select pg_temp.reordenar('[]')$$, '42501', 'sheet access denied', 'outro jogador não reordena');
select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000001', true);
select lives_ok($$select pg_temp.reordenar(pg_temp.ordem('B,C,A'))$$, 'quem mestra reordena');
select is(pg_temp.lista(), 'B,C,A', 'ordem de quem mestra gravada');
reset role;
update public.campaign_members set role = 'guest' where user_id = '1d000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub', '1d000000-0000-4000-8000-000000000002', true);
select throws_ok($$select pg_temp.reordenar(pg_temp.ordem('A,B,C'))$$, '42501', 'sheet access denied', 'quem virou convidado lê, mas não reordena');
select is(pg_temp.lista(), 'B,C,A', 'a ordem do convidado não entra');
select ok(not has_function_privilege('anon', 'public.reorder_character_inventory(uuid,jsonb)', 'execute'), 'anônimo não executa');

select * from finish();
rollback;
