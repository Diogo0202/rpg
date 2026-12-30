-- INV-02: pagamento e aquisição juntos; listas mandam itens como pendentes.
begin;
select plan(29);

insert into auth.users (id) values
  ('1e000000-0000-4000-8000-000000000001'), ('1e000000-0000-4000-8000-000000000002'), ('1e000000-0000-4000-8000-000000000003');
insert into public.campaigns (id, owner_id, name) values ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'Compras');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000002', 'player'),
  ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000003', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
select ('3e000000-0000-4000-8000-00000000000' || n)::uuid, '2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', key, 'approved',
  jsonb_build_object('system_key', key, 'fields', jsonb_build_array(jsonb_build_object('id', field, 'label', field, 'kind', 'number', 'required', false, 'options', '[]'::jsonb, 'expression', null)))
  from (values (1, 'mork-borg', 'prata'), (2, 'shadowlords', 'moedas'), (3, 'one-ring', 'tesouro'), (4, 'vampire-v5', 'recursos')) as s(n, key, field);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
select ('4e000000-0000-4000-8000-00000000000' || n)::uuid, '2e000000-0000-4000-8000-000000000001', ('3e000000-0000-4000-8000-00000000000' || n)::uuid,
  '1e000000-0000-4000-8000-000000000002', field, jsonb_build_object(field, 2000)
  from (values (1, 'prata'), (2, 'moedas'), (3, 'tesouro'), (4, 'recursos')) as s(n, field);
insert into public.character_inventory (id, sheet_id, campaign_id, name, category)
select ('5e000000-0000-4000-8000-00000000000' || n)::uuid, ('4e000000-0000-4000-8000-00000000000' || sheet)::uuid,
  '2e000000-0000-4000-8000-000000000001', name, 'equipment'
  from (values (1, 1, 'Cavalo'), (2, 2, 'Lamparina'), (3, 3, 'Manto'), (4, 4, 'Carro'), (5, 1, 'Barco')) as i(n, sheet, name);

create function pg_temp.comprar(p_item int, p_amount int, p_op int, p_version int default 1) returns jsonb language sql as $$
  select public.acquire_character_item(('5e000000-0000-4000-8000-00000000000' || p_item)::uuid, p_version, p_amount,
    ('6e000000-0000-4000-8000-00000000000' || p_op)::uuid)
$$;
create function pg_temp.saldo(p_sheet int, p_field text) returns int language sql as $$
  select (values ->> p_field)::int from public.character_sheets where id = ('4e000000-0000-4000-8000-00000000000' || p_sheet)::uuid
$$;
create function pg_temp.adquirido(p_item int) returns boolean language sql as $$
  select acquired from public.character_inventory where id = ('5e000000-0000-4000-8000-00000000000' || p_item)::uuid
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000002', true);

select throws_ok($$select pg_temp.comprar(1, 2001, 1)$$, '23514', 'insufficient funds', 'saldo insuficiente é recusado');
select is(pg_temp.saldo(1, 'prata') || ':' || pg_temp.adquirido(1), '2000:false', 'a recusa não muda saldo nem item');
select throws_ok($$select pg_temp.comprar(1, -5, 1)$$, '22023', 'amount must be between 0 and 999999', 'valor negativo');
select throws_ok($$select public.acquire_character_item('5e000000-0000-4000-8000-000000000001', 1, 5, null)$$, '22023', 'a payment needs an operation ID', 'pagar exige operação');
select throws_ok($$select pg_temp.comprar(1, 5, 1, 7)$$, '40001', 'item version conflict', 'versão velha');
select is(pg_temp.saldo(1, 'prata') || ':' || pg_temp.adquirido(1), '2000:false', 'nada mudou depois das recusas');

select is(pg_temp.comprar(1, 1500, 2) ->> 'replayed', 'false', 'compra acima de 1000 é aceita');
select is(pg_temp.saldo(1, 'prata') || ':' || pg_temp.adquirido(1), '500:true', 'saldo e item mudam juntos');
select results_eq($$select kind, field_id, delta, value_before, value_after from public.character_sheet_events where sheet_id='4e000000-0000-4000-8000-000000000001'$$,
  $$values ('purchase'::text, 'prata'::text, -1500, 2000::numeric, 500::numeric)$$, 'evento registrado');
select is(pg_temp.comprar(1, 1500, 2) ->> 'replayed', 'true', 'repetição da mesma operação não cobra de novo');
select is(pg_temp.saldo(1, 'prata'), 500, 'saldo intacto após a repetição');
select throws_ok($$select pg_temp.comprar(5, 100, 2)$$, '23505', 'operation ID was already used for another adjustment', 'operação de outro item');
select throws_ok($$select pg_temp.comprar(1, 10, 3, 2)$$, '22023', 'item was already acquired', 'item adquirido não é cobrado de novo');

select lives_ok($$select pg_temp.comprar(2, 30, 4)$$, 'Shadowlords paga em moedas');
select is(pg_temp.saldo(2, 'moedas'), 1970, 'moedas descontadas');
select lives_ok($$select pg_temp.comprar(3, 40, 5)$$, 'O Um Anel paga em tesouro');
select is(pg_temp.saldo(3, 'tesouro'), 1960, 'tesouro descontado');

select throws_ok($$select pg_temp.comprar(4, 1, 6)$$, '22023', 'this system has no money to spend', 'Recursos não é saldo');
select lives_ok($$select pg_temp.comprar(4, 0, 6)$$, 'sistema de Recursos adquire sem desconto');
select is(pg_temp.saldo(4, 'recursos') || ':' || pg_temp.adquirido(4), '2000:true', 'Recursos intacto');

select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000003', true);
select throws_ok($$select pg_temp.comprar(5, 1, 7)$$, '42501', 'item access denied', 'outro jogador não compra');
select ok(not has_function_privilege('anon', 'public.acquire_character_item(uuid,integer,integer,uuid)', 'execute'), 'anônimo não compra');

-- Lista de compras para o inventário.
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000002', true);
insert into public.character_shopping_lists (id, sheet_id, campaign_id, name, shared_with_master) values
  ('7e000000-0000-4000-8000-000000000001', '4e000000-0000-4000-8000-000000000004', '2e000000-0000-4000-8000-000000000001', 'Feira', true);
insert into public.character_shopping_list_items (list_id, campaign_id, name, category, resource_cost, quantity, sort_order) values
  ('7e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Faca', 'weapon', 1, 2, 0),
  ('7e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Cão', 'animal', 2, 1, 1);
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000001', true);
select throws_ok($$select public.send_shopping_list_to_inventory('7e000000-0000-4000-8000-000000000001')$$, '42501', 'shopping list access denied', 'quem mestra lê a lista, sem escrever');
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000002', true);
select is(public.send_shopping_list_to_inventory('7e000000-0000-4000-8000-000000000001'), 2, 'envia os dois itens');
select is(public.send_shopping_list_to_inventory('7e000000-0000-4000-8000-000000000001'), 0, 'o segundo clique não duplica');
select results_eq($$select name, quantity, acquired from public.character_inventory where sheet_id='4e000000-0000-4000-8000-000000000004' and name in ('Faca','Cão') order by sort_order$$,
  $$values ('Faca'::text, 2, false), ('Cão'::text, 1, false)$$, 'entram pendentes, na ordem da lista');
select is((select count(*)::int from public.character_inventory where sheet_id='4e000000-0000-4000-8000-000000000004'), 3, 'sem itens a mais');

-- Posição no teto: as existentes são renumeradas, e a lista entra depois sem empatar.
update public.character_inventory set sort_order = 9999 where sheet_id='4e000000-0000-4000-8000-000000000004' and name='Carro';
update public.character_inventory set sort_order = 9998 where sheet_id='4e000000-0000-4000-8000-000000000004' and name in ('Faca','Cão');
insert into public.character_shopping_list_items (list_id, campaign_id, name, category, sort_order) values
  ('7e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Zarabatana', 'weapon', 2),
  ('7e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Anzol', 'equipment', 3);
select is(public.send_shopping_list_to_inventory('7e000000-0000-4000-8000-000000000001'), 2, 'envia mesmo sem posição livre');
select results_eq($$select name from public.character_inventory where sheet_id='4e000000-0000-4000-8000-000000000004' order by sort_order, name$$,
  $$values ('Cão'::text), ('Faca'), ('Carro'), ('Zarabatana'), ('Anzol')$$, 'a ordem anterior se mantém e a da lista vem depois');

select * from finish();
rollback;
