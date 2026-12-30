-- INV-01: a nova ordem do inventário é gravada numa transação só.
-- A lista precisa conter todos os itens da ficha, cada um com a versão lida
-- pelo cliente; qualquer divergência recusa a ordem inteira.
-- Trava na mesma ordem de equip_character_item: primeiro a ficha, depois os itens.
create or replace function public.reorder_character_inventory(p_sheet_id uuid, p_items jsonb)
returns setof public.character_inventory
language plpgsql
security invoker
set search_path = pg_catalog, public, private, auth
as $$
declare
  sheet_campaign uuid;
  entry record;
  total integer;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  select campaign_id into sheet_campaign from public.character_sheets where id = p_sheet_id;
  if not found or not private.can_edit_character_inventory(p_sheet_id, sheet_campaign) then
    raise exception 'sheet access denied' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 1000
     or exists (select 1 from jsonb_array_elements(p_items) item
                 where jsonb_typeof(item) <> 'object'
                    or jsonb_typeof(item -> 'id') is distinct from 'string'
                    or jsonb_typeof(item -> 'version') is distinct from 'number'
                    or item ->> 'version' !~ '^[1-9][0-9]{0,8}$'
                    or item ->> 'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'items must be a list of {id, version}' using errcode = '22023';
  end if;
  if (select count(distinct lower(item ->> 'id')) from jsonb_array_elements(p_items) item) <> jsonb_array_length(p_items) then
    raise exception 'repeated item in the new order' using errcode = '22023';
  end if;

  perform 1 from public.character_sheets where id = p_sheet_id for update;
  perform 1 from public.character_inventory where sheet_id = p_sheet_id order by id for update;
  select count(*) into total from public.character_inventory where sheet_id = p_sheet_id;
  if total <> jsonb_array_length(p_items) or exists (
    select 1 from jsonb_array_elements(p_items) item
     where not exists (select 1 from public.character_inventory i
                        where i.sheet_id = p_sheet_id and i.id = (item ->> 'id')::uuid)
  ) then
    raise exception 'the new order must list every item of the sheet' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) item
      join public.character_inventory i on i.id = (item ->> 'id')::uuid
     where i.version <> (item ->> 'version')::integer
  ) then
    raise exception 'item version conflict' using errcode = '40001';
  end if;

  -- Só grava quem mudou de lugar, para não invalidar versões sem motivo.
  for entry in
    select (item ->> 'id')::uuid as id, (position - 1)::integer as sort_order
      from jsonb_array_elements(p_items) with ordinality as listed(item, position)
  loop
    update public.character_inventory set sort_order = entry.sort_order
     where id = entry.id and sort_order is distinct from entry.sort_order;
  end loop;
  return query select * from public.character_inventory where sheet_id = p_sheet_id order by sort_order, name;
end;
$$;
revoke all on function public.reorder_character_inventory(uuid, jsonb) from public, anon;
grant execute on function public.reorder_character_inventory(uuid, jsonb) to authenticated;
