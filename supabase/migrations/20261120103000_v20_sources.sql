create table public.v20_source_books (
  id text primary key,
  title text not null
);

insert into public.v20_source_books (id, title) values
  ('lore_of_the_clans', 'Lore of the Clans'),
  ('lore_of_the_bloodlines', 'Lore of the Bloodlines'),
  ('rites_of_the_blood', 'Rites of the Blood'),
  ('ghouls_revenants', 'Ghouls & Revenants'),
  ('the_hunters_hunted_ii', 'The Hunters Hunted II'),
  ('v20_companion', 'V20 Companion'),
  ('anarchs_unbound', 'Anarchs Unbound'),
  ('the_black_hand_a_guide_to_the_tal_mahe_ra', 'The Black Hand: A Guide to the Tal’Mahe’Ra'),
  ('children_of_the_revolution', 'Children of the Revolution'),
  ('dread_names_red_list', 'Dread Names, Red List'),
  ('beckett_s_jyhad_diary', 'Beckett’s Jyhad Diary');

create table public.v20_campaign_books (
  campaign_id uuid not null references public.campaigns on delete cascade,
  source_id text not null references public.v20_source_books,
  primary key (campaign_id, source_id)
);

alter table public.v20_source_books enable row level security;
alter table public.v20_campaign_books enable row level security;
grant select on public.v20_source_books to authenticated;
grant select, insert, delete on public.v20_campaign_books to authenticated;
create policy v20_source_names on public.v20_source_books for select to authenticated using (true);
create policy v20_books_for_members on public.v20_campaign_books for select to authenticated
  using (private.is_campaign_member(campaign_id));
create policy v20_add_book on public.v20_campaign_books for insert to authenticated
  with check (private.can_manage_campaign(campaign_id));
create policy v20_remove_book on public.v20_campaign_books for delete to authenticated
  using (private.can_manage_campaign(campaign_id));

create function public.v20_books(p_campaign_id uuid)
returns table (source_id text, enabled boolean, can_manage boolean)
language sql stable security invoker set search_path = '' as $$
  select b.id, s.source_id is not null, private.can_manage_campaign(p_campaign_id)
  from public.v20_source_books b
  left join public.v20_campaign_books s on s.campaign_id = p_campaign_id and s.source_id = b.id
  where private.is_campaign_member(p_campaign_id)
  order by b.id
$$;

create function public.v20_set_book(p_campaign_id uuid, p_source_id text, p_enabled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.can_manage_campaign(p_campaign_id) then
    raise exception 'Somente o narrador ou proprietário pode editar os livros.' using errcode = '42501';
  end if;
  if p_enabled is null or not exists (select 1 from public.v20_source_books where id = p_source_id) then
    raise exception 'Seleção de livro inválida.' using errcode = '22023';
  end if;
  if p_enabled then
    insert into public.v20_campaign_books values (p_campaign_id, p_source_id)
    on conflict do nothing;
  else
    delete from public.v20_campaign_books where campaign_id = p_campaign_id and source_id = p_source_id;
  end if;
end
$$;

revoke all on function public.v20_books(uuid), public.v20_set_book(uuid,text,boolean) from public, anon;
grant execute on function public.v20_books(uuid), public.v20_set_book(uuid,text,boolean) to authenticated;
