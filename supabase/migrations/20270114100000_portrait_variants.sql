-- COF-07: variantes do retrato (128 e 1024 px) ao lado da principal.
-- portrait_path continua aceitando só a principal (private.portrait_path_parts e o
-- trigger validate_character_portrait não mudam). O Storage passa a aceitar as
-- variantes com as mesmas permissões, e não deixa apagar foto que uma ficha aponta.

-- Principal de um nome de objeto (ela mesma ou uma variante dela); null se não for retrato.
create or replace function private.portrait_object_main(p_name text)
returns text
language sql
immutable
set search_path = pg_catalog, private
as $$
  select main from (select regexp_replace(p_name, '-(128|1024)\.webp$', '.webp') as main) as candidate
   where (private.portrait_path_parts(main)).uploader_id is not null;
$$;
revoke all on function private.portrait_object_main(text) from public, anon;
grant execute on function private.portrait_object_main(text) to authenticated;

-- Fotos que saíram de uma ficha. O dono da ficha passa a poder apagá-las mesmo
-- quando quem enviou foi o mestre. Sem acesso direto: só as funções abaixo leem.
create table private.discarded_portraits (
  path text primary key,
  sheet_owner uuid not null,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  discarded_at timestamptz not null default now()
);
alter table private.discarded_portraits enable row level security;
revoke all on private.discarded_portraits from public, anon, authenticated;

create or replace function private.track_discarded_portrait()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if old.portrait_path is not null and (tg_op = 'DELETE' or new.portrait_path is distinct from old.portrait_path)
     -- Na exclusão em cascata da campanha não há mais a quem apontar.
     and exists (select 1 from public.campaigns where id = old.campaign_id) then
    insert into private.discarded_portraits (path, sheet_owner, campaign_id)
    values (old.portrait_path, old.owner_id, old.campaign_id)
    on conflict (path) do update set sheet_owner = excluded.sheet_owner, discarded_at = now();
  end if;
  return null;
end;
$$;
revoke all on function private.track_discarded_portrait() from public, anon, authenticated;
create trigger character_sheets_track_discarded_portrait
  after update of portrait_path or delete on public.character_sheets
  for each row execute function private.track_discarded_portrait();

-- Quem pode apagar uma foto que nenhuma ficha aponta: quem a enviou (ainda jogador
-- ou mestre), quem mestra a campanha e o dono da ficha que a deixou de usar.
create or replace function private.can_delete_portrait(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  main text := private.portrait_object_main(p_name);
  parts record;
begin
  if main is null or exists (select 1 from public.character_sheets where portrait_path = main) then
    return false;
  end if;
  select * into parts from private.portrait_path_parts(main);
  if private.can_manage_campaign(parts.campaign_id) then return true; end if;
  if not private.is_campaign_player(parts.campaign_id) then return false; end if;
  return parts.uploader_id = auth.uid()
    or exists (select 1 from private.discarded_portraits where path = main and sheet_owner = auth.uid());
end;
$$;
revoke all on function private.can_delete_portrait(text) from public, anon;
grant execute on function private.can_delete_portrait(text) to authenticated;

drop policy "players and managers upload own portraits" on storage.objects;
create policy "players and managers upload own portraits" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'character-portraits'
    and (private.portrait_path_parts(private.portrait_object_main(name))).uploader_id = (select auth.uid())
    and (private.is_campaign_player((private.portrait_path_parts(private.portrait_object_main(name))).campaign_id)
         or private.can_manage_campaign((private.portrait_path_parts(private.portrait_object_main(name))).campaign_id))
  );

drop policy "campaign members view portraits" on storage.objects;
create policy "campaign members view portraits" on storage.objects for select to authenticated
  using (bucket_id = 'character-portraits'
    and private.is_campaign_member((private.portrait_path_parts(private.portrait_object_main(name))).campaign_id));

drop policy "uploaders delete own portraits" on storage.objects;
create policy "uploaders delete own portraits" on storage.objects for delete to authenticated
  using (bucket_id = 'character-portraits' and private.can_delete_portrait(name));
