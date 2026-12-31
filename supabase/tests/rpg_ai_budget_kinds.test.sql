begin;
select plan(26);

insert into auth.users (id, aud, role, email)
select ('3a000000-0000-0000-0000-00000000000' || n)::uuid, 'authenticated', 'authenticated', 'budget-' || n || '@example.test'
  from generate_series(1, 5) n;
insert into public.campaigns (id, owner_id, name)
select ('4a000000-0000-0000-0000-00000000000' || n)::uuid, '3a000000-0000-0000-0000-000000000001', 'Mesa ' || n from generate_series(1, 4) n;

create function pg_temp.reserve(campaign integer, person integer, operation integer, micro bigint, kind text) returns text language sql as $$
  select public.ai_budget_reserve(('4a000000-0000-0000-0000-00000000000' || campaign)::uuid,
    ('3a000000-0000-0000-0000-00000000000' || person)::uuid, ('6a000000-0000-0000-0000-' || lpad(operation::text, 12, '0'))::uuid, micro, kind) ->> 'reason';
$$;
create function pg_temp.op(operation integer) returns uuid language sql as $$
  select ('6a000000-0000-0000-0000-' || lpad(operation::text, 12, '0'))::uuid;
$$;
create function pg_temp.book() returns text language sql as $$
  select concat_ws('/', reserved_micro, spent_micro, image_reserved_micro, image_spent_micro) from public.ai_budget_state;
$$;
update public.ai_budget_state set reserved_micro = 0, spent_micro = 0, image_reserved_micro = 0, image_spent_micro = 0;

select ok(not has_function_privilege('authenticated', 'public.ai_budget_reserve(uuid,uuid,uuid,bigint,text)', 'execute')
  and not has_function_privilege('anon', 'public.ai_budget_reserve(uuid,uuid,uuid,bigint,text)', 'execute'), 'only the API reserves');
select is(pg_temp.reserve(1, 1, 1, 100, 'video'), 'kind', 'an unknown kind of spending is refused');
select throws_ok($$update public.ai_budget_operations set kind = 'video' where false; insert into public.ai_budget_operations
  (operation_id, campaign_id, user_id, reserve_micro, month_start, status, lease_until, kind)
  values (gen_random_uuid(), '4a000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001', 1, current_date, 'reserved', now(), 'video')$$,
  '23514', null, 'the ledger only accepts text or image');

-- Texto esgotado não impede imagem, e o contrário.
update public.ai_budget_state set spent_micro = 14999900;
select is(pg_temp.reserve(1, 1, 2, 101, 'text'), 'budget', 'text stops at US$ 15');
select is(pg_temp.reserve(1, 1, 3, 101, 'image'), 'ok', 'a full text budget does not block images');
select is(pg_temp.book(), '0/14999900/101/0', 'the image reserve stays in the image book');
select public.ai_budget_dispatch(pg_temp.op(3));
select ok(public.ai_budget_settle(pg_temp.op(3), 90, 10, 20), 'an image settles');
select is(pg_temp.book(), '0/14999900/0/90', 'settled in the image book');
update public.ai_budget_state set spent_micro = 0, image_spent_micro = 15000000;
select is(pg_temp.reserve(1, 1, 4, 1, 'image'), 'budget', 'images stop at US$ 15');
select is(pg_temp.reserve(1, 2, 5, 1000, 'text'), 'ok', 'a full image budget does not block text');

-- Chamada antiga, sem o tipo, é texto.
select is(public.ai_budget_reserve('4a000000-0000-0000-0000-000000000002', '3a000000-0000-0000-0000-000000000003', pg_temp.op(6), 500) ->> 'reason',
  'ok', 'the four-argument call still works');
select is((select kind from public.ai_budget_operations where operation_id = pg_temp.op(6)), 'text', 'and counts as text');
select ok(public.ai_budget_cancel(pg_temp.op(6)), 'cancel returns the text reserve');
select is(pg_temp.book(), '1000/0/0/15000000', 'only the text book changed');

-- Texto não passa da reserva; imagem registra o consumo real.
select public.ai_budget_dispatch(pg_temp.op(5));
select ok(not public.ai_budget_settle(pg_temp.op(5), 1001, 1, 1), 'text cannot settle above its reserve');
select ok(public.ai_budget_uncertain(pg_temp.op(5)), 'an unknown outcome is marked');
select is(pg_temp.book(), '1000/0/0/15000000', 'an uncertain reserve stays in its own book');
update public.ai_budget_state set image_spent_micro = 0;
delete from public.ai_budget_rate_events;
select is(pg_temp.reserve(3, 4, 7, 1000, 'image'), 'ok', 'an image reserves again');
select public.ai_budget_dispatch(pg_temp.op(7));
select ok(public.ai_budget_settle(pg_temp.op(7), 1500, 1, 1), 'an image records what the provider reported');
select is(pg_temp.book(), '1000/0/0/1500', 'the whole cost is spent');

-- Pendências recuperadas voltam para o livro certo.
delete from public.ai_budget_rate_events;
select is(pg_temp.reserve(4, 4, 8, 700, 'image'), 'ok', 'a reservation is left behind');
update public.ai_budget_operations set lease_until = now() - interval '1 second' where operation_id = pg_temp.op(8);
select public.ai_recover_stale('4a000000-0000-0000-0000-000000000004');
select is(pg_temp.book(), '1000/0/0/1500', 'recovery frees the image reserve only');

delete from public.ai_budget_rate_events;
select pg_temp.reserve(4, 4, 10, 300, 'image');
select ok(public.ai_budget_cancel(pg_temp.op(10)), 'cancel returns the image reserve');
select is(pg_temp.book(), '1000/0/0/1500', 'and leaves the text book alone');

-- A virada do mês zera os dois livros.
update public.ai_budget_state set month_start = '2000-01-01', spent_micro = 15000000, image_spent_micro = 15000000;
delete from public.ai_budget_rate_events;
select is(pg_temp.reserve(2, 5, 9, 10, 'image'), 'ok', 'a new month opens both budgets');
select is(pg_temp.book(), '0/0/10/0', 'and clears both books');

select * from finish();
rollback;
