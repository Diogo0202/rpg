-- ATL-02: preferência de alerta de ruptura, por pessoa e por campanha. Só a própria pessoa lê e grava.
create table public.campaign_alert_preferences (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sound boolean not null default false,
  highlight boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create index campaign_alert_preferences_user_idx on public.campaign_alert_preferences(user_id);

create or replace function private.touch_campaign_alert_preferences()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if tg_op = 'UPDATE' and (new.campaign_id is distinct from old.campaign_id or new.user_id is distinct from old.user_id) then
    raise exception 'alert preference identity cannot change';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_campaign_alert_preferences() from public, anon, authenticated;
create trigger campaign_alert_preferences_touch
  before insert or update on public.campaign_alert_preferences
  for each row execute function private.touch_campaign_alert_preferences();

alter table public.campaign_alert_preferences enable row level security;
-- Quem sai da campanha deixa de ler e de gravar a própria linha.
create policy "members read own alert preferences" on public.campaign_alert_preferences
  for select to authenticated using (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy "members insert own alert preferences" on public.campaign_alert_preferences
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy "members update own alert preferences" on public.campaign_alert_preferences
  for update to authenticated using (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id))
  with check (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id));

revoke all on public.campaign_alert_preferences from public, anon, authenticated;
grant select, insert, update on public.campaign_alert_preferences to authenticated;
