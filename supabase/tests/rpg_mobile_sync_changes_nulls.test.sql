begin;
select plan(6);

insert into auth.users(id,aud,role,email) values
 ('e1000000-0000-0000-0000-000000000001','authenticated','authenticated','nulls-owner@example.test'),
 ('e1000000-0000-0000-0000-000000000002','authenticated','authenticated','nulls-outsider@example.test');
insert into public.campaigns(id,owner_id,name) values ('e2000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','Nulos');
insert into public.system_templates(id,campaign_id,owner_id,name,status,schema) values
 ('e3000000-0000-0000-0000-000000000001','e2000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','Sem fonte','needs_review',
  '{"name":"Sem fonte","version":1,"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null}]}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-0000-0000-000000000001',true);

create temp table pulled as
  select c as change from jsonb_array_elements(public.mobile_sync_changes('e2000000-0000-0000-0000-000000000001',0,100)->'changes') c
  where c->>'entity_type'='system_templates';

select is((select count(*)::integer from pulled),1,'the new template is in the change feed');
select ok((select change#>'{record,data}' ? 'source_id' from pulled),'a null column stays in the record');
select ok((select change#>'{record,data}' ? 'approved_at' from pulled),'a second null column stays in the record');
select is((select change#>'{record,data,schema,fields,0,expression}' from pulled),'null'::jsonb,'a null inside the schema is preserved');
select ok((select not (change ? 'tombstone') from pulled),'an upsert carries no tombstone key');

select set_config('request.jwt.claim.sub','e1000000-0000-0000-0000-000000000002',true);
select throws_ok($$select public.mobile_sync_changes('e2000000-0000-0000-0000-000000000001',0,100)$$,'42501',null,'an outsider cannot read the feed');

select * from finish();
rollback;
