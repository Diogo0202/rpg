-- /sync/changes entrega as chaves nulas do registro, menos companion: o celular já
-- instalado recusa essa chave ao salvar o inventário, então ela só desce com perfil.
begin;
select plan(10);

insert into auth.users (id) values ('1a000000-0000-4000-8000-000000000081');
insert into public.campaigns (id, owner_id, name) values ('2a000000-0000-4000-8000-000000000081', '1a000000-0000-4000-8000-000000000081', 'Nulos');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3a000000-0000-4000-8000-000000000081', '2a000000-0000-4000-8000-000000000081', '1a000000-0000-4000-8000-000000000081', 'Comum', 'approved',
   '{"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null}]}');
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values) values
  ('4a000000-0000-4000-8000-000000000081', '2a000000-0000-4000-8000-000000000081', '3a000000-0000-4000-8000-000000000081', '1a000000-0000-4000-8000-000000000081', 'Lia', '{}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '1a000000-0000-4000-8000-000000000081', true);
insert into public.character_inventory (id, sheet_id, campaign_id, name, category) values
  ('5a000000-0000-4000-8000-000000000081', '4a000000-0000-4000-8000-000000000081', '2a000000-0000-4000-8000-000000000081', 'Corda', 'equipment');

create temporary table mudanca as select change from jsonb_array_elements(
  public.mobile_sync_changes('2a000000-0000-4000-8000-000000000081', 0, 500) -> 'changes') change
  where change ->> 'entity_id' = '5a000000-0000-4000-8000-000000000081';

select is((select count(*) from mudanca), 1::bigint, 'a criação aparece nas mudanças');
select ok(not (select change -> 'record' -> 'data' ? 'companion' from mudanca), 'item sem perfil desce sem a chave companion');
select ok(not (select change ? 'tombstone' from mudanca), 'criação não leva tombstone');

insert into public.campaign_sessions (id, campaign_id, sequence, title) values
  ('6a000000-0000-4000-8000-000000000081', '2a000000-0000-4000-8000-000000000081', 1, 'Zero');
select ok((select change -> 'record' -> 'data' ? 'played_on' from jsonb_array_elements(
    public.mobile_sync_changes('2a000000-0000-4000-8000-000000000081', 0, 500) -> 'changes') change
    where change ->> 'entity_id' = '6a000000-0000-4000-8000-000000000081'), 'os demais campos nulos continuam no registro');

-- Celular antigo edita um item que ganhou perfil na web: o pacote não leva companion.
insert into public.character_inventory (id, sheet_id, campaign_id, name, category, companion) values
  ('5a000000-0000-4000-8000-000000000082', '4a000000-0000-4000-8000-000000000081', '2a000000-0000-4000-8000-000000000081', 'Lobo', 'animal', '{"species":"Canino"}');
create temporary table envio as select public.mobile_sync_push('2a000000-0000-4000-8000-000000000081', '7a000000-0000-4000-8000-000000000081',
  jsonb_build_array(jsonb_build_object('operation_id', '8a000000-0000-4000-8000-000000000081', 'entity_type', 'character_inventory',
    'entity_id', '5a000000-0000-4000-8000-000000000082', 'action', 'update',
    'base_version', (select sync_version from public.character_inventory where id = '5a000000-0000-4000-8000-000000000082'),
    'depends_on', '[]'::jsonb,
    'changes', '[{"path":["quantity"],"before":{"exists":true,"value":1},"after":{"exists":true,"value":2}}]'::jsonb))) -> 'results' -> 0 as result;
select is((select result ->> 'status' from envio), 'applied', 'a edição sem companion é aceita');
select is((select companion ->> 'species' from public.character_inventory where id = '5a000000-0000-4000-8000-000000000082'), 'Canino', 'e o perfil continua no banco');
select is((select result #>> '{record,data,companion,species}' from envio), 'Canino', 'item com perfil leva a chave');
select ok(not (private.mobile_sync_record_dto('character_inventory', '{"id":"a","companion":null}') -> 'data' ? 'companion'),
  'push, snapshot e conflito usam o mesmo registro sem a chave nula');
select ok(private.mobile_sync_record_dto('character_sheets', '{"id":"a","effects":null}') -> 'data' ? 'effects',
  'a omissão vale só para o inventário');

delete from public.character_inventory where id = '5a000000-0000-4000-8000-000000000081';
select is((select array(select jsonb_object_keys(change) order by 1) from jsonb_array_elements(
    public.mobile_sync_changes('2a000000-0000-4000-8000-000000000081', 0, 500) -> 'changes') change
    where change ->> 'entity_id' = '5a000000-0000-4000-8000-000000000081' and change ->> 'action' = 'delete'),
  array['action','entity_id','entity_type','revision','tombstone','version'], 'exclusão leva tombstone e nenhum record');

select * from finish();
rollback;
