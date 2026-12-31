begin;
select plan(29);

insert into auth.users (id, aud, role, email)
select ('3f000000-0000-0000-0000-00000000000' || n)::uuid, 'authenticated', 'authenticated', 'quota-' || n || '@example.test'
  from generate_series(1, 5) n;
-- 1 dono (campanhas a1 a a6), 2 mestre, 3 jogador, 4 convidado, 5 estranho (dono da b1)
insert into public.campaigns (id, owner_id, name)
select ('4f000000-0000-0000-0000-0000000000a' || n)::uuid, '3f000000-0000-0000-0000-000000000001', 'Mesa ' || n from generate_series(1, 6) n;
insert into public.campaigns (id, owner_id, name) values ('4f000000-0000-0000-0000-0000000000b1', '3f000000-0000-0000-0000-000000000005', 'Alheia');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('4f000000-0000-0000-0000-0000000000a1', '3f000000-0000-0000-0000-000000000002', 'master'),
  ('4f000000-0000-0000-0000-0000000000a1', '3f000000-0000-0000-0000-000000000003', 'player'),
  ('4f000000-0000-0000-0000-0000000000a1', '3f000000-0000-0000-0000-000000000004', 'guest');

create function pg_temp.reserve(campaign text, n integer, size bigint) returns void language sql as $$
  select public.campaign_image_reserve(('4f000000-0000-0000-0000-0000000000' || campaign)::uuid,
    ('6f000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, size);
$$;
create function pg_temp.usage(campaign text) returns jsonb language sql as $$
  select public.campaign_image_usage(('4f000000-0000-0000-0000-0000000000' || campaign)::uuid);
$$;
create function pg_temp.image(campaign text, n integer, size integer) returns void language sql as $$
  insert into public.campaign_images (id, campaign_id, storage_path, mime, bytes, width, height, sha256, title, origin, author_id)
  select ('6f000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, c.id,
    c.id::text || '/6f000000-0000-0000-0000-' || lpad(n::text, 12, '0') || '.png', 'image/png', size, 1, 1, repeat('a', 64), 'x', 'upload',
    '3f000000-0000-0000-0000-000000000002'
  from public.campaigns c where c.id = ('4f000000-0000-0000-0000-0000000000' || campaign)::uuid;
$$;

select ok(not has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute')
  and has_function_privilege('service_role', f, 'execute'), 'only the API runs ' || f)
from unnest(array['public.campaign_image_reserve(uuid,uuid,bigint)', 'public.campaign_image_release(uuid)',
  'public.campaign_image_leftovers(uuid)', 'public.campaign_image_usage(uuid)']) f;
select ok(not has_table_privilege('authenticated', 'private.campaign_image_files', 'select,insert,update,delete'), 'clients do not touch the slots');

set local role authenticated;
select set_config('request.jwt.claim.sub', ('3f000000-0000-0000-0000-00000000000' || n)::text, true),
  throws_ok($q$select public.campaign_image_reserve('4f000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 1)$q$, '42501', null,
    'role ' || n || ' cannot take a slot directly')
from generate_series(1, 5) n;
reset role;

-- Cota de quantidade: a 200a entra e a 201a não.
select pg_temp.reserve('a1', n, 1) from generate_series(1, 199) n;
select lives_ok($$select pg_temp.reserve('a1', 200, 1)$$, 'the last image slot is granted');
select throws_ok($$select pg_temp.reserve('a1', 201, 1)$$, 'PT413', 'campaign_image_quota', 'the slot after the last is refused');
select throws_ok($$select pg_temp.image('a1', 202, 1)$$, 'PT413', 'campaign_image_quota', 'a record without a slot also respects the quota');
select lives_ok($$select pg_temp.image('a1', 200, 1)$$, 'a record uses the slot it reserved, even when the campaign is full');
select is((pg_temp.usage('a1') ->> 'images')::int, 200, 'using a slot does not count twice');

-- Cota de bytes por campanha e por conta.
select lives_ok($$select pg_temp.reserve('a2', 300, 262144000)$$, 'a campaign takes exactly 250 MB');
select throws_ok($$select pg_temp.reserve('a2', 301, 1)$$, 'PT413', 'campaign_image_quota', 'and not one byte more');
select pg_temp.reserve('a3', 302, 262144000), pg_temp.reserve('a4', 303, 262144000), pg_temp.reserve('a5', 304, 262144000);
select lives_ok($$select pg_temp.reserve('a6', 305, 1073741824 - 4 * 262144000 - 200)$$, 'the account takes exactly 1 GB');
select throws_ok($$select pg_temp.reserve('a6', 306, 1)$$, 'PT413', 'campaign_image_quota', 'another campaign does not get around the account quota');
select lives_ok($$select pg_temp.reserve('b1', 307, 1)$$, 'another account has its own quota');
select is((pg_temp.usage('a6') ->> 'account_bytes')::bigint, 1073741824::bigint, 'usage adds every campaign of the owner');

-- O tamanho real substitui o reservado; maior que o reservado volta a ser conferido.
select public.campaign_image_release('6f000000-0000-0000-0000-000000000305');
select pg_temp.reserve('a6', 310, 5242880);
select pg_temp.image('a6', 310, 100);
select is((pg_temp.usage('a6') ->> 'bytes')::bigint, 100::bigint, 'the record replaces the reserved size');
select pg_temp.reserve('b1', 311, 10);
select pg_temp.image('b1', 311, 500);
select is((pg_temp.usage('b1') ->> 'bytes')::bigint, 501::bigint, 'a bigger file is counted at its real size');

-- Liberação.
select public.campaign_image_release('6f000000-0000-0000-0000-000000000310');
select is((pg_temp.usage('a6') ->> 'images')::int, 1, 'release keeps the slot of a saved image');
delete from public.campaign_images where id = '6f000000-0000-0000-0000-000000000310';
select is((pg_temp.usage('a6') ->> 'images')::int, 0, 'deleting an image frees its slot');

-- Campanha apagada: o arquivo continua no bucket, então continua contando até a limpeza.
select pg_temp.image('a6', 312, 700);
delete from public.campaigns where id = '4f000000-0000-0000-0000-0000000000a6';
select is((pg_temp.usage('a1') ->> 'account_bytes')::bigint, 4 * 262144000 + 200 + 700::bigint, 'a deleted campaign still counts for the account');
select results_eq($$select image_id from public.campaign_image_leftovers('4f000000-0000-0000-0000-0000000000a1')$$,
  $$values ('6f000000-0000-0000-0000-000000000312'::uuid)$$, 'only the file of the deleted campaign is a fresh leftover');
select is((select count(*)::int from public.campaign_image_leftovers('4f000000-0000-0000-0000-0000000000b1')), 0, 'another account does not clean it');
select public.campaign_image_release('6f000000-0000-0000-0000-000000000312');
update private.campaign_image_files set created_at = now() - interval '16 minutes' where image_id = '6f000000-0000-0000-0000-000000000302';
select results_eq($$select image_id from public.campaign_image_leftovers('4f000000-0000-0000-0000-0000000000a1')$$,
  $$values ('6f000000-0000-0000-0000-000000000302'::uuid)$$, 'an abandoned reservation is a leftover after 15 minutes');

select * from finish();
rollback;
