-- hunter_sheet_state devolve um valor da ficha (em_desespero) e o pedido de Redenção:
-- o acesso é o mesmo da linha em character_sheets.
begin;
select plan(5);

insert into auth.users (id) values ('19000000-0000-4000-8000-000000000001'), ('19000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name) values ('29000000-0000-4000-8000-000000000001', '19000000-0000-4000-8000-000000000001', 'Caçada');
insert into public.campaign_members (campaign_id, user_id, role) values ('29000000-0000-4000-8000-000000000001', '19000000-0000-4000-8000-000000000002', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('39000000-0000-4000-8000-000000000001', '29000000-0000-4000-8000-000000000001', '19000000-0000-4000-8000-000000000001', 'Modelo', 'approved',
   '{"fields":[{"id":"em_desespero","label":"Desespero","kind":"checkbox","required":false,"options":[],"expression":null,"private":true}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('49000000-0000-4000-8000-000000000001', '29000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000001',
   '19000000-0000-4000-8000-000000000001', 'NPC', '{"em_desespero":true}'),
  ('49000000-0000-4000-8000-000000000002', '29000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000001',
   '19000000-0000-4000-8000-000000000002', 'PC', '{"em_desespero":true}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '19000000-0000-4000-8000-000000000002', true);
select throws_ok($$select public.hunter_sheet_state('49000000-0000-4000-8000-000000000001')$$, '42501', 'sheet not found', 'o jogador não lê o estado da ficha do mestre');
select is(public.hunter_sheet_state('49000000-0000-4000-8000-000000000002') ->> 'in_despair', 'true', 'o jogador lê o estado da própria ficha');
select set_config('request.jwt.claim.sub', '19000000-0000-4000-8000-000000000001', true);
select is(public.hunter_sheet_state('49000000-0000-4000-8000-000000000001') ->> 'in_despair', 'true', 'quem mestra lê a própria');
select is(public.hunter_sheet_state('49000000-0000-4000-8000-000000000002') ->> 'in_despair', 'true', 'quem mestra lê a do jogador');
reset role;
select set_config('request.jwt.claim.sub', '', true);
select throws_ok($$select public.hunter_sheet_state('49000000-0000-4000-8000-000000000001')$$, '42501', 'session required', 'sem sessão não há leitura');

select * from finish();
rollback;
