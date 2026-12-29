-- FIC-12: o jogador vê as fichas dos jogadores da campanha e não vê as de quem mestra;
-- mestre e dono veem todas. O convidado lê como o jogador. O RLS de character_sheets
-- não muda, porque a linha inteira levaria os campos private.

-- A regra de quem mestra passa a aceitar qualquer conta. Só funções definer a chamam.
create or replace function private.user_manages_campaign(p_campaign uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, public as $$
  select exists (
    select 1 from public.campaigns c where c.id = p_campaign and c.owner_id = p_user
  ) or exists (
    select 1 from public.campaign_members cm
    where cm.campaign_id = p_campaign and cm.user_id = p_user and cm.role in ('owner', 'master')
  );
$$;
revoke all on function private.user_manages_campaign(uuid, uuid) from public, anon, authenticated;

create or replace function private.can_manage_campaign(target_campaign uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select private.user_manages_campaign(target_campaign, (select auth.uid()));
$$;

create or replace function private.party_sheet_visible(p_campaign uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, public, private as $$
  select private.is_campaign_member(p_campaign) and (
    p_owner = (select auth.uid())
    or private.can_manage_campaign(p_campaign)
    or not private.user_manages_campaign(p_campaign, p_owner)
  );
$$;
revoke all on function private.party_sheet_visible(uuid, uuid) from public, anon;
grant execute on function private.party_sheet_visible(uuid, uuid) to authenticated;

create or replace view public.party_status_public with (security_barrier = true) as
  select sheet.id, sheet.campaign_id, sheet.owner_id, sheet.template_id, sheet.name, sheet.version,
         sheet.updated_at, sheet.portrait_path,
         private.public_sheet_values(sheet.template_id, sheet.values) as values
    from public.character_sheets sheet
   where private.party_sheet_visible(sheet.campaign_id, sheet.owner_id);
comment on view public.party_status_public is
  'Fichas da mesa sem campos private: quem não mestra não vê as de quem mestra. Somente leitura.';
