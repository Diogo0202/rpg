-- COF-08 + INV-05: o link de leitura leva o perfil de animal, montaria e veículo.
-- A coluna nasce em 20270114112000. O perfil só sai quando o item tem um.
-- A observação do item é texto livre da mesa e nunca sai no link. A chave fica,
-- vazia, porque o validador do backup v1 exige texto.
create or replace function private.shared_inventory_item(item public.character_inventory)
returns jsonb
language sql
stable
set search_path = pg_catalog
as $$
  select jsonb_build_object(
      'name', item.name, 'category', item.category, 'quantity', item.quantity,
      'resource_cost', item.resource_cost, 'damage_bonus', item.damage_bonus, 'damage_type', item.damage_type,
      'protection', item.protection, 'notes', '', 'acquired', item.acquired,
      'equipped', item.equipped, 'sort_order', item.sort_order)
    || case when item.custom_values = '{}'::jsonb then '{}'::jsonb
            else jsonb_build_object('custom_values', item.custom_values) end
    || case when item.companion is null then '{}'::jsonb
            else jsonb_build_object('companion', item.companion) end;
$$;
