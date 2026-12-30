-- ATL-09: ritos de O Um Anel. O catálogo fica no código (shared/one-ring/rites.ts);
-- o banco guarda os ritos da campanha e os favoritos de cada pessoa.

create table public.one_ring_campaign_rites (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  discipline text not null check (discipline in ('abrigo','nomes','estradas','memória','bronze','cinzas','juramentos','seivas','estrelas')),
  test text not null check (char_length(btrim(test)) between 1 and 160),
  effect text not null check (char_length(btrim(effect)) between 1 and 1200),
  cost text not null check (char_length(btrim(cost)) between 1 and 600),
  source text not null check (char_length(btrim(source)) between 1 and 240),
  version integer not null default 1 check (version > 0),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, campaign_id)
);
create index one_ring_campaign_rites_campaign_idx on public.one_ring_campaign_rites(campaign_id);

create or replace function private.one_ring_rite_stamp()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    new.id := old.id;
    new.campaign_id := old.campaign_id;
    new.created_at := old.created_at;
    -- A autoria não muda por edição. A ação da chave estrangeira roda como dona da tabela
    -- e ainda consegue anular o campo quando a conta é excluída.
    if current_user in ('authenticated', 'anon') then
      new.created_by := old.created_by;
    end if;
    new.version := old.version + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke all on function private.one_ring_rite_stamp() from public, anon, authenticated;
create trigger one_ring_campaign_rites_stamp before insert or update on public.one_ring_campaign_rites
  for each row execute function private.one_ring_rite_stamp();

create table public.one_ring_rite_favorites (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  catalog_rite_id text check (catalog_rite_id in ('bencao-de-abrigo', 'nome-verdadeiro', 'divida-de-estrada', 'memoria-dos-marcos', 'selo-de-bronze', 'lanterna-contra-o-pavor', 'brasa-do-ultimo-rei', 'juramento-da-lamina-partida', 'orvalho-da-arvore-tortuosa', 'manto-da-estela-palida', 'passos-sobre-o-mar-de-nevoa')),
  campaign_rite_id uuid,
  created_at timestamptz not null default now(),
  check (num_nonnulls(catalog_rite_id, campaign_rite_id) = 1),
  unique (campaign_id, user_id, catalog_rite_id),
  unique (campaign_id, user_id, campaign_rite_id),
  foreign key (campaign_rite_id, campaign_id) references public.one_ring_campaign_rites(id, campaign_id) on delete cascade
);

alter table public.one_ring_campaign_rites enable row level security;
alter table public.one_ring_rite_favorites enable row level security;
revoke all on public.one_ring_campaign_rites, public.one_ring_rite_favorites from public, anon, authenticated;
grant select, insert, update, delete on public.one_ring_campaign_rites to authenticated;
grant select, insert, delete on public.one_ring_rite_favorites to authenticated;

create policy "members read campaign rites" on public.one_ring_campaign_rites
  for select to authenticated using (private.is_campaign_member(campaign_id));
create policy "narrators add campaign rites" on public.one_ring_campaign_rites
  for insert to authenticated with check (private.can_manage_campaign(campaign_id) and created_by = (select auth.uid()));
create policy "narrators change campaign rites" on public.one_ring_campaign_rites
  for update to authenticated using (private.can_manage_campaign(campaign_id)) with check (private.can_manage_campaign(campaign_id));
create policy "narrators remove campaign rites" on public.one_ring_campaign_rites
  for delete to authenticated using (private.can_manage_campaign(campaign_id));

-- Favorito é privado. O convidado só consulta, então não grava.
create policy "people read own rite favorites" on public.one_ring_rite_favorites
  for select to authenticated using (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy "players and narrators favorite rites" on public.one_ring_rite_favorites
  for insert to authenticated with check (user_id = (select auth.uid())
    and (private.can_manage_campaign(campaign_id) or private.is_campaign_player(campaign_id)));
create policy "players and narrators unfavorite rites" on public.one_ring_rite_favorites
  for delete to authenticated using (user_id = (select auth.uid())
    and (private.can_manage_campaign(campaign_id) or private.is_campaign_player(campaign_id)));
