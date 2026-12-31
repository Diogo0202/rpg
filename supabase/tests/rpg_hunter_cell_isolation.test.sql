begin;
select plan(24);

insert into auth.users (id, aud, role, email) values
  ('7a000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'cell-dono@example.test'),
  ('7a000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'cell-mestre@example.test'),
  ('7a000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'cell-jogador@example.test'),
  ('7a000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'cell-convidado@example.test'),
  ('7a000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'cell-fora@example.test');
insert into public.campaigns (id, owner_id, name) values ('7b000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000001', 'Cells A'), ('7b000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000005', 'Cells B');
insert into public.campaign_members (campaign_id, user_id, role) values ('7b000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000002', 'master'), ('7b000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000003', 'player'), ('7b000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000004', 'guest');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('7c000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000001', 'Livre A', 'approved', '{"fields":[{"id":"nome","kind":"text"}]}'),
  ('7c000000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000005', 'Livre B', 'approved', '{"fields":[{"id":"nome","kind":"text"}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('7d000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7c000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000003', 'Mara', '{}'), ('7d000000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-000000000001', '7c000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000004', 'Davi', '{}'), ('7d000000-0000-0000-0000-000000000003', '7b000000-0000-0000-0000-000000000002', '7c000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000005', 'Alheia', '{}');
insert into public.hunter_cells (id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-000000000002', 'Célula alheia');
insert into public.hunter_cell_targets (id, cell_id, campaign_id, name) values ('7f000000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-000000000002', 'Alvo alheio');

set local role authenticated;
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000001', true);
select lives_ok($$insert into public.hunter_cells (id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', 'Vigília')$$, 'dono creates a cell');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000002', true);
select lives_ok($$insert into public.hunter_cell_members (cell_id, campaign_id, sheet_id, role) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000001', 'líder'), ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000002', '')$$, 'mestre adds members');
select lives_ok($$insert into public.hunter_cell_targets (id, cell_id, campaign_id, name) values ('7f000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', 'O Vizinho')$$, 'mestre adds a target');
select lives_ok($$insert into public.hunter_cell_bonds (cell_id, campaign_id, from_sheet_id, to_target_id, kind) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-000000000001', 'suspeita')$$, 'mestre adds a bond');
select throws_ok($$insert into public.hunter_cell_members (cell_id, campaign_id, sheet_id) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000003')$$, '23503', null, 'a sheet of another campaign cannot join');
select throws_ok($$insert into public.hunter_cell_bonds (cell_id, campaign_id, from_sheet_id, to_sheet_id, kind) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000003', 'divida')$$, '23503', null, 'no bond to a sheet of another campaign');
select throws_ok($$insert into public.hunter_cell_bonds (cell_id, campaign_id, from_sheet_id, to_sheet_id, kind) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000003', '7d000000-0000-0000-0000-000000000001', 'divida')$$, '23503', null, 'no bond from a sheet of another campaign');
select throws_ok($$insert into public.hunter_cell_bonds (cell_id, campaign_id, from_sheet_id, to_target_id, kind) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-000000000001', '7f000000-0000-0000-0000-000000000002', 'divida')$$, '23503', null, 'no bond to a target of another campaign');
select throws_ok($$insert into public.hunter_cell_targets (cell_id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-000000000001', 'Intruso')$$, '23503', null, 'no target on a cell of another campaign');
select throws_ok($$update public.hunter_cell_bonds set to_target_id = '7f000000-0000-0000-0000-000000000002' where cell_id = '7e000000-0000-0000-0000-000000000001'$$, '23503', null, 'a bond cannot be repointed to another campaign');
select throws_ok($$insert into public.hunter_cell_targets (cell_id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000002', '7b000000-0000-0000-0000-000000000002', 'Intruso')$$, '42501', null, 'mestre cannot write in another campaign');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000001', true);
select is((select concat_ws(',', (select count(*) from public.hunter_cells where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_members where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_targets where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_bonds where campaign_id = '7b000000-0000-0000-0000-000000000001'))), '1,2,1,1', 'dono reads the whole cell');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000002', true);
select is((select concat_ws(',', (select count(*) from public.hunter_cells where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_members where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_targets where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_bonds where campaign_id = '7b000000-0000-0000-0000-000000000001'))), '1,2,1,1', 'mestre reads the whole cell');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000003', true);
select is((select concat_ws(',', (select count(*) from public.hunter_cells where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_members where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_targets where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_bonds where campaign_id = '7b000000-0000-0000-0000-000000000001'))), '1,2,1,1', 'jogador reads the whole cell');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000004', true);
select is((select concat_ws(',', (select count(*) from public.hunter_cells where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_members where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_targets where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_bonds where campaign_id = '7b000000-0000-0000-0000-000000000001'))), '1,2,1,1', 'convidado reads the whole cell');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000005', true);
select is((select concat_ws(',', (select count(*) from public.hunter_cells where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_members where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_targets where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_bonds where campaign_id = '7b000000-0000-0000-0000-000000000001'))), '0,0,0,0', 'fora reads nothing');
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000003', true);
select throws_ok($$insert into public.hunter_cells (campaign_id, name) values ('7b000000-0000-0000-0000-000000000001', 'Invasão')$$, '42501', null, 'jogador cannot create a cell');
select throws_ok($$insert into public.hunter_cell_targets (cell_id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', 'Invasor')$$, '42501', null, 'jogador cannot add a target');
update public.hunter_cells set name = 'jogador' where id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_members set role = 'jogador' where cell_id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_targets set status = 'fugitivo' where cell_id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_bonds set description = 'jogador' where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_bonds where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_members where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_targets where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cells where id = '7e000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000004', true);
select throws_ok($$insert into public.hunter_cells (campaign_id, name) values ('7b000000-0000-0000-0000-000000000001', 'Invasão')$$, '42501', null, 'convidado cannot create a cell');
select throws_ok($$insert into public.hunter_cell_targets (cell_id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', 'Invasor')$$, '42501', null, 'convidado cannot add a target');
update public.hunter_cells set name = 'convidado' where id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_members set role = 'convidado' where cell_id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_targets set status = 'fugitivo' where cell_id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_bonds set description = 'convidado' where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_bonds where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_members where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_targets where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cells where id = '7e000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub', '7a000000-0000-0000-0000-000000000005', true);
select throws_ok($$insert into public.hunter_cells (campaign_id, name) values ('7b000000-0000-0000-0000-000000000001', 'Invasão')$$, '42501', null, 'fora cannot create a cell');
select throws_ok($$insert into public.hunter_cell_targets (cell_id, campaign_id, name) values ('7e000000-0000-0000-0000-000000000001', '7b000000-0000-0000-0000-000000000001', 'Invasor')$$, '42501', null, 'fora cannot add a target');
update public.hunter_cells set name = 'fora' where id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_members set role = 'fora' where cell_id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_targets set status = 'fugitivo' where cell_id = '7e000000-0000-0000-0000-000000000001';
update public.hunter_cell_bonds set description = 'fora' where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_bonds where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_members where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cell_targets where cell_id = '7e000000-0000-0000-0000-000000000001';
delete from public.hunter_cells where id = '7e000000-0000-0000-0000-000000000001';
reset role;
select is((select concat_ws(',', (select count(*) from public.hunter_cells where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_members where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_targets where campaign_id = '7b000000-0000-0000-0000-000000000001'), (select count(*) from public.hunter_cell_bonds where campaign_id = '7b000000-0000-0000-0000-000000000001'))), '1,2,1,1', 'readers delete nothing');
select is((select concat_ws('|', (select name from public.hunter_cells where id = '7e000000-0000-0000-0000-000000000001'),
  (select string_agg(role, '' order by role) from public.hunter_cell_members where cell_id = '7e000000-0000-0000-0000-000000000001'),
  (select status from public.hunter_cell_targets where cell_id = '7e000000-0000-0000-0000-000000000001'),
  (select description from public.hunter_cell_bonds where cell_id = '7e000000-0000-0000-0000-000000000001'))), 'Vigília|líder|ativo|', 'readers change nothing');
select * from finish();
rollback;
