-- Uma view de public roda como o dono. Com o privilégio padrão do Supabase, a
-- party_status_public aceitava UPDATE e DELETE de qualquer membro, por cima do RLS.
begin;
select plan(5);

insert into auth.users (id) values ('1b000000-0000-4000-8000-000000000001'), ('1b000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name) values ('2b000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000001', 'Somente leitura');
insert into public.campaign_members (campaign_id, user_id, role) values ('2b000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000002', 'guest');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3b000000-0000-4000-8000-000000000001', '2b000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000001', 'Modelo', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('4b000000-0000-4000-8000-000000000001', '2b000000-0000-4000-8000-000000000001', '3b000000-0000-4000-8000-000000000001',
   '1b000000-0000-4000-8000-000000000001', 'NPC', '{}');

select is((select string_agg(c.relname || ':' || role.name || ':' || privilege.name, ', ' order by 1)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace,
      (values ('anon'), ('authenticated')) role(name), (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) privilege(name)
   where n.nspname = 'public' and c.relkind in ('v', 'm') and has_table_privilege(role.name, c.oid, privilege.name)
     and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')),
  null, 'nenhuma view de public aceita escrita');

set local role authenticated;
select set_config('request.jwt.claim.sub', '1b000000-0000-4000-8000-000000000002', true);
select throws_ok($$update public.party_status_public set name = 'Tomada' where id = '4b000000-0000-4000-8000-000000000001'$$, '42501', null, 'convidado não renomeia pela view');
select throws_ok($$delete from public.party_status_public where id = '4b000000-0000-4000-8000-000000000001'$$, '42501', null, 'convidado não apaga pela view');
select throws_ok($$insert into public.party_status_public (id, campaign_id, owner_id, template_id, name) values (gen_random_uuid(),
  '2b000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000002', '3b000000-0000-4000-8000-000000000001', 'Nova')$$, '42501', null, 'convidado não insere pela view');
reset role;
select is((select name from public.character_sheets where id = '4b000000-0000-4000-8000-000000000001'), 'NPC', 'a ficha do mestre continua intacta');

select * from finish();
rollback;
