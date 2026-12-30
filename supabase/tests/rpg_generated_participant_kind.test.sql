begin;
select plan(16);

insert into auth.users (id, aud, role, email) values
  ('17000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'kind-master@example.test'),
  ('17000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'kind-player@example.test');
insert into public.campaigns (id, owner_id, name) values
  ('27000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001', 'Kind Campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('27000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000002', 'player');
insert into public.combat_sessions (id, campaign_id, title, state, active, created_by) values
  ('57000000-0000-0000-0000-000000000001', '27000000-0000-0000-0000-000000000001', 'Cena',
   '{"round":1,"turn":1,"paused":false,"participants":[{"id":"a","name":"Ana","initiative":9},{"id":"b","name":"Bruno","initiative":4}]}'::jsonb,
   true, '17000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub', '17000000-0000-0000-0000-000000000001', true);

create temp table enemy on commit drop as
select public.rpg_apply_generated_content('27000000-0000-0000-0000-000000000001', '67000000-0000-0000-0000-000000000001',
  'generator', '{"kind":"enemy","seed":8}'::jsonb, 'Vigia', 'npc', '{"description":"Guarda o cais."}'::jsonb, true,
  '57000000-0000-0000-0000-000000000001', 12, 7, '{"system":"v5","tier":"perigoso"}'::jsonb) as result;
create temp table npc on commit drop as
select public.rpg_apply_generated_content('27000000-0000-0000-0000-000000000001', gen_random_uuid(),
  'generator', '{"kind":"npc","seed":9}'::jsonb, 'Lia', 'npc', '{}'::jsonb, false,
  '57000000-0000-0000-0000-000000000001', 2, 5, null) as result;
select public.rpg_apply_generated_content('27000000-0000-0000-0000-000000000001', gen_random_uuid(),
  'generator', '{"kind":"pc"}'::jsonb, 'Intruso', 'npc', '{}'::jsonb, false,
  '57000000-0000-0000-0000-000000000001', 1, 5, null);
select public.rpg_apply_generated_content('27000000-0000-0000-0000-000000000001', gen_random_uuid(),
  'second_inquisition', '{"response_kind":"containment_team","kind":"enemy"}'::jsonb, 'Equipe', 'npc', '{}'::jsonb, false,
  '57000000-0000-0000-0000-000000000001', 1, 6, null);

create function pg_temp.participant(participant_name text) returns jsonb language sql as $$
  select item from public.combat_sessions, jsonb_array_elements(state->'participants') as item
   where id = '57000000-0000-0000-0000-000000000001' and item->>'name' = participant_name
$$;

select is(pg_temp.participant('Vigia')->>'kind', 'enemy', 'generated enemy enters as enemy');
select is(pg_temp.participant('Lia')->>'kind', 'npc', 'generated npc enters as npc');
select ok(not pg_temp.participant('Intruso') ? 'kind', 'unknown kind is not copied to the participant');
select ok(not pg_temp.participant('Equipe') ? 'kind', 'second inquisition participant is unchanged');
select is((select state->'participants'->((state->>'turn')::integer)->>'id' from public.combat_sessions
  where id = '57000000-0000-0000-0000-000000000001'), 'b', 'active turn stays on the same participant');
select ok((public.rpg_apply_generated_content('27000000-0000-0000-0000-000000000001', '67000000-0000-0000-0000-000000000001',
  'generator', '{"kind":"enemy","seed":8}'::jsonb, 'Vigia', 'npc', '{}'::jsonb, true,
  '57000000-0000-0000-0000-000000000001', 12, 7, null)->>'replayed')::boolean, 'retry with the same key replays');
select is((select jsonb_array_length(state->'participants') from public.combat_sessions
  where id = '57000000-0000-0000-0000-000000000001'), 6, 'retry adds nobody');

-- Jogador da campanha: não insere, não edita e não lê bloco nem segredo.
select set_config('request.jwt.claim.sub', '17000000-0000-0000-0000-000000000002', true);
select throws_ok($$select public.rpg_apply_generated_content('27000000-0000-0000-0000-000000000001', gen_random_uuid(),
  'generator', '{"kind":"enemy"}'::jsonb, 'X', 'npc', '{}'::jsonb, false, '57000000-0000-0000-0000-000000000001', 1, 1, null)$$,
  '42501', null, 'player cannot insert generated content');
select throws_ok($$insert into public.world_entities (campaign_id, kind, name, body, created_by) values
  ('27000000-0000-0000-0000-000000000001', 'npc', 'X', '{}'::jsonb, '17000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'player cannot create world entities');
with changed as (update public.world_entities set name = 'Alterado' where campaign_id = '27000000-0000-0000-0000-000000000001' returning 1)
select is((select count(*)::integer from changed), 0, 'player cannot edit world entities');
with changed as (update public.combat_sessions set state = '{}'::jsonb where id = '57000000-0000-0000-0000-000000000001' returning 1)
select is((select count(*)::integer from changed), 0, 'player cannot edit the combat');
select is((select count(*)::integer from public.generated_content_applications), 0, 'player reads no combat block');
select is((select count(*)::integer from public.world_entities where campaign_id = '27000000-0000-0000-0000-000000000001'), 1,
  'player reads the saved entity');
select ok((select body::text !~* 'combat_block|perigoso|secret|weakness' from public.world_entities
  where campaign_id = '27000000-0000-0000-0000-000000000001'), 'saved entity carries no block or secret');
select ok((select state::text !~* 'combat_block|perigoso|secret|weakness' from public.combat_sessions
  where id = '57000000-0000-0000-0000-000000000001'), 'combat state carries no block or secret');
select ok((select coalesce(string_agg(payload::text, ''), '') !~* 'combat_block|perigoso|secret|weakness' from public.combat_events
  where combat_id = '57000000-0000-0000-0000-000000000001'), 'combat events carry no block or secret');

select * from finish();
rollback;
