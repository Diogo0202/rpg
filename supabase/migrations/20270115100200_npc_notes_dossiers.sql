-- ATL-08: favoritos e versão pessoal de NPCs do Mundo, e dossiês do narrador.
--
-- npc_personal_notes: uma linha por pessoa e NPC. Só a própria pessoa a lê ou grava, e só enquanto
-- o banco ainda a deixa ler o NPC (a subconsulta abaixo passa pelo RLS de world_entities). Assim
-- exclusão, troca de tipo, saída da campanha ou uma futura regra de ocultação tiram o NPC do favorito
-- e da exportação sem depender da tela. O registro original nunca é alterado.
create table public.npc_personal_notes (
  entity_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  favorite boolean not null default false,
  personal_name text not null default '' check (char_length(personal_name) <= 160),
  personal_description text not null default '' check (char_length(personal_description) <= 8000),
  notes text not null default '' check (char_length(notes) <= 4000),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (entity_id, user_id),
  foreign key (entity_id, campaign_id) references public.world_entities(id, campaign_id) on delete cascade
);
create index npc_personal_notes_user_idx on public.npc_personal_notes(user_id, campaign_id);

-- A versão acompanha o texto: marcar ou desmarcar favorito não invalida um formulário aberto.
create function private.touch_npc_personal_note() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'UPDATE' then
    if new.entity_id is distinct from old.entity_id or new.user_id is distinct from old.user_id
       or new.campaign_id is distinct from old.campaign_id then
      raise exception 'npc note identity cannot change';
    end if;
    new.version := old.version + case when (new.personal_name, new.personal_description, new.notes)
      is distinct from (old.personal_name, old.personal_description, old.notes) then 1 else 0 end;
    new.created_at := old.created_at;
  else
    new.version := 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_npc_personal_note() from public, anon, authenticated;
create trigger npc_personal_notes_touch before insert or update on public.npc_personal_notes
  for each row execute function private.touch_npc_personal_note();

alter table public.npc_personal_notes enable row level security;
revoke all on public.npc_personal_notes from public, anon, authenticated;
grant select, delete on public.npc_personal_notes to authenticated;
grant insert (entity_id, user_id, campaign_id, favorite, personal_name, personal_description, notes) on public.npc_personal_notes to authenticated;
grant update (favorite, personal_name, personal_description, notes) on public.npc_personal_notes to authenticated;
create policy "people keep their own npc notes" on public.npc_personal_notes for all to authenticated
  using (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id)
    and exists (select 1 from public.world_entities e
      where e.id = npc_personal_notes.entity_id and e.campaign_id = npc_personal_notes.campaign_id and e.kind = 'npc'))
  with check (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id)
    and exists (select 1 from public.world_entities e
      where e.id = npc_personal_notes.entity_id and e.campaign_id = npc_personal_notes.campaign_id and e.kind = 'npc'));

-- Dossiês do narrador: só dono e mestre leem e gravam.
create table public.narrator_dossiers (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  -- Muda com o título, com a inclusão e a remoção de seções e com a ordem delas.
  version integer not null default 1 check (version > 0),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, campaign_id)
);
create index narrator_dossiers_campaign_idx on public.narrator_dossiers(campaign_id);

create table public.narrator_dossier_sections (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null,
  campaign_id uuid not null,
  position integer not null default 0,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 8000),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (dossier_id, campaign_id) references public.narrator_dossiers(id, campaign_id) on delete cascade,
  unique (dossier_id, position) deferrable initially deferred
);
create index narrator_dossier_sections_campaign_idx on public.narrator_dossier_sections(campaign_id);

create function private.touch_narrator_dossier() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id or new.campaign_id is distinct from old.campaign_id then
      raise exception 'dossier identity cannot change';
    end if;
    new.version := old.version + 1;
    new.created_at := old.created_at;
  else
    new.version := 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_narrator_dossier() from public, anon, authenticated;
create trigger narrator_dossiers_touch before insert or update on public.narrator_dossiers
  for each row execute function private.touch_narrator_dossier();

-- Toda seção nova vai para o fim; o bloqueio do dossiê evita duas na mesma posição.
create function private.touch_narrator_dossier_section() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if tg_op = 'INSERT' then
    perform 1 from public.narrator_dossiers where id = new.dossier_id for update;
    select coalesce(max(position), 0) + 1 into new.position
      from public.narrator_dossier_sections where dossier_id = new.dossier_id;
    new.version := 1;
  else
    if new.id is distinct from old.id or new.dossier_id is distinct from old.dossier_id
       or new.campaign_id is distinct from old.campaign_id then
      raise exception 'dossier section cannot move';
    end if;
    new.version := old.version + case when (new.title, new.body) is distinct from (old.title, old.body) then 1 else 0 end;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_narrator_dossier_section() from public, anon, authenticated;
create trigger narrator_dossier_sections_touch before insert or update on public.narrator_dossier_sections
  for each row execute function private.touch_narrator_dossier_section();

create function private.bump_narrator_dossier() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.narrator_dossiers set updated_at = now()
   where id = case when tg_op = 'DELETE' then old.dossier_id else new.dossier_id end;
  return null;
end;
$$;
revoke all on function private.bump_narrator_dossier() from public, anon, authenticated;
create trigger narrator_dossier_sections_bump after insert or delete on public.narrator_dossier_sections
  for each row execute function private.bump_narrator_dossier();

alter table public.narrator_dossiers enable row level security;
alter table public.narrator_dossier_sections enable row level security;
revoke all on public.narrator_dossiers, public.narrator_dossier_sections from public, anon, authenticated;
grant select, delete on public.narrator_dossiers, public.narrator_dossier_sections to authenticated;
grant insert (id, campaign_id, title) on public.narrator_dossiers to authenticated;
grant update (title) on public.narrator_dossiers to authenticated;
grant insert (id, dossier_id, campaign_id, title, body) on public.narrator_dossier_sections to authenticated;
grant update (title, body) on public.narrator_dossier_sections to authenticated;
create policy "managers keep narrator dossiers" on public.narrator_dossiers for all to authenticated
  using (private.can_manage_campaign(campaign_id)) with check (private.can_manage_campaign(campaign_id));
create policy "managers keep narrator dossier sections" on public.narrator_dossier_sections for all to authenticated
  using (private.can_manage_campaign(campaign_id)) with check (private.can_manage_campaign(campaign_id));

-- Reordenação atômica: recebe todas as seções, uma vez cada, e a versão do dossiê lida pela tela.
create function public.reorder_dossier_sections(p_dossier_id uuid, p_version integer, p_section_ids uuid[])
returns integer
language plpgsql security definer set search_path = pg_catalog, public, private, auth as $$
declare
  dossier public.narrator_dossiers;
  total integer;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  select * into dossier from public.narrator_dossiers where id = p_dossier_id for update;
  if not found or not private.can_manage_campaign(dossier.campaign_id) then
    raise exception 'dossier not found or not managed by you' using errcode = '42501';
  end if;
  if dossier.version is distinct from p_version then
    raise exception 'the dossier changed since it was read' using errcode = 'PT409';
  end if;
  select count(*) into total from public.narrator_dossier_sections where dossier_id = dossier.id;
  if p_section_ids is null or cardinality(p_section_ids) <> total
     or (select count(distinct section.id) from public.narrator_dossier_sections section
          where section.dossier_id = dossier.id and section.id = any(p_section_ids)) <> total then
    raise exception 'send every section of the dossier exactly once' using errcode = '22023';
  end if;
  update public.narrator_dossier_sections section set position = ordered.position
    from unnest(p_section_ids) with ordinality as ordered(id, position)
   where section.id = ordered.id and section.dossier_id = dossier.id;
  update public.narrator_dossiers set updated_at = now() where id = dossier.id returning version into total;
  return total;
end;
$$;
revoke all on function public.reorder_dossier_sections(uuid, integer, uuid[]) from public, anon;
grant execute on function public.reorder_dossier_sections(uuid, integer, uuid[]) to authenticated;
