-- INV-02: concluir uma aquisição pendente, com pagamento opcional.
-- O campo de dinheiro vem do system_key do modelo aprovado, nunca do cliente.
-- Nos sistemas de Recursos não há saldo e o pagamento é recusado.

-- Compras podem passar do teto de 1000 dos ajustes comuns (moedas vão a 999999).
alter table public.character_sheet_events drop constraint character_sheet_events_delta_check;
alter table public.character_sheet_events add constraint character_sheet_events_delta_check
  check (delta <> 0 and (abs(delta) <= 1000 or (kind = 'purchase' and abs(delta) <= 999999)));
alter table public.character_sheet_events drop constraint character_sheet_events_kind_check;
alter table public.character_sheet_events add constraint character_sheet_events_kind_check
  check (kind in ('adjust', 'experience', 'meta_currency', 'damage', 'purchase'));
alter table public.character_sheet_events add column item_id uuid;

create or replace function private.money_field(p_schema jsonb)
returns text language sql immutable set search_path = pg_catalog as $$
  select case p_schema ->> 'system_key'
    when 'shadowlords' then 'moedas'
    when 'mork-borg' then 'prata'
    when 'one-ring' then 'tesouro'
  end;
$$;
revoke all on function private.money_field(jsonb) from public, anon;
grant execute on function private.money_field(jsonb) to authenticated;

create or replace function private.record_sheet_purchase_event(
  p_sheet_id uuid, p_operation_id uuid, p_item_id uuid, p_field_id text,
  p_delta integer, p_before numeric, p_after numeric, p_reason text
)
returns public.character_sheet_events
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  sheet public.character_sheets;
  result public.character_sheet_events;
begin
  select * into sheet from public.character_sheets where id = p_sheet_id and updated_at = now();
  if not found or auth.uid() is null or not private.can_edit_character_inventory(sheet.id, sheet.campaign_id) then
    raise exception 'events can only be recorded with a sheet write' using errcode = '42501';
  end if;
  if exists (select 1 from public.character_sheet_events existing
              where existing.sheet_id = p_sheet_id and existing.sheet_version = sheet.version) then
    raise exception 'sheet version already has an event' using errcode = '23505';
  end if;
  insert into public.character_sheet_events
    (sheet_id, campaign_id, actor_id, kind, field_id, delta, value_before, value_after, sheet_version, reason, operation_id, item_id)
  values
    (sheet.id, sheet.campaign_id, auth.uid(), 'purchase', p_field_id, p_delta, p_before, p_after, sheet.version, p_reason, p_operation_id, p_item_id)
  returning * into result;
  return result;
end;
$$;
revoke all on function private.record_sheet_purchase_event(uuid, uuid, uuid, text, integer, numeric, numeric, text) from public, anon;
grant execute on function private.record_sheet_purchase_event(uuid, uuid, uuid, text, integer, numeric, numeric, text) to authenticated;

create or replace function public.acquire_character_item(
  p_item_id uuid, p_expected_version integer, p_amount integer default 0, p_operation_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private, auth
as $$
declare
  target public.character_inventory;
  result public.character_inventory;
  sheet public.character_sheets;
  template_schema jsonb;
  money text;
  amount integer := coalesce(p_amount, 0);
  before_value numeric;
  prior public.character_sheet_events;
  event public.character_sheet_events;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  if amount < 0 or amount > 999999 then
    raise exception 'amount must be between 0 and 999999' using errcode = '22023';
  end if;
  if amount > 0 and p_operation_id is null then
    raise exception 'a payment needs an operation ID' using errcode = '22023';
  end if;
  select * into target from public.character_inventory where id = p_item_id;
  if not found or not private.can_edit_character_inventory(target.sheet_id, target.campaign_id) then
    raise exception 'item access denied' using errcode = '42501';
  end if;
  -- Mesma ordem de travas de equip_character_item: ficha e depois item.
  select * into sheet from public.character_sheets where id = target.sheet_id for update;
  if not found then raise exception 'sheet not found or not writable' using errcode = '42501'; end if;

  if p_operation_id is not null then
    select * into prior from public.character_sheet_events
     where sheet_id = sheet.id and campaign_id = sheet.campaign_id and actor_id = auth.uid()
       and operation_id = p_operation_id;
    if found then
      if prior.kind <> 'purchase' or prior.item_id is distinct from p_item_id or prior.delta <> -amount then
        raise exception 'operation ID was already used for another adjustment' using errcode = '23505';
      end if;
      select * into result from public.character_inventory where id = p_item_id;
      return jsonb_build_object('item', to_jsonb(result), 'sheet', to_jsonb(sheet), 'event', to_jsonb(prior), 'replayed', true);
    end if;
  end if;

  select * into target from public.character_inventory where id = p_item_id for update;
  if not found or target.version is distinct from p_expected_version then
    raise exception 'item version conflict' using errcode = '40001';
  end if;
  if target.acquired then raise exception 'item was already acquired' using errcode = '22023'; end if;

  if amount > 0 then
    select schema into template_schema from public.system_templates
     where id = sheet.template_id and campaign_id = sheet.campaign_id and status = 'approved';
    money := private.money_field(template_schema);
    if money is null or not exists (
      select 1 from jsonb_array_elements(coalesce(template_schema -> 'fields', '[]'::jsonb)) as fields(field)
       where field ->> 'id' = money and field ->> 'kind' = 'number'
    ) then
      raise exception 'this system has no money to spend' using errcode = '22023';
    end if;
    if sheet.values ? money and jsonb_typeof(sheet.values -> money) <> 'number' then
      raise exception 'money field does not hold a number' using errcode = '22023';
    end if;
    before_value := coalesce((sheet.values ->> money)::numeric, 0);
    if before_value < amount then
      raise exception 'insufficient funds' using errcode = '23514';
    end if;
    perform set_config('rpg.atomic_adjustment', 'on', true);
    update public.character_sheets
       set values = jsonb_set(values, array[money], to_jsonb(before_value - amount))
     where id = sheet.id
    returning * into sheet;
    perform set_config('rpg.atomic_adjustment', 'off', true);
    if not found then raise exception 'sheet not found or not writable' using errcode = '42501'; end if;
    event := private.record_sheet_purchase_event(sheet.id, p_operation_id, target.id, money, -amount,
      before_value, before_value - amount, left(format('Compra: %s', target.name), 200));
  end if;

  update public.character_inventory set acquired = true where id = target.id returning * into result;
  if not found then raise exception 'item access denied' using errcode = '42501'; end if;
  return jsonb_build_object('item', to_jsonb(result), 'sheet', to_jsonb(sheet),
    'event', case when event.id is null then null else to_jsonb(event) end, 'replayed', false);
end;
$$;
revoke all on function public.acquire_character_item(uuid, integer, integer, uuid) from public, anon;
grant execute on function public.acquire_character_item(uuid, integer, integer, uuid) to authenticated;

-- As listas de compras mandam itens ao inventário como pendentes. A marca
-- sent_at impede que um segundo clique duplique o que já foi enviado.
alter table public.character_shopping_list_items add column sent_at timestamptz;

create or replace function public.send_shopping_list_to_inventory(p_list_id uuid)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public, private, auth
as $$
declare
  list public.character_shopping_lists;
  entry public.character_shopping_list_items;
  next_order integer;
  sent integer := 0;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  select * into list from public.character_shopping_lists where id = p_list_id;
  if not found or not private.can_write_shopping_list(p_list_id) then
    raise exception 'shopping list access denied' using errcode = '42501';
  end if;
  -- Ficha primeiro: serializa o envio com equipar, reordenar e adquirir.
  perform 1 from public.character_sheets where id = list.sheet_id for update;
  perform 1 from public.character_shopping_lists where id = p_list_id for update;
  select coalesce(max(sort_order) + 1, 0) into next_order
    from public.character_inventory where sheet_id = list.sheet_id;
  -- Sem posição livre até 9999: renumera na ordem em que a tela lista (posição e nome).
  if next_order + (select count(*) from public.character_shopping_list_items
                    where list_id = p_list_id and sent_at is null) - 1 > 9999 then
    update public.character_inventory item set sort_order = ranked.position
      from (select id, row_number() over (order by sort_order, name, id) - 1 as position
              from public.character_inventory where sheet_id = list.sheet_id) as ranked
     where item.id = ranked.id and item.sort_order is distinct from ranked.position;
    select count(*) into next_order from public.character_inventory where sheet_id = list.sheet_id;
  end if;
  for entry in
    select * from public.character_shopping_list_items
     where list_id = p_list_id and sent_at is null
     order by sort_order, created_at, id
     for update
  loop
    insert into public.character_inventory
      (sheet_id, campaign_id, name, category, quantity, resource_cost, notes, acquired, sort_order)
    values
      (list.sheet_id, list.campaign_id, entry.name, entry.category, entry.quantity, entry.resource_cost,
       entry.notes, false, next_order + sent);
    update public.character_shopping_list_items set sent_at = now() where id = entry.id;
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;
revoke all on function public.send_shopping_list_to_inventory(uuid) from public, anon;
grant execute on function public.send_shopping_list_to_inventory(uuid) to authenticated;
