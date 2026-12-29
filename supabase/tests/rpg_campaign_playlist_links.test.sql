begin;
select plan(17);

insert into auth.users (id, aud, role, email) values
  ('1e000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'links-owner@example.test'),
  ('1e000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'links-master@example.test'),
  ('1e000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'links-player@example.test'),
  ('1e000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'links-guest@example.test'),
  ('1e000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'links-outsider@example.test');
insert into public.campaigns (id, owner_id, name) values
  ('2e100000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001', 'Links Campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('2e100000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000002', 'master'),
  ('2e100000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000003', 'player'),
  ('2e100000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000004', 'guest');

select ok((select relrowsecurity from pg_class where oid = 'public.campaign_playlist_links'::regclass), 'playlist links have RLS');
select ok(not has_table_privilege('anon', 'public.campaign_playlist_links', 'select,insert,update,delete'), 'anon has no access');
select ok(not has_any_column_privilege('authenticated', 'public.campaign_playlist_links', 'update'), 'nobody can move a link to another campaign');

set local role authenticated;

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000001', true);
select lives_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id)
  values ('2e100000-0000-0000-0000-000000000001', '37i9dQZF1DXcBWIGoYBM5A')$$, 'owner adds a playlist');
select throws_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id)
  values ('2e100000-0000-0000-0000-000000000001', '37i9dQZF1DXcBWIGoYBM5A')$$, '23505', null, 'repeated playlist is rejected');
select throws_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id)
  values ('2e100000-0000-0000-0000-000000000001', 'short')$$, '23514', null, 'malformed playlist id is rejected');

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000002', true);
select lives_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id)
  values ('2e100000-0000-0000-0000-000000000001', '37i9dQZF1DXcBWIGoYBM5B')$$, 'master adds a playlist');
select throws_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id, created_by)
  values ('2e100000-0000-0000-0000-000000000001', '37i9dQZF1DXcBWIGoYBM5C', '1e000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'author cannot be forged');

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000003', true);
select is((select count(*)::integer from public.campaign_playlist_links), 2, 'player reads the links');
select throws_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id)
  values ('2e100000-0000-0000-0000-000000000001', '37i9dQZF1DXcBWIGoYBM5D')$$, '42501', null, 'player cannot add');
delete from public.campaign_playlist_links;
select is((select count(*)::integer from public.campaign_playlist_links), 2, 'player cannot remove');

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000004', true);
select is((select count(*)::integer from public.campaign_playlist_links), 2, 'guest reads the links');
select throws_ok($$insert into public.campaign_playlist_links (campaign_id, playlist_id)
  values ('2e100000-0000-0000-0000-000000000001', '37i9dQZF1DXcBWIGoYBM5D')$$, '42501', null, 'guest cannot add');

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000005', true);
select is((select count(*)::integer from public.campaign_playlist_links), 0, 'non-member reads nothing');

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000002', true);
delete from public.campaign_playlist_links where playlist_id = '37i9dQZF1DXcBWIGoYBM5A';
select is((select count(*)::integer from public.campaign_playlist_links), 1, 'master removes a link');

reset role;
delete from public.campaign_members where user_id = '1e000000-0000-0000-0000-000000000002';
set local role authenticated;
select is((select count(*)::integer from public.campaign_playlist_links), 0, 'removed member stops reading');

select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000001', true);
delete from public.campaign_playlist_links;
select is((select count(*)::integer from public.campaign_playlist_links), 0, 'owner removes links added by a former master');

reset role;
select * from finish();
rollback;
