begin;
select plan(21);

insert into auth.users (id, aud, role, email) values
  ('14000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'variant-player@example.test'),
  ('14000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'variant-master@example.test'),
  ('14000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'variant-other@example.test'),
  ('14000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'variant-outsider@example.test');
insert into public.campaigns (id, owner_id, name)
values ('24000000-0000-0000-0000-000000000001', '14000000-0000-0000-0000-000000000002', 'Variants');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('24000000-0000-0000-0000-000000000001', '14000000-0000-0000-0000-000000000001', 'player'),
  ('24000000-0000-0000-0000-000000000001', '14000000-0000-0000-0000-000000000003', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
values ('34000000-0000-0000-0000-000000000001', '24000000-0000-0000-0000-000000000001',
        '14000000-0000-0000-0000-000000000002', 'Variant Template', 'approved', '{"fields":[{"id":"name","kind":"text"}]}'::jsonb);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
values ('44000000-0000-0000-0000-000000000001', '24000000-0000-0000-0000-000000000001', '34000000-0000-0000-0000-000000000001',
        '14000000-0000-0000-0000-000000000001', 'Player Sheet', '{"name":"A"}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000001', true);

select lives_ok($$insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000001.webp'),
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000001-128.webp'),
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000001-1024.webp')$$,
  'a player uploads the main photo and its variants');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000003/54000000-0000-0000-0000-000000000002-128.webp')$$,
  '42501', null, 'a variant cannot be uploaded into another folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000002-256.webp')$$,
  '42501', null, 'only the 128 and 1024 suffixes exist');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000002-128-128.webp')$$,
  '42501', null, 'suffixes cannot be stacked');
select is((select count(*)::integer from storage.objects where bucket_id = 'character-portraits'), 3, 'the member reads the three objects');

reset role;
select throws_ok($$update public.character_sheets set portrait_path =
  '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000001-128.webp'
  where id = '44000000-0000-0000-0000-000000000001'$$, '22023', null, 'portrait_path never accepts a variant');
select lives_ok($$update public.character_sheets set portrait_path =
  '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000001.webp'
  where id = '44000000-0000-0000-0000-000000000001'$$, 'portrait_path accepts the main photo');

-- A referenced photo cannot be deleted, neither by the uploader nor by the master.
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000001', true);
delete from storage.objects where bucket_id = 'character-portraits';
select is((select count(*)::integer from storage.objects where bucket_id = 'character-portraits'), 3, 'the uploader cannot delete a photo in use');
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000002', true);
delete from storage.objects where bucket_id = 'character-portraits';
select is((select count(*)::integer from storage.objects where bucket_id = 'character-portraits'), 3, 'the master cannot delete a photo in use');

-- Other player and outsider cannot delete an unused photo.
reset role;
insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000009-128.webp');
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000003', true);
delete from storage.objects where name like '%000009-128.webp';
reset role;
select is((select count(*)::integer from storage.objects where name like '%000009-128.webp'), 1, 'another player cannot delete an unused photo');
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000004', true);
delete from storage.objects where name like '%000009-128.webp';
reset role;
select is((select count(*)::integer from storage.objects where name like '%000009-128.webp'), 1, 'an outsider cannot delete an unused photo');
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000001', true);
delete from storage.objects where name like '%000009-128.webp';
reset role;
select is((select count(*)::integer from storage.objects where name like '%000009-128.webp'), 0, 'the uploader deletes an unused variant');

-- The master uploads a photo for the player; after it is replaced, the sheet owner may delete it.
insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000002/54000000-0000-0000-0000-000000000003.webp'),
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000002/54000000-0000-0000-0000-000000000003-128.webp');
update public.character_sheets set portrait_path =
  '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000002/54000000-0000-0000-0000-000000000003.webp'
  where id = '44000000-0000-0000-0000-000000000001';
select is((select count(*)::integer from private.discarded_portraits where sheet_owner = '14000000-0000-0000-0000-000000000001'), 1,
  'the replaced photo is remembered for the sheet owner');
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000001', true);
delete from storage.objects where name like '%000001%.webp' and name like '%54000000-0000-0000-0000-000000000001%';
select is((select count(*)::integer from storage.objects where name like '%54000000-0000-0000-0000-000000000001%'), 0, 'the old photo and its variants are deleted after the new one is saved');
delete from storage.objects where name like '%54000000-0000-0000-0000-000000000003%';
select is((select count(*)::integer from storage.objects where name like '%54000000-0000-0000-0000-000000000003%'), 2, 'the master photo in use stays');
reset role;
update public.character_sheets set portrait_path = null where id = '44000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000003', true);
delete from storage.objects where name like '%54000000-0000-0000-0000-000000000003%';
select is((select count(*)::integer from storage.objects where name like '%54000000-0000-0000-0000-000000000003%'), 2, 'another player cannot delete the master photo');
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000001', true);
delete from storage.objects where name like '%54000000-0000-0000-0000-000000000003%';
select is((select count(*)::integer from storage.objects where name like '%54000000-0000-0000-0000-000000000003%'), 0, 'the sheet owner deletes the discarded master photo');

-- Deleting the sheet frees its photo; a removed member loses the right to delete.
reset role;
insert into storage.objects (bucket_id, name) values
  ('character-portraits', '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000004.webp');
update public.character_sheets set portrait_path =
  '24000000-0000-0000-0000-000000000001/14000000-0000-0000-0000-000000000001/54000000-0000-0000-0000-000000000004.webp'
  where id = '44000000-0000-0000-0000-000000000001';
delete from public.character_sheets where id = '44000000-0000-0000-0000-000000000001';
delete from public.campaign_members where user_id = '14000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000001', true);
delete from storage.objects where name like '%54000000-0000-0000-0000-000000000004%';
reset role;
select is((select count(*)::integer from storage.objects where name like '%54000000-0000-0000-0000-000000000004%'), 1, 'a removed member cannot delete');
set local role authenticated;
select set_config('request.jwt.claim.sub', '14000000-0000-0000-0000-000000000002', true);
delete from storage.objects where name like '%54000000-0000-0000-0000-000000000004%';
reset role;
select is((select count(*)::integer from storage.objects where name like '%54000000-0000-0000-0000-000000000004%'), 0, 'the master deletes the photo of a deleted sheet');

select ok((select relrowsecurity from pg_class where oid = 'private.discarded_portraits'::regclass), 'discarded photos table has RLS');
select ok(not has_table_privilege('authenticated', 'private.discarded_portraits', 'select,insert,update,delete'), 'no direct access to discarded photos');

select * from finish();
rollback;
