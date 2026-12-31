-- SIS-09: encerrar a sala de voz.
--
-- A RPC confirma dono/mestre e reserva a sessão (status pending) antes de a API apagar o canal no
-- Discord, para que um segundo clique ou um pedido de criação não corram junto. A API apaga a linha
-- quando o Discord confirma a exclusão; em falha, marca failed e guarda o canal para nova tentativa.

create or replace function public.close_campaign_voice_session(p_campaign_id uuid)
returns table (channel_id text, closing boolean)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
#variable_conflict use_column
declare
  current_row public.campaign_voice_sessions%rowtype;
begin
  if auth.uid() is null or p_campaign_id is null or not private.can_manage_campaign(p_campaign_id) then
    raise exception 'only the campaign owner or a master closes the voice room' using errcode = '42501';
  end if;
  select * into current_row from public.campaign_voice_sessions v where v.campaign_id = p_campaign_id for update;
  if not found then
    return query select null::text, false;
    return;
  end if;
  if current_row.status = 'pending' and current_row.updated_at > now() - interval '2 minutes' then
    raise exception 'the voice room is busy' using errcode = 'PT409';
  end if;
  update public.campaign_voice_sessions v
     set status = 'pending', invite_url = null, expires_at = null, error = null,
         requested_by = auth.uid(), updated_at = now()
   where v.campaign_id = p_campaign_id;
  return query select current_row.channel_id, true;
end;
$$;
revoke all on function public.close_campaign_voice_session(uuid) from public, anon;
grant execute on function public.close_campaign_voice_session(uuid) to authenticated;
