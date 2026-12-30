begin;
select plan(33);

insert into auth.users (id, aud, role, email)
select ('3e000000-0000-0000-0000-00000000000' || n)::uuid, 'authenticated', 'authenticated', 'img-' || n || '@example.test'
  from generate_series(1, 5) n;
-- 1 dono, 2 mestre, 3 jogador, 4 convidado, 5 estranho (dono de outra mesa)
insert into public.campaigns (id, owner_id, name) values
  ('4e000000-0000-0000-0000-000000000001', '3e000000-0000-0000-0000-000000000001', 'Mesa'),
  ('4e000000-0000-0000-0000-000000000002', '3e000000-0000-0000-0000-000000000005', 'Outra');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('4e000000-0000-0000-0000-000000000001', '3e000000-0000-0000-0000-000000000002', 'master'),
  ('4e000000-0000-0000-0000-000000000001', '3e000000-0000-0000-0000-000000000003', 'player'),
  ('4e000000-0000-0000-0000-000000000001', '3e000000-0000-0000-0000-000000000004', 'guest');

insert into public.campaign_images (id, campaign_id, storage_path, mime, bytes, width, height, sha256, title, origin, author_id) values
  ('5e000000-0000-0000-0000-000000000001', '4e000000-0000-0000-0000-000000000001',
   '4e000000-0000-0000-0000-000000000001/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png', 'image/png', 100, 10, 10, repeat('a', 64), 'Privada', 'upload', '3e000000-0000-0000-0000-000000000001');
insert into public.campaign_images (id, campaign_id, storage_path, mime, bytes, width, height, sha256, title, origin, author_id, provider, model, prompt, params, operation_id) values
  ('5e000000-0000-0000-0000-000000000002', '4e000000-0000-0000-0000-000000000001',
   '4e000000-0000-0000-0000-000000000001/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.png', 'image/png', 100, 10, 10, repeat('b', 64), 'Gerada', 'generated', '3e000000-0000-0000-0000-000000000001',
   'falso', 'modelo', 'o traidor é o barão', '{"width":1024}', '6e000000-0000-0000-0000-000000000001');
insert into storage.objects (bucket_id, name) select 'campaign-images', storage_path from public.campaign_images;

select ok((select relrowsecurity from pg_class where oid = 'public.campaign_images'::regclass), 'images have RLS');
select ok(not (select public from storage.buckets where id = 'campaign-images'), 'bucket is private');
select ok(not has_table_privilege('anon', 'public.campaign_images', 'select'), 'anon cannot read images');
select ok(not has_table_privilege('authenticated', 'public.campaign_images', 'insert'), 'clients cannot insert images');
select ok(not has_table_privilege('authenticated', 'public.campaign_images', 'delete'), 'clients cannot delete images');
select ok(not has_column_privilege('authenticated', 'public.campaign_images', 'prompt', 'update'), 'provenance cannot be edited');
select ok(not has_function_privilege('anon', 'public.list_shared_campaign_images(uuid)', 'execute'), 'anon cannot list shared images');
select throws_ok($$insert into public.campaign_images (campaign_id, storage_path, mime, bytes, width, height, sha256, title, origin)
  values ('4e000000-0000-0000-0000-000000000002', '4e000000-0000-0000-0000-000000000001/cccccccc-cccc-cccc-cccc-cccccccccccc.png', 'image/png', 1, 1, 1, repeat('c', 64), 'x', 'upload')$$,
  '23514', null, 'the path must sit in the campaign folder');
select throws_ok($$insert into public.campaign_images (campaign_id, storage_path, mime, bytes, width, height, sha256, title, origin)
  values ('4e000000-0000-0000-0000-000000000001', '4e000000-0000-0000-0000-000000000001/cccccccc-cccc-cccc-cccc-cccccccccccc.png', 'image/png', 1, 1, 1, repeat('c', 64), 'x', 'generated')$$,
  '23514', null, 'a generated image needs prompt, provider, model and operation');

set local role authenticated;
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000001', true);
select is((select count(*)::int from public.campaign_images), 2, 'owner sees every image');
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 2, 'owner reads every file');
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000002', true);
select is((select count(*)::int from public.campaign_images), 2, 'master sees every image');
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 2, 'master reads every file');
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000003', true);
select is((select count(*)::int from public.campaign_images), 0, 'player does not read provenance');
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 0, 'player reads no private file');
update public.campaign_images set shared = true;
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000001', true);
select is((select count(*)::int from public.campaign_images where shared), 0, 'player cannot share an image');
update public.campaign_images set shared = true where id = '5e000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000003', true);
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 1, 'player reads the shared file');
select is((select string_agg(title, ',') from public.list_shared_campaign_images('4e000000-0000-0000-0000-000000000001')), 'Gerada', 'player lists only shared images');
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000004', true);
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 1, 'guest reads the shared file');
select is((select count(*)::int from public.campaign_images), 0, 'guest does not read provenance');
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000005', true);
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 0, 'outsider reads nothing');
select is((select count(*)::int from public.list_shared_campaign_images('4e000000-0000-0000-0000-000000000001')), 0, 'outsider lists nothing');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('campaign-images', '4e000000-0000-0000-0000-000000000002/dddddddd-dddd-dddd-dddd-dddddddddddd.png')$$,
  '42501', null, 'no client uploads straight to the bucket');

-- Fundo de mapa: imagem privada aparece ao jogador só num mapa compartilhado sem névoa.
reset role;
insert into public.maps (id, campaign_id, name, created_by, document, background_image_id) values
  ('7e000000-0000-0000-0000-000000000001', '4e000000-0000-0000-0000-000000000001', 'Porão', '3e000000-0000-0000-0000-000000000001',
   '{"version":2,"width":1000,"height":1000,"background":"grass","grid":{"kind":"square","size":100,"visible":true},"structures":[],"pins":[]}',
   '5e000000-0000-0000-0000-000000000001');
select throws_ok($$insert into public.maps (campaign_id, name, created_by, document, background_image_id) values
  ('4e000000-0000-0000-0000-000000000002', 'x', '3e000000-0000-0000-0000-000000000005', '{}', '5e000000-0000-0000-0000-000000000001')$$,
  '23503', null, 'a map cannot use another campaign image');
set local role authenticated;
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000003', true);
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 1, 'unshared map keeps the background private');
reset role;
update public.maps set shared_with_players = true where id = '7e000000-0000-0000-0000-000000000001';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 2, 'player reads the background of a shared map');
select is((select public.get_player_map('7e000000-0000-0000-0000-000000000001') ->> 'background_path'),
  '4e000000-0000-0000-0000-000000000001/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png', 'player map carries the background');
reset role;
update public.maps set document = document || '{"fog":{"enabled":true,"regions":[]}}' where id = '7e000000-0000-0000-0000-000000000001';
set local role authenticated;
select is((select public.get_player_map('7e000000-0000-0000-0000-000000000001') ->> 'background_path'), null, 'fog hides the background');
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 1, 'fog blocks the file itself');
reset role;
update public.maps set document = (document - 'fog') || '{"fog":{"line_of_sight":true,"regions":[]}}' where id = '7e000000-0000-0000-0000-000000000001';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'campaign-images'), 1, 'line of sight blocks the file too');

-- Editar e usar não apagam a procedência; excluir a imagem solta o mapa.
select set_config('request.jwt.claim.sub', '3e000000-0000-0000-0000-000000000002', true);
update public.campaign_images set title = 'Outro título', license = 'CC0' where id = '5e000000-0000-0000-0000-000000000002';
select is((select concat_ws('|', origin, provider, model, prompt) from public.campaign_images where title = 'Outro título'),
  'generated|falso|modelo|o traidor é o barão', 'provenance survives edits');
reset role;
delete from public.campaign_images where id = '5e000000-0000-0000-0000-000000000001';
select is((select background_image_id from public.maps where id = '7e000000-0000-0000-0000-000000000001'), null, 'deleting the image clears the map');
select is((select name from public.maps where id = '7e000000-0000-0000-0000-000000000001'), 'Porão', 'the map itself stays');

select * from finish();
rollback;
