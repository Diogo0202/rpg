begin;
select plan(48);

insert into auth.users (id, aud, role, email) values
  ('15000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'share-owner@example.test'),
  ('15000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'share-master@example.test'),
  ('15000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'share-other@example.test'),
  ('15000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'share-guest@example.test'),
  ('15000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'share-outsider@example.test');
insert into public.campaigns (id, owner_id, name)
values ('25000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000002', 'Share Campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('25000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000001', 'player'),
  ('25000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000003', 'player'),
  ('25000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000004', 'guest');
insert into public.system_templates (id, campaign_id, owner_id, name, status, version, schema)
values ('35000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001',
  '15000000-0000-0000-0000-000000000002', 'Share Template', 'approved', 2,
  '{"name":"Share Template","version":2,"system_key":null,"fields":[
    {"id":"nome","label":"Nome","kind":"text","required":true,"options":[],"expression":null,"character_name":true,"creation_step":"Identidade"},
    {"id":"forca","label":"Força","kind":"number","required":false,"options":[],"expression":null,"min":0,"max":10},
    {"id":"dobro","label":"Dobro","kind":"formula","required":false,"options":[],"expression":"forca * 2"},
    {"id":"oculto","label":"Segredos","kind":"text","required":false,"options":[],"expression":null,"private":true},
    {"id":"faccao","label":"Facção","kind":"select","required":false,"options":["Norte","Sul"],"expression":null,"private":true},
    {"id":"posto","label":"Posto","kind":"select","required":false,"options":[],"expression":null,
      "depends_on":{"field_id":"faccao","cases":[{"equals":"Norte","options":["Batedor"]}]}},
    {"id":"reserva","label":"Reserva","kind":"number","required":false,"options":[],"expression":null,"private":true},
    {"id":"fo","label":"Fo","kind":"number","required":false,"options":[],"expression":null,"private":true},
    {"id":"forca_total","label":"Total","kind":"number","required":false,"options":[],"expression":null,"private":true},
    {"id":"soma_oculta","label":"Soma","kind":"formula","required":false,"options":[],"expression":"forca + reserva"},
    {"id":"cascata","label":"Cascata","kind":"formula","required":false,"options":[],"expression":"soma_oculta * 2"}
  ]}'::jsonb);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values, effects) values
  ('45000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000001',
   '15000000-0000-0000-0000-000000000001', 'Shared Hero',
   '{"nome":"Shared Hero","forca":4,"oculto":"segredo-do-jogador","faccao":"Norte","posto":"Batedor","reserva":7,"fo":1,"forca_total":9}'::jsonb,
   '[{"id":"e1","label":"Ferido","delta":-2,"enabled":true,"applies_to_tags":[],"exempt_tags":[],"remaining_scenes":null,"source_note":"nota-de-origem"}]'::jsonb),
  ('45000000-0000-0000-0000-000000000002', '25000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000001',
   '15000000-0000-0000-0000-000000000002', 'Master Sheet', '{"nome":"Master Sheet"}'::jsonb, '[]'::jsonb);
insert into public.character_inventory (sheet_id, campaign_id, name, category, quantity, notes, acquired, sort_order) values
  ('45000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001', 'Faca', 'weapon', 1, 'observacao-da-faca', true, 1),
  ('45000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001', 'Corda', 'equipment', 2, '', true, 0);
insert into public.character_inventory (sheet_id, campaign_id, name, category, quantity, notes, acquired, sort_order, companion) values
  ('45000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001', 'Corvo', 'animal', 1, 'observacao-do-corvo', true, 2,
   '{"species":"Ave","health":3,"damage_taken":1}'::jsonb);
insert into public.character_sheet_secrets (sheet_id, campaign_id, notes) values
  ('45000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001', 'segredo-do-narrador');

create temp table links (label text primary key, id uuid, token text);
grant all on links to authenticated, anon;

-- Grants.
select ok(not has_table_privilege('anon', 'public.sheet_share_links', 'select,insert,update,delete'), 'anon has no table access');
select ok(not has_table_privilege('authenticated', 'public.sheet_share_links', 'select,insert,update,delete'), 'authenticated has no table access');
select ok((select relrowsecurity from pg_class where oid = 'public.sheet_share_links'::regclass), 'share links have RLS');
select ok(has_function_privilege('anon', 'public.get_shared_sheet(text)', 'execute'), 'anon reads a shared sheet');
select ok(not has_function_privilege('anon', 'public.create_sheet_share_link(uuid,integer)', 'execute'), 'anon cannot create links');
select ok(not has_function_privilege('anon', 'public.list_sheet_share_links(uuid)', 'execute'), 'anon cannot list links');
select ok(not has_function_privilege('anon', 'public.revoke_sheet_share_link(uuid)', 'execute'), 'anon cannot revoke links');

-- Who may create.
set local role authenticated;
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000003', true);
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 24)$$, '42501', null, 'another player cannot create');
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000004', true);
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 24)$$, '42501', null, 'a guest cannot create');
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000005', true);
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 24)$$, '42501', null, 'an outsider cannot create');
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000001', true);
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000002', 24)$$, '42501', null, 'a player cannot share the master sheet');
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 0)$$, '22023', null, 'less than one hour is refused');
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 721)$$, '22023', null, 'more than 30 days is refused');
insert into links select 'owner', (result->>'id')::uuid, result->>'token'
  from (select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 1) as result) as created;
select matches((select token from links where label = 'owner'), '^[A-Za-z0-9_-]{43}$', 'the token is 32 random bytes in base64url');
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000002', true);
insert into links select 'master', (result->>'id')::uuid, result->>'token'
  from (select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 720) as result) as created;
select is((select count(*)::integer from public.list_sheet_share_links('45000000-0000-0000-0000-000000000001')), 2, 'the master lists both links');
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000003', true);
select throws_ok($$select * from public.list_sheet_share_links('45000000-0000-0000-0000-000000000001')$$, '42501', null, 'another player cannot list');
select throws_ok($$select public.revoke_sheet_share_link((select id from links where label = 'owner'))$$, '42501', null, 'another player cannot revoke');

reset role;
select is((select token_hash from public.sheet_share_links where id = (select id from links where label = 'owner')),
  sha256(convert_to((select token from links where label = 'owner'), 'UTF8')), 'only the sha256 of the token is stored');
select ok(not exists (select 1 from public.sheet_share_links l, links where to_jsonb(l)::text like '%' || links.token || '%'), 'no column holds a token');

-- Anonymous reading.
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
create temp table shared as select public.get_shared_sheet((select token from links where label = 'owner')) as body;
select is((select body ->> 'name' from shared), 'Shared Hero', 'the visitor reads the sheet');
select is((select body -> 'values' from shared), '{"nome":"Shared Hero","forca":4}'::jsonb,
  'private fields and fields that depend on them are removed from values');
select is((select array_agg(field ->> 'id' order by field ->> 'id') from shared, jsonb_array_elements(body -> 'template' -> 'fields') field),
  array['dobro','forca','nome'], 'private fields, and formulas that cite a hidden field, leave the template; a formula of public fields stays');
select ok((select body::text !~* 'segredo|oculto|faccao|reserva|forca_total|soma_oculta|cascata|"fo"|Batedor|Norte|nota-de-origem|creation_step|example\.test|15000000-|25000000-|35000000-|45000000-' from shared),
  'no secret, id, e-mail or origin note leaks');
select is((select array_agg(key order by key) from shared, jsonb_object_keys(body) key),
  array['effects','format','format_version','inventory','name','template','values'], 'the sheet has the backup v1 keys only');
select is((select array_agg(item ->> 'name' order by ordinality) from shared, jsonb_array_elements(body -> 'inventory') with ordinality items(item, ordinality)),
  array['Corda','Faca','Corvo'], 'inventory follows sort order');
select is((select array_agg(key order by key) from shared, jsonb_object_keys(body -> 'inventory' -> 0) key),
  array['acquired','category','damage_bonus','damage_type','equipped','name','notes','protection','quantity','resource_cost','sort_order'],
  'an inventory item carries the listed columns only, never the whole row, and no companion when there is none');
select is((select body -> 'inventory' -> 2 -> 'companion' from shared), '{"species":"Ave","health":3,"damage_taken":1}'::jsonb,
  'an item with a companion profile carries it');
select ok((select body::text !~* 'observacao-d' from shared), 'item notes appear nowhere in the body, with or without a companion');
select is((select array_agg(item -> 'notes') from shared, jsonb_array_elements(body -> 'inventory') item),
  array['""', '""', '""']::jsonb[], 'every item keeps the notes key with an empty text');
select is(public.get_shared_sheet('curto'), null::jsonb, 'malformed token gets null');
select is(public.get_shared_sheet(null), null::jsonb, 'missing token gets null');
select is(public.get_shared_sheet(repeat('A', 43)), null::jsonb, 'unknown token gets null');

reset role;
select is((select access_count::integer from public.sheet_share_links where id = (select id from links where label = 'owner')), 1,
  'only successful reads are counted');
select ok((select last_access_at is not null from public.sheet_share_links where id = (select id from links where label = 'owner')), 'last access is recorded');

-- Expired, revoked and creator without access: same null.
update public.sheet_share_links set expires_at = now() - interval '1 second' where id = (select id from links where label = 'owner');
set local role anon;
select is(public.get_shared_sheet((select token from links where label = 'owner')), null::jsonb, 'expired link gets null');
reset role;
update public.sheet_share_links set expires_at = now() + interval '1 hour' where id = (select id from links where label = 'owner');
set local role authenticated;
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000001', true);
select lives_ok($$select public.revoke_sheet_share_link((select id from links where label = 'master'))$$, 'the owner revokes the master link');
select is((select count(*)::integer from public.list_sheet_share_links('45000000-0000-0000-0000-000000000001')), 1, 'revoked links leave the list');
set local role anon;
select is(public.get_shared_sheet((select token from links where label = 'master')), null::jsonb, 'revoked link gets null');
reset role;
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000002', true);
update public.campaign_members set role = 'guest' where user_id = '15000000-0000-0000-0000-000000000001';
set local role anon;
select is(public.get_shared_sheet((select token from links where label = 'owner')), null::jsonb, 'a creator who lost access keeps no live link');
reset role;
update public.campaign_members set role = 'player' where user_id = '15000000-0000-0000-0000-000000000001';

-- At most 10 active links per sheet.
set local role authenticated;
select set_config('request.jwt.claim.sub', '15000000-0000-0000-0000-000000000001', true);
select lives_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 2) from generate_series(1, 9)$$, 'ten links are allowed');
select throws_ok($$select public.create_sheet_share_link('45000000-0000-0000-0000-000000000001', 2)$$, '54000', null, 'the eleventh is refused');

reset role;
delete from public.character_sheets where id = '45000000-0000-0000-0000-000000000001';
select is((select count(*)::integer from public.sheet_share_links where sheet_id = '45000000-0000-0000-0000-000000000001'), 0, 'links go away with the sheet');

-- Modelo do marketplace traz depends_on nulo, e o backup v1 só aceita objeto ou ausência.
select is(private.shared_template_fields('[{"id":"nome","label":"Nome","kind":"text","depends_on":null}]'::jsonb) -> 0 ? 'depends_on', false,
  'a null dependency leaves the public template');
select is(private.shared_template_fields('[{"id":"a_um","label":"A","kind":"select","options":["x"]},{"id":"b_dois","label":"B","kind":"select","depends_on":{"field_id":"a_um","cases":[]}}]'::jsonb) -> 1 -> 'depends_on' ->> 'field_id', 'a_um',
  'a real dependency stays');

-- Nome da ficha: o campo que recebe o nome, quando escondido, não vaza pelo link.
create function pg_temp.shared_name(p_case integer, p_fields jsonb) returns text language plpgsql as $$
declare
  v_template uuid := ('36000000-0000-0000-0000-' || lpad(p_case::text, 12, '0'))::uuid;
  v_sheet uuid := ('46000000-0000-0000-0000-' || lpad(p_case::text, 12, '0'))::uuid;
  v_token text := rpad('nome' || p_case, 43, 'x');
begin
  insert into public.system_templates (id, campaign_id, owner_id, name, status, version, schema)
  values (v_template, '25000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000002', 'Nome ' || p_case, 'approved', 1,
    jsonb_build_object('name', 'Nome ' || p_case, 'version', 1, 'fields', p_fields));
  insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
  values (v_sheet, '25000000-0000-0000-0000-000000000001', v_template, '15000000-0000-0000-0000-000000000001', 'Nome Verdadeiro', '{}');
  insert into public.sheet_share_links (token_hash, sheet_id, campaign_id, created_by, expires_at)
  values (sha256(convert_to(v_token, 'UTF8')), v_sheet, '25000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000001', now() + interval '1 hour');
  return public.get_shared_sheet(v_token) ->> 'name';
end;
$$;
select is(pg_temp.shared_name(1, '[{"id":"alcunha","label":"Alcunha","kind":"text","required":false,"options":[],"expression":null,"character_name":true,"private":true}]'),
  'Ficha compartilhada', 'a private character_name field hides the sheet name');
select is(pg_temp.shared_name(2, '[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null,"private":true}]'),
  'Ficha compartilhada', 'a private "nome" field hides the sheet name when no field is marked');
select is(pg_temp.shared_name(3, '[{"id":"casa","label":"Casa","kind":"select","required":false,"options":["a"],"expression":null,"private":true},
  {"id":"titulo","label":"Título","kind":"select","required":false,"options":[],"expression":null,"character_name":true,"depends_on":{"field_id":"casa","cases":[{"equals":"a","options":["b"]}]}}]'),
  'Ficha compartilhada', 'a name field hidden by dependency hides the sheet name');
select is(pg_temp.shared_name(4, '[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null,"private":true},
  {"id":"alcunha","label":"Alcunha","kind":"text","required":false,"options":[],"expression":null,"character_name":true}]'),
  'Nome Verdadeiro', 'the marked field wins over a private "nome"');

select * from finish();
rollback;
