-- auth.users.email é varchar(255). A função declara email text, e o Postgres
-- recusa o RETURN QUERY com "structure of query does not match function result
-- type", o que quebrava a lista de participantes. O cast explícito resolve sem
-- mudar a assinatura nem os grants.
create or replace function public.list_campaign_members(p_campaign_id uuid)
returns table (user_id uuid, role public.campaign_role, display_name text, email text, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  manager boolean;
begin
  if auth.uid() is null or not private.is_campaign_member(p_campaign_id) then
    raise exception 'campaign access denied' using errcode = '42501';
  end if;
  manager := private.can_manage_campaign(p_campaign_id);
  return query
    select c.owner_id, 'owner'::public.campaign_role, p.display_name,
           case when manager then u.email::text else null end, c.created_at
      from public.campaigns c
      left join public.profiles p on p.id = c.owner_id
      left join auth.users u on u.id = c.owner_id
     where c.id = p_campaign_id
    union all
    select m.user_id, m.role, p.display_name,
           case when manager then u.email::text else null end, m.created_at
      from public.campaign_members m
      left join public.profiles p on p.id = m.user_id
      left join auth.users u on u.id = m.user_id
     where m.campaign_id = p_campaign_id
    order by 5;
end;
$$;
