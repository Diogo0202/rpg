-- /sync/changes entrega o registro com todas as chaves, inclusive as nulas.
begin;
select plan(4);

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
select ok((select change -> 'record' -> 'data' ? 'companion' from mudanca), 'item sem perfil mantém a chave companion');
select ok(not (select change ? 'tombstone' from mudanca), 'criação não leva tombstone');

delete from public.character_inventory where id = '5a000000-0000-4000-8000-000000000081';
select is((select array(select jsonb_object_keys(change) order by 1) from jsonb_array_elements(
    public.mobile_sync_changes('2a000000-0000-4000-8000-000000000081', 0, 500) -> 'changes') change
    where change ->> 'entity_id' = '5a000000-0000-4000-8000-000000000081' and change ->> 'action' = 'delete'),
  array['action','entity_id','entity_type','revision','tombstone','version'], 'exclusão leva tombstone e nenhum record');

select * from finish();
rollback;
