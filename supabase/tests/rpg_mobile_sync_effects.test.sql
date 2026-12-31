begin;
select plan(14);
insert into auth.users(id,email) values
('17000000-0000-0000-0000-000000000001','fx-master@example.test'),
('17000000-0000-0000-0000-000000000002','fx-owner@example.test'),
('17000000-0000-0000-0000-000000000003','fx-other@example.test');
insert into public.campaigns(id,owner_id,name) values ('27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000001','Condições');
insert into public.campaign_members(campaign_id,user_id,role) values
('27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000002','player'),
('27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000003','player');
insert into public.system_templates(id,campaign_id,owner_id,name,status,schema) values
('37000000-0000-0000-0000-000000000001','27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000001','Modelo livre','approved',
'{"fields":[{"id":"nome","kind":"text"},{"id":"forca","kind":"number"}]}');
insert into public.character_sheets(id,campaign_id,template_id,owner_id,name,values) values
('47000000-0000-0000-0000-000000000001','27000000-0000-0000-0000-000000000001','37000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000002','Bram','{"nome":"Bram","forca":2}');

-- Uma operação de atualização da lista inteira, com a imagem anterior.
create function pg_temp.push(p_user uuid, p_op text, p_base int, p_before jsonb, p_after jsonb, p_path jsonb default '["effects"]') returns jsonb
language sql as $$
  select private.mobile_sync_apply_one('27000000-0000-0000-0000-000000000001', p_user, jsonb_build_object(
    'operation_id', p_op, 'entity_type','character_sheets','entity_id','47000000-0000-0000-0000-000000000001','action','update','base_version',p_base,
    'changes', jsonb_build_array(jsonb_build_object('path',p_path,'before',jsonb_build_object('exists',true,'value',p_before),'after',jsonb_build_object('exists',true,'value',p_after)))))
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000002',true);
select is(pg_temp.push('17000000-0000-0000-0000-000000000002','a',1,'[]','[{"id":"a","label":"Cego","delta":0}]')->>'status','applied','the owner marks a condition');
select is((select effects->0->>'label' from public.character_sheets),'Cego','the condition is on the sheet');
select is((select values->>'forca' from public.character_sheets),'2','the values stay as they were');
select is(pg_temp.push('17000000-0000-0000-0000-000000000002','b',1,'[]','[{"id":"b","label":"Surdo","delta":0}]')->>'status','conflict','an edit over an old list is a conflict');
select is(pg_temp.push('17000000-0000-0000-0000-000000000002','c',1,'2','3','["values","forca"]')->>'status','applied','a value changed at the same time still merges');
select is(pg_temp.push('17000000-0000-0000-0000-000000000002','d',3,'[{"id":"a","label":"Cego","delta":0}]','[{"id":"a","label":"Cego","delta":99}]')->>'status','invalid','the table still checks the list');
select is(pg_temp.push('17000000-0000-0000-0000-000000000002','e',3,'[{"id":"a","label":"Cego","delta":0}]','null')->>'status','invalid','null is refused');
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000001',true);
select is(pg_temp.push('17000000-0000-0000-0000-000000000001','f',3,'[{"id":"a","label":"Cego","delta":0}]','[]')->>'status','applied','the narrator clears it');
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000003',true);
select is(pg_temp.push('17000000-0000-0000-0000-000000000003','g',4,'[]','[{"id":"z","label":"Morto","delta":0}]')->>'status','denied','another player cannot mark it');
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000002',true);
select is(private.mobile_sync_apply_one('27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000002','{"operation_id":"h","entity_type":"character_sheets","entity_id":"47000000-0000-0000-0000-000000000002","action":"create","base_version":0,"changes":[
 {"path":["template_id"],"before":{"exists":false},"after":{"exists":true,"value":"37000000-0000-0000-0000-000000000001"}},{"path":["name"],"before":{"exists":false},"after":{"exists":true,"value":"Ana"}},
 {"path":["values"],"before":{"exists":false},"after":{"exists":true,"value":{"nome":"Ana"}}},{"path":["effects"],"before":{"exists":false},"after":{"exists":true,"value":[{"id":"a","label":"Ferido","delta":-1}]}}]}')->>'status','applied','an imported sheet arrives with its conditions');
select is((select jsonb_array_length(effects) from public.character_sheets where name='Ana'),1,'and they are stored');
select is(private.mobile_sync_apply_one('27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000002','{"operation_id":"i","entity_type":"character_sheets","entity_id":"47000000-0000-0000-0000-000000000003","action":"create","base_version":0,"changes":[
 {"path":["template_id"],"before":{"exists":false},"after":{"exists":true,"value":"37000000-0000-0000-0000-000000000001"}},{"path":["name"],"before":{"exists":false},"after":{"exists":true,"value":"Eva"}},
 {"path":["values"],"before":{"exists":false},"after":{"exists":true,"value":{"nome":"Eva"}}},{"path":["effects"],"before":{"exists":false},"after":{"exists":true,"value":[]}}]}')->>'status','applied','the app creates a sheet with an empty list');
-- Sem conexão, a ficha é criada e marcada antes da primeira sincronização: a imagem anterior é a lista vazia.
select is(private.mobile_sync_apply_one('27000000-0000-0000-0000-000000000001','17000000-0000-0000-0000-000000000002','{"operation_id":"j","entity_type":"character_sheets","entity_id":"47000000-0000-0000-0000-000000000003","action":"update","base_version":1,"changes":[
 {"path":["effects"],"before":{"exists":true,"value":[]},"after":{"exists":true,"value":[{"id":"a","label":"Cego","delta":0}]}}]}')->>'status','applied','a condition marked before the first sync is accepted');
select is((select jsonb_array_length(effects) from public.character_sheets where name='Eva'),1,'and it is stored');
select * from finish();
rollback;
