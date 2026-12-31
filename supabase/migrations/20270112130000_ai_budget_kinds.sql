-- Orçamento mensal separado: US$ 15 para a IA de texto (tutor e assistência) e US$ 15 para imagens.
-- Um tipo não consome o saldo do outro. As colunas que já existiam passam a ser as do texto, então o
-- gasto do mês corrente conta como texto. As concessões simultâneas e o limite de pedidos por
-- pessoa continuam compartilhados.

create or replace function private.ai_budget_cap(p_kind text)
returns bigint language sql immutable set search_path = pg_catalog as $$
  select case p_kind when 'text' then 15000000::bigint when 'image' then 15000000::bigint end;
$$;
revoke all on function private.ai_budget_cap(text) from public, anon, authenticated;

alter table public.ai_budget_state
  add column image_reserved_micro bigint not null default 0 check (image_reserved_micro >= 0),
  add column image_spent_micro bigint not null default 0 check (image_spent_micro >= 0);
alter table public.ai_budget_operations
  add column kind text not null default 'text' check (kind in ('text', 'image'));

-- Ajusta o saldo do tipo da operação, só no mês em que ela foi reservada.
create or replace function private.ai_budget_move(p_kind text, p_month date, p_reserved bigint, p_spent bigint)
returns void language sql security definer set search_path = pg_catalog, public as $$
  update public.ai_budget_state set
    reserved_micro = greatest(0, reserved_micro + case when p_kind = 'text' then p_reserved else 0 end),
    spent_micro = spent_micro + case when p_kind = 'text' then p_spent else 0 end,
    image_reserved_micro = greatest(0, image_reserved_micro + case when p_kind = 'image' then p_reserved else 0 end),
    image_spent_micro = image_spent_micro + case when p_kind = 'image' then p_spent else 0 end
  where singleton and month_start = p_month;
$$;
revoke all on function private.ai_budget_move(text, date, bigint, bigint) from public, anon, authenticated;

-- A assinatura de quatro argumentos deixa de existir, mas a chamada antiga continua valendo: o quinto
-- argumento tem valor padrão, e sem ele o pedido é de texto.
drop function public.ai_budget_reserve(uuid, uuid, uuid, bigint);
create function public.ai_budget_reserve(p_campaign_id uuid, p_user_id uuid, p_operation_id uuid, p_reserve_micro bigint, p_kind text default 'text')
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, auth as $$
declare s public.ai_budget_state%rowtype; t timestamptz := now(); m date; cap bigint := private.ai_budget_cap(p_kind);
begin
  if cap is null then return jsonb_build_object('admitted', false, 'reason', 'kind'); end if;
  if p_reserve_micro is null or p_reserve_micro <= 0 or p_reserve_micro > cap then return jsonb_build_object('admitted', false, 'reason', 'budget'); end if;
  if not exists (select 1 from public.campaigns where id = p_campaign_id) or not exists (select 1 from auth.users where id = p_user_id) then
    return jsonb_build_object('admitted', false, 'reason', 'scope');
  end if;
  select * into s from public.ai_budget_state where singleton for update;
  m := date_trunc('month', t at time zone 'America/Sao_Paulo')::date;
  if s.month_start <> m then
    update public.ai_budget_state set month_start = m, reserved_micro = 0, spent_micro = 0, image_reserved_micro = 0, image_spent_micro = 0
     where singleton returning * into s;
  end if;
  if exists (select 1 from public.ai_budget_operations where operation_id = p_operation_id) then return jsonb_build_object('admitted', false, 'reason', 'duplicate'); end if;
  if (select count(*) from public.ai_budget_operations where status in ('reserved', 'dispatched') and lease_until > t) >= 2
     or (select count(*) from public.ai_budget_operations where status in ('reserved', 'dispatched') and lease_until > t and campaign_id = p_campaign_id) >= 1
  then return jsonb_build_object('admitted', false, 'reason', 'busy'); end if;
  if (select count(*) from public.ai_budget_rate_events where user_id = p_user_id and created_at > t - interval '60 seconds') >= 2 then
    return jsonb_build_object('admitted', false, 'reason', 'rate');
  end if;
  if (case p_kind when 'text' then s.reserved_micro + s.spent_micro else s.image_reserved_micro + s.image_spent_micro end) + p_reserve_micro > cap then
    return jsonb_build_object('admitted', false, 'reason', 'budget');
  end if;
  insert into public.ai_budget_operations (operation_id, campaign_id, user_id, reserve_micro, month_start, actual_micro, input_tokens, output_tokens, status, lease_until, created_at, updated_at, kind)
    values (p_operation_id, p_campaign_id, p_user_id, p_reserve_micro, m, null, null, null, 'reserved', t + interval '120 seconds', t, t, p_kind);
  insert into public.ai_budget_rate_events values (p_operation_id, p_campaign_id, p_user_id, t);
  perform private.ai_budget_move(p_kind, m, p_reserve_micro, 0);
  return jsonb_build_object('admitted', true, 'reason', 'ok');
end $$;
revoke all on function public.ai_budget_reserve(uuid, uuid, uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.ai_budget_reserve(uuid, uuid, uuid, bigint, text) to service_role;

-- No texto o custo nunca passa da reserva. Na imagem o provedor cobra o raciocínio sem teto, então o
-- consumo informado é registrado inteiro, mesmo acima da reserva: o mês fecha com o gasto real.
create or replace function public.ai_budget_settle(p_operation_id uuid, p_actual_micro bigint, p_input_tokens integer, p_output_tokens integer)
returns boolean language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare op public.ai_budget_operations%rowtype;
begin
  perform 1 from public.ai_budget_state where singleton for update;
  select * into op from public.ai_budget_operations where operation_id = p_operation_id for update;
  if not found or op.status not in ('dispatched', 'uncertain') or p_actual_micro is null or p_actual_micro < 0
     or (p_actual_micro > op.reserve_micro and (op.kind <> 'image' or p_actual_micro > private.ai_budget_cap(op.kind)))
     or p_input_tokens is null or p_input_tokens < 0 or p_output_tokens is null or p_output_tokens < 0 then
    return false;
  end if;
  perform private.ai_budget_move(op.kind, op.month_start, -op.reserve_micro, p_actual_micro);
  update public.ai_budget_operations set actual_micro = p_actual_micro, input_tokens = p_input_tokens, output_tokens = p_output_tokens, status = 'settled', updated_at = now()
   where operation_id = p_operation_id;
  return true;
end $$;

create or replace function public.ai_budget_cancel(p_operation_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare op public.ai_budget_operations%rowtype;
begin
  perform 1 from public.ai_budget_state where singleton for update;
  select * into op from public.ai_budget_operations where operation_id = p_operation_id for update;
  if not found or op.status <> 'reserved' then return false; end if;
  perform private.ai_budget_move(op.kind, op.month_start, -op.reserve_micro, 0);
  update public.ai_budget_operations set status = 'cancelled', updated_at = now() where operation_id = p_operation_id;
  return true;
end $$;

create or replace function public.ai_recover_stale(p_campaign_id uuid)
returns integer language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare op public.ai_budget_operations%rowtype; affected integer;
begin
  perform 1 from public.ai_budget_state where singleton for update;
  for op in select * from public.ai_budget_operations where campaign_id = p_campaign_id and status in ('reserved', 'dispatched') and lease_until <= now() for update loop
    if op.status = 'reserved' then
      perform private.ai_budget_move(op.kind, op.month_start, -op.reserve_micro, 0);
      update public.ai_budget_operations set status = 'cancelled', updated_at = now() where operation_id = op.operation_id;
    else
      update public.ai_budget_operations set status = 'uncertain', updated_at = now() where operation_id = op.operation_id;
    end if;
  end loop;
  update public.ai_requests set status = 'failed' where campaign_id = p_campaign_id and status = 'generating' and updated_at < now() - interval '120 seconds';
  get diagnostics affected = row_count; return affected;
end $$;

notify pgrst, 'reload schema';
