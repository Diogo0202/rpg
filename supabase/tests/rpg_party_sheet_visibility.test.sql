-- FIC-12: o jogador e o convidado veem as fichas dos jogadores; as de quem mestra, não.
-- Mestre e dono veem todas. Campos private nunca passam pela view.
begin;
select plan(23);

insert into auth.users (id) select ('1a000000-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 6) n;
-- 1 dono, 2 mestre, 3 jogadora A, 4 jogador B, 5 convidado, 6 fora
insert into public.campaigns (id, owner_id, name) values ('2a000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001', 'Visibilidade');
insert into public.campaign_members (campaign_id, user_id, role)
select '2a000000-0000-4000-8000-000000000001', ('1a000000-0000-4000-8000-00000000000' || n)::uuid, role::public.campaign_role
  from (values (2, 'master'), (3, 'player'), (4, 'player'), (5, 'guest')) member(n, role);
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3a000000-0000-4000-8000-000000000001', '2a000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001', 'Modelo', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null},
     {"id":"segredo","label":"Segredo","kind":"text","required":false,"options":[],"expression":null,"private":true}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
select ('4a000000-0000-4000-8000-00000000000' || n)::uuid, '2a000000-0000-4000-8000-000000000001', '3a000000-0000-4000-8000-000000000001',
  ('1a000000-0000-4000-8000-00000000000' || n)::uuid, sheet, jsonb_build_object('nome', sheet, 'segredo', 'oculto de ' || sheet)
  from (values (1, 'npc-dono'), (2, 'npc-mestre'), (3, 'pc-a'), (4, 'pc-b'), (5, 'pc-convidado')) s(n, sheet);
insert into public.character_inventory (sheet_id, campaign_id, name, category) values
  ('4a000000-0000-4000-8000-000000000003', '2a000000-0000-4000-8000-000000000001', 'Faca', 'equipment'),
  ('4a000000-0000-4000-8000-000000000002', '2a000000-0000-4000-8000-000000000001', 'Cetro', 'equipment');
insert into public.character_sheet_secrets (sheet_id, campaign_id, notes) values
  ('4a000000-0000-4000-8000-000000000003', '2a000000-0000-4000-8000-000000000001', 'traidora');

create function pg_temp.como(n integer) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '1a000000-0000-4000-8000-00000000000' || n, true); end $$;
create function pg_temp.visiveis() returns text language sql as $$
  select string_agg(name, ',' order by name) from public.party_status_public where campaign_id = '2a000000-0000-4000-8000-000000000001'
$$;
create function pg_temp.vazados() returns bigint language sql as $$
  select count(*) from public.party_status_public where values ? 'segredo'
$$;

set local role authenticated;
select pg_temp.como(1);
select is(pg_temp.visiveis(), 'npc-dono,npc-mestre,pc-a,pc-b,pc-convidado', 'o dono vê todas');
select is(pg_temp.vazados(), 0::bigint, 'dono: campo private fora da view');
select pg_temp.como(2);
select is(pg_temp.visiveis(), 'npc-dono,npc-mestre,pc-a,pc-b,pc-convidado', 'o mestre vê todas');
select is(pg_temp.vazados(), 0::bigint, 'mestre: campo private fora da view');
select pg_temp.como(3);
select is(pg_temp.visiveis(), 'pc-a,pc-b,pc-convidado', 'a jogadora vê as fichas de quem joga, não as de quem mestra');
select is(pg_temp.vazados(), 0::bigint, 'jogadora: campo private fora da view');
select is((select string_agg(name, ',') from public.character_sheets), 'pc-a', 'na tabela a jogadora continua só com a própria');
select is((select values ->> 'segredo' from public.character_sheets), 'oculto de pc-a', 'e lê o próprio campo private');
select pg_temp.como(4);
select is(pg_temp.visiveis(), 'pc-a,pc-b,pc-convidado', 'outro jogador vê o mesmo conjunto');
select is((select count(*) from public.character_inventory), 0::bigint, 'inventário alheio continua fechado');
select is((select count(*) from public.character_sheet_versions where sheet_id <> '4a000000-0000-4000-8000-000000000004'), 0::bigint, 'histórico alheio continua fechado');
select is((select count(*) from public.character_sheet_secrets), 0::bigint, 'segredos do mestre continuam fechados');
select is_empty($$update public.character_sheets set name = 'x' where id = '4a000000-0000-4000-8000-000000000003' returning id$$, 'jogador não grava ficha alheia');
select pg_temp.como(5);
select is(pg_temp.visiveis(), 'pc-a,pc-b,pc-convidado', 'o convidado lê como o jogador');
select is(pg_temp.vazados(), 0::bigint, 'convidado: campo private fora da view');
select throws_ok($$update public.party_status_public set name = 'x'$$, '42501', null, 'o convidado não grava');
select is_empty($$update public.character_sheets set name = 'x' returning id$$, 'nem a própria ficha pela tabela');
select pg_temp.como(6);
select is(pg_temp.visiveis(), null, 'conta de fora não vê nada');
select is((select count(*) from public.character_sheets), 0::bigint, 'nem pela tabela');

reset role;
-- A regra de quem mestra é uma só: a função de sempre passa a delegar na nova.
select pg_temp.como(2);
select ok(private.can_manage_campaign('2a000000-0000-4000-8000-000000000001'), 'o mestre continua gerenciando');
select pg_temp.como(3);
select ok(not private.can_manage_campaign('2a000000-0000-4000-8000-000000000001'), 'o jogador continua sem gerenciar');
-- Quem deixa de mestrar passa a ter a ficha visível à mesa.
update public.campaign_members set role = 'player' where user_id = '1a000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.como(3);
select is(pg_temp.visiveis(), 'npc-mestre,pc-a,pc-b,pc-convidado', 'a visibilidade acompanha o papel atual');
reset role;
select ok(not has_function_privilege('authenticated', to_regprocedure('private.user_manages_campaign(uuid,uuid)'), 'execute'), 'o papel de outra conta não é consultável');

select * from finish();
rollback;
