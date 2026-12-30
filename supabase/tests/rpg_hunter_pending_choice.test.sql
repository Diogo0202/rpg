begin;
select plan(28);
insert into auth.users (id, aud, role, email) values
  ('aa000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'pend-dono@example.test'),
  ('aa000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'pend-mestre@example.test'),
  ('aa000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'pend-jogador@example.test'),
  ('aa000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'pend-outro@example.test'),
  ('aa000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'pend-fora@example.test');
insert into public.campaigns (id, owner_id, name) values ('ab000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001', 'Pendências');
insert into public.campaign_members (campaign_id, user_id, role) values ('ab000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000002', 'master'), ('ab000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 'player'), ('ab000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000004', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values ('ac000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001', 'Caçador', 'approved',
  '{"system_key":"hunter","fields":[{"id":"nome","kind":"text"},{"id":"em_desespero","kind":"checkbox"}]}'::jsonb);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('ad000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 'Mara', '{}'), ('ad000000-0000-0000-0000-000000000002', 'ab000000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 'Nina', '{}');
insert into public.hunter_cells (id, campaign_id, name, danger, desperation) values ('ae000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'Vigília', 0, 5);
insert into public.hunter_cell_members (cell_id, campaign_id, sheet_id) values ('ae000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001');
-- Rolagem anterior à migration: a coluna fica no padrão.
insert into public.hunter_roll_records (id, campaign_id, sheet_id, cell_id, author_id, base_pool, desperation, difficulty, normal_dice, desperation_dice, outcome)
values ('af000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 2, 2, 2, '{7,8}', '{1,1}', private.hunter_roll_outcome('{7,8}', '{1,1}', 2));
select ok(not has_function_privilege('anon', 'public.hunter_pending_roll(uuid)', 'execute'), 'anon reads no pending roll');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000003', true);
select is((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001')), null::jsonb, 'a roll from before the migration is not pending');
select lives_ok($$select public.record_hunter_roll('ad000000-0000-0000-0000-000000000001', 2, 1, false)$$, 'and it blocks nobody');
reset role;
insert into public.hunter_roll_records (id, campaign_id, sheet_id, cell_id, author_id, base_pool, desperation, difficulty, normal_dice, desperation_dice, outcome, blocks_until_resolved)
values ('af000000-0000-0000-0000-000000000002', 'ab000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 2, 2, 2, '{7,8}', '{1,1}', private.hunter_roll_outcome('{7,8}', '{1,1}', 2), true);
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000003', true);
select is((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') -> 'roll' ->> 'id'), 'af000000-0000-0000-0000-000000000002', 'the author reads the pending roll');
select is(((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') ->> 'is_author') || (public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') ->> 'can_resolve')), 'truetrue', 'and may decide');
select throws_ok($$select public.record_hunter_roll('ad000000-0000-0000-0000-000000000001', 2, 1, false)$$, 'HU001', null, 'a new roll is refused while the choice is open');
select throws_ok($$select public.record_hunter_roll('ad000000-0000-0000-0000-000000000001', 2, 1, true)$$, 'HU001', null, 'with Desperation dice too');
select lives_ok($$select public.record_hunter_roll('ad000000-0000-0000-0000-000000000002', 2, 1, false)$$, 'another sheet of the same player still rolls');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000002', true);
select throws_ok($$select public.record_hunter_roll('ad000000-0000-0000-0000-000000000001', 2, 1, false)$$, 'HU001', null, 'the narrator cannot roll over it either');
select is(((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') ->> 'is_author') || (public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') ->> 'can_resolve')), 'falsefalse', 'the narrator sees it but the author still decides');
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000002', 'overreach')$$, '42501', null, 'the narrator cannot take the choice from an active author');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000001', true);
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000002', 'overreach')$$, '42501', null, 'nor can the owner');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000004', true);
select throws_ok($$select public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001')$$, '42501', null, 'another player reads no pending roll');
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000002', 'overreach')$$, '42501', null, 'another player cannot decide');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000005', true);
select throws_ok($$select public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001')$$, '42501', null, 'outsiders read nothing');
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000002', 'overreach')$$, '42501', null, 'outsiders cannot decide');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000003', true);
select lives_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000002', 'overreach')$$, 'the author decides');
select lives_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000002', 'overreach')$$, 'repeating the same choice is accepted');
reset role;
select is((select danger::integer from public.hunter_cells where id = 'ae000000-0000-0000-0000-000000000001'), 2, 'Perigo rose once, by the two 1s');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000003', true);
select is((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001')), null::jsonb, 'nothing stays pending');
reset role;
insert into public.hunter_roll_records (id, campaign_id, sheet_id, cell_id, author_id, base_pool, desperation, difficulty, normal_dice, desperation_dice, outcome, blocks_until_resolved)
values ('af000000-0000-0000-0000-000000000003', 'ab000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 2, 2, 2, '{7,8}', '{1,1}', private.hunter_roll_outcome('{7,8}', '{1,1}', 2), true);
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000001', true);
update public.campaign_members set role = 'guest' where campaign_id = 'ab000000-0000-0000-0000-000000000001' and user_id = 'aa000000-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000003', true);
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000003', 'overreach')$$, '42501', null, 'an author who lost access to the sheet no longer decides');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000004', true);
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000003', 'overreach')$$, '42501', null, 'losing the author opens nothing to other players');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000002', true);
select is((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') ->> 'can_resolve'), 'true', 'the narrator may decide for an author without access');
select lives_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000003', 'overreach')$$, 'and does');
reset role;
insert into public.hunter_roll_records (id, campaign_id, sheet_id, cell_id, author_id, base_pool, desperation, difficulty, normal_dice, desperation_dice, outcome, blocks_until_resolved)
values ('af000000-0000-0000-0000-000000000004', 'ab000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', 2, 2, 2, '{7,8}', '{1,1}', private.hunter_roll_outcome('{7,8}', '{1,1}', 2), true);
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000001', true);
delete from public.campaign_members where campaign_id = 'ab000000-0000-0000-0000-000000000001' and user_id = 'aa000000-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-0000-0000-000000000001', true);
select is((public.hunter_pending_roll('ad000000-0000-0000-0000-000000000001') ->> 'can_despair'), 'false', 'a departed sheet owner cannot fall into Despair');
select throws_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000004', 'despair')$$, '22023', null, 'the sheet of who left is not rewritten');
select lives_ok($$select public.resolve_hunter_desperation('af000000-0000-0000-0000-000000000004', 'overreach')$$, 'the owner decides for an author who left');
reset role;
select is((select resolved_by from public.hunter_roll_records where id = 'af000000-0000-0000-0000-000000000004'), 'aa000000-0000-0000-0000-000000000001'::uuid, 'the record keeps who decided');
select * from finish();
rollback;
