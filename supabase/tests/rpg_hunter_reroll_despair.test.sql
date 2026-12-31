begin;
select plan(7);

insert into auth.users (id, aud, role, email) values
  ('8a000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'rr-mestre@example.test'),
  ('8a000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'rr-jogador@example.test');
insert into public.campaigns (id, owner_id, name) values ('8b000000-0000-0000-0000-000000000001', '8a000000-0000-0000-0000-000000000001', 'Reroll');
insert into public.campaign_members (campaign_id, user_id, role) values ('8b000000-0000-0000-0000-000000000001', '8a000000-0000-0000-0000-000000000002', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values ('8c000000-0000-0000-0000-000000000001', '8b000000-0000-0000-0000-000000000001', '8a000000-0000-0000-0000-000000000001', 'Caçador', 'approved',
  '{"system_key":"hunter","fields":[{"id":"nome","kind":"text"},{"id":"em_desespero","kind":"checkbox"},{"id":"autocontrole","kind":"number"},
    {"id":"resolucao","kind":"number"},{"id":"vontade_superficial","kind":"number"},{"id":"vontade_agravada","kind":"number"},
    {"id":"vontade_max","kind":"formula","formula":"autocontrole + resolucao"}],
    "meta_currencies":[{"id":"vontade","label":"Vontade","field":"vontade_superficial","mode":"track","max_field":"vontade_max"}]}'::jsonb);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values ('8d000000-0000-0000-0000-000000000001', '8b000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001', '8a000000-0000-0000-0000-000000000002', 'Mara',
  '{"autocontrole":2,"resolucao":2,"vontade_superficial":0,"vontade_agravada":0,"em_desespero":false}');
insert into public.hunter_cells (id, campaign_id, name, danger, desperation) values ('8e000000-0000-0000-0000-000000000001', '8b000000-0000-0000-0000-000000000001', 'Vigília', 1, 1);
insert into public.hunter_cell_members (cell_id, campaign_id, sheet_id) values ('8e000000-0000-0000-0000-000000000001', '8b000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001');
-- Difficulty 30: any reroll stays a failure, and the Desperation die already shows 1.
insert into public.hunter_roll_records (id, campaign_id, sheet_id, cell_id, author_id, base_pool, desperation, difficulty, normal_dice, desperation_dice, outcome)
values ('8f000000-0000-0000-0000-000000000001', '8b000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001', '8e000000-0000-0000-0000-000000000001', '8a000000-0000-0000-0000-000000000002', 1, 1, 30, '{2}', '{1}', private.hunter_roll_outcome('{2}', '{1}', 30));

set local role authenticated;
select set_config('request.jwt.claim.sub', '8a000000-0000-0000-0000-000000000002', true);
create temporary table answer on commit drop as select public.reroll_hunter_roll('8f000000-0000-0000-0000-000000000001', '{0}') as row;
select is((select row -> 'roll' ->> 'resolution' from answer), 'despair', 'a failed reroll with a Desperation 1 resolves as Aflição');
select is((select row -> 'sheet_values' ->> 'em_desespero' from answer), 'true', 'the answer carries the sheet in Aflição');
select throws_ok($$select public.reroll_hunter_roll('8f000000-0000-0000-0000-000000000001', '{0}')$$, '23505', null, 'a repeated request is refused');
reset role;
select is((select values ->> 'em_desespero' from public.character_sheets where id = '8d000000-0000-0000-0000-000000000001'), 'true', 'the sheet is in Aflição');
select is((select values ->> 'vontade_superficial' from public.character_sheets where id = '8d000000-0000-0000-0000-000000000001'), '1', 'Willpower is charged once');
select is((select count(*)::integer from public.hunter_events where roll_id = '8f000000-0000-0000-0000-000000000001' and kind = 'despair'), 1, 'one Aflição event');
select is((select danger::integer from public.hunter_cells where id = '8e000000-0000-0000-0000-000000000001'), 1, 'Aflição does not raise Perigo');

select * from finish();
rollback;
