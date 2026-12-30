begin;
select plan(26);

insert into auth.users (id, aud, role, email) values
  ('3a000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'alert-dono@example.test'),
  ('3a000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'alert-mestre@example.test'),
  ('3a000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'alert-jogador@example.test'),
  ('3a000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'alert-convidado@example.test'),
  ('3a000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'alert-fora@example.test');
insert into public.campaigns (id, owner_id, name) values ('3b000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001', 'Alert Campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('3b000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000002', 'master'), ('3b000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000003', 'player'), ('3b000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000004', 'guest');

select ok((select relrowsecurity from pg_class where oid = 'public.campaign_alert_preferences'::regclass), 'alert preferences have RLS');
select ok(not has_table_privilege('anon', 'public.campaign_alert_preferences', 'select,insert,update,delete'), 'anon has no access');
select ok(not has_table_privilege('authenticated', 'public.campaign_alert_preferences', 'delete'), 'authenticated cannot delete');

set local role authenticated;
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000001', true);
select lives_ok($$insert into public.campaign_alert_preferences (campaign_id) values ('3b000000-0000-0000-0000-000000000001')$$, 'dono saves own preference');
select is((select count(*)::integer from public.campaign_alert_preferences), 1, 'dono reads only own row');
select is((select (sound, highlight)::text from public.campaign_alert_preferences), '(f,t)', 'dono starts with sound off and highlight on');
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000002', true);
select lives_ok($$insert into public.campaign_alert_preferences (campaign_id) values ('3b000000-0000-0000-0000-000000000001')$$, 'mestre saves own preference');
select is((select count(*)::integer from public.campaign_alert_preferences), 1, 'mestre reads only own row');
select is((select (sound, highlight)::text from public.campaign_alert_preferences), '(f,t)', 'mestre starts with sound off and highlight on');
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000003', true);
select lives_ok($$insert into public.campaign_alert_preferences (campaign_id) values ('3b000000-0000-0000-0000-000000000001')$$, 'jogador saves own preference');
select is((select count(*)::integer from public.campaign_alert_preferences), 1, 'jogador reads only own row');
select is((select (sound, highlight)::text from public.campaign_alert_preferences), '(f,t)', 'jogador starts with sound off and highlight on');
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000004', true);
select lives_ok($$insert into public.campaign_alert_preferences (campaign_id) values ('3b000000-0000-0000-0000-000000000001')$$, 'convidado saves own preference');
select is((select count(*)::integer from public.campaign_alert_preferences), 1, 'convidado reads only own row');
select is((select (sound, highlight)::text from public.campaign_alert_preferences), '(f,t)', 'convidado starts with sound off and highlight on');

-- convidado não grava nem altera a linha de outra pessoa
select throws_ok($$insert into public.campaign_alert_preferences (campaign_id, user_id) values ('3b000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001')$$, '42501', null, 'guest cannot write for the owner');
update public.campaign_alert_preferences set sound = true where user_id = '3a000000-0000-0000-0000-000000000001';
reset role;
select is((select sound from public.campaign_alert_preferences where user_id = '3a000000-0000-0000-0000-000000000001'), false, 'owner row is untouched by the guest');
set local role authenticated;
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000001', true);
update public.campaign_alert_preferences set sound = true, highlight = false where user_id = '3a000000-0000-0000-0000-000000000004';
select is((select count(*)::integer from public.campaign_alert_preferences where user_id = '3a000000-0000-0000-0000-000000000004'), 0, 'dono cannot read the guest row');
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000002', true);
update public.campaign_alert_preferences set sound = true, highlight = false where user_id = '3a000000-0000-0000-0000-000000000004';
select is((select count(*)::integer from public.campaign_alert_preferences where user_id = '3a000000-0000-0000-0000-000000000004'), 0, 'mestre cannot read the guest row');
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000003', true);
update public.campaign_alert_preferences set sound = true, highlight = false where user_id = '3a000000-0000-0000-0000-000000000004';
select is((select count(*)::integer from public.campaign_alert_preferences where user_id = '3a000000-0000-0000-0000-000000000004'), 0, 'jogador cannot read the guest row');

select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000005', true);
select throws_ok($$insert into public.campaign_alert_preferences (campaign_id) values ('3b000000-0000-0000-0000-000000000001')$$, '42501', null, 'non-member cannot save a preference');
select is((select count(*)::integer from public.campaign_alert_preferences), 0, 'non-member reads nothing');

reset role;
select is((select (sound, highlight)::text from public.campaign_alert_preferences where user_id = '3a000000-0000-0000-0000-000000000004'), '(f,t)', 'guest row survived the other roles');
-- quem sai da campanha perde o acesso à própria linha
delete from public.campaign_members where campaign_id = '3b000000-0000-0000-0000-000000000001' and user_id = '3a000000-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub', '3a000000-0000-0000-0000-000000000003', true);
select is((select count(*)::integer from public.campaign_alert_preferences), 0, 'removed player no longer reads the row');
update public.campaign_alert_preferences set sound = true;
reset role;
select is((select sound from public.campaign_alert_preferences where user_id = '3a000000-0000-0000-0000-000000000003'), false, 'removed player cannot change the row');
select throws_ok($$update public.campaign_alert_preferences set user_id = '3a000000-0000-0000-0000-000000000005' where user_id = '3a000000-0000-0000-0000-000000000004'$$, 'P0001', null, 'identity cannot change');

select * from finish();
rollback;
