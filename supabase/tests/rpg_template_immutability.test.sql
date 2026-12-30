-- FIC-14: comportamento do bloqueio de modelo aprovado com ficha vinculada.
begin;
select plan(24);

insert into auth.users (id, aud, role, email)
values ('1e000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'imutavel-dono@example.test'),
       ('1e000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'imutavel-mestre@example.test');
insert into public.campaigns (id, owner_id, name)
values ('2e000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001', 'Modelos imutáveis');
insert into public.campaign_members (campaign_id, user_id, role)
values ('2e000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000002', 'master');
insert into public.system_templates (id, campaign_id, owner_id, name, status, approved_at, schema)
values
  ('3e000000-0000-0000-0000-000000000001', '2e000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001',
   'Com ficha', 'approved', now(), '{"fields":[{"id":"nome","kind":"text"}]}'),
  ('3e000000-0000-0000-0000-000000000002', '2e000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001',
   'Sem ficha', 'approved', now(), '{"fields":[{"id":"nome","kind":"text"}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
values ('4e000000-0000-0000-0000-000000000001', '2e000000-0000-0000-0000-000000000001', '3e000000-0000-0000-0000-000000000001',
  '1e000000-0000-0000-0000-000000000001', 'Antiga', '{"nome":"Antiga"}');

create temporary table antes as
  select to_jsonb(t) - 'sync_version' as linha from public.system_templates t where id = '3e000000-0000-0000-0000-000000000001';
grant select on antes to authenticated, service_role;

create function pg_temp.mudar(clausula text) returns text language sql as $$
  select 'update public.system_templates set ' || clausula || ' where id = ''3e000000-0000-0000-0000-000000000001'''
$$;

-- Dono.
set local role authenticated;
select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000001', true);
select throws_ok(pg_temp.mudar($$schema = '{"fields":[{"id":"nome","kind":"text"},{"id":"xp","kind":"number"}]}'$$), '23514', null, 'dono não muda o schema');
select throws_ok(pg_temp.mudar($$name = 'Outro nome'$$), '23514', null, 'dono não muda o nome');
select throws_ok(pg_temp.mudar($$version = 2$$), '23514', null, 'dono não muda a versão');
select throws_ok(pg_temp.mudar($$status = 'needs_review'$$), '23514', null, 'dono não muda o status');
select throws_ok(pg_temp.mudar($$page_references = '{3}'$$), '23514', null, 'dono não muda as páginas');
select throws_ok(pg_temp.mudar($$approved_at = null$$), '23514', null, 'dono não apaga a aprovação');

-- Mestre.
select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000002', true);
select throws_ok(pg_temp.mudar($$schema = '{"fields":[]}'$$), '23514', null, 'mestre não muda o schema');
select throws_ok(pg_temp.mudar($$name = 'Outro nome'$$), '23514', null, 'mestre não muda o nome');
select throws_ok(pg_temp.mudar($$version = 2$$), '23514', null, 'mestre não muda a versão');
select throws_ok(pg_temp.mudar($$status = 'failed'$$), '23514', null, 'mestre não muda o status');

-- service_role ignora RLS, mas não o trigger. A concessão repete o privilégio padrão
-- do Supabase, que o PGlite não traz; o rollback a desfaz.
reset role;
grant select, update on public.system_templates to service_role;
set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select throws_ok(pg_temp.mudar($$schema = '{"fields":[]}'$$), '23514', null, 'service_role não muda o schema');
select throws_ok(pg_temp.mudar($$name = 'Outro nome'$$), '23514', null, 'service_role não muda o nome');
select throws_ok(pg_temp.mudar($$version = 2$$), '23514', null, 'service_role não muda a versão');
select throws_ok(pg_temp.mudar($$status = 'needs_review'$$), '23514', null, 'service_role não muda o status');
reset role;

-- O código do bloqueio por referência muda entre versões do Postgres (23503 ou 23001);
-- o nome da chave estrangeira identifica a regra nas duas.
select throws_like($$delete from public.system_templates where id = '3e000000-0000-0000-0000-000000000001'$$,
  '%character_sheets_template_id_fkey%', 'nem um acesso sem RLS exclui modelo com ficha');

select is((select to_jsonb(t) - 'sync_version' from public.system_templates t where id = '3e000000-0000-0000-0000-000000000001'),
  (select linha from antes), 'o modelo vinculado continua igual');

-- Nova versão convive com a anterior.
set local role authenticated;
select set_config('request.jwt.claim.sub', '1e000000-0000-0000-0000-000000000001', true);
select lives_ok($$insert into public.system_templates (id, campaign_id, owner_id, name, version, status, approved_at, schema)
  values ('3e000000-0000-0000-0000-000000000003', '2e000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001',
    'Com ficha', 2, 'approved', now(), '{"fields":[{"id":"nome","kind":"text"},{"id":"xp","kind":"number"}]}')$$,
  'o dono cria a versão 2');
select is((select template_id from public.character_sheets where id = '4e000000-0000-0000-0000-000000000001'),
  '3e000000-0000-0000-0000-000000000001'::uuid, 'a ficha antiga segue na versão anterior');
select lives_ok($$update public.character_sheets set values = '{"nome":"Ainda antiga"}' where id = '4e000000-0000-0000-0000-000000000001'$$,
  'a ficha antiga continua editável');
select throws_like($$delete from public.system_templates where id = '3e000000-0000-0000-0000-000000000001'$$,
  '%character_sheets_template_id_fkey%', 'o dono não exclui modelo com ficha');

-- Sem ficha vale a regra atual: o narrador edita e exclui o modelo aprovado.
select lives_ok($$update public.system_templates set name = 'Editado', version = 5, status = 'needs_review'
  where id = '3e000000-0000-0000-0000-000000000002'$$, 'sem ficha o modelo aprovado aceita edição');
select is((select name || '/' || version || '/' || status from public.system_templates where id = '3e000000-0000-0000-0000-000000000002'),
  'Editado/5/needs_review', 'a edição sem ficha fica gravada');
select lives_ok($$delete from public.system_templates where id = '3e000000-0000-0000-0000-000000000002'$$, 'sem ficha o modelo é excluído');
select is((select count(*)::integer from public.system_templates where id = '3e000000-0000-0000-0000-000000000002'), 0, 'a exclusão ficou gravada');

select * from finish();
rollback;
