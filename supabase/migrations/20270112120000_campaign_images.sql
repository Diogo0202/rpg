-- ATL-10: imagens da campanha (enviadas ou geradas por provedor) com procedência.
--
-- * O arquivo fica no bucket privado campaign-images. Só a API grava (chave de serviço), depois de
--   conferir o tipo pelos bytes: nenhum cliente tem política de INSERT, UPDATE ou DELETE no bucket.
-- * public.campaign_images guarda a procedência. Só narradores leem a tabela, porque o prompt pode
--   conter segredo. Eles alteram apenas título, licença e visibilidade: autor, origem, provedor,
--   modelo, prompt, parâmetros, hash e data não mudam depois de gravados.
-- * Jogador e convidado leem o arquivo quando o narrador o marca como visível, ou quando ele é o fundo
--   de um mapa compartilhado sem névoa nem linha de visão (o arquivo inteiro revelaria o que a névoa
--   esconde).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-images', 'campaign-images', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

create table public.campaign_images (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  storage_path text not null unique,
  mime text not null check (mime in ('image/webp', 'image/jpeg', 'image/png')),
  bytes integer not null check (bytes between 1 and 5242880),
  width integer not null check (width between 1 and 4096),
  height integer not null check (height between 1 and 4096),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  license text not null default '' check (char_length(license) <= 200),
  origin text not null check (origin in ('upload', 'generated')),
  author_id uuid references auth.users(id) on delete set null,
  provider text check (provider is null or char_length(provider) between 1 and 80),
  model text check (model is null or char_length(model) between 1 and 120),
  prompt text check (prompt is null or char_length(prompt) between 3 and 2000),
  params jsonb check (params is null or (jsonb_typeof(params) = 'object' and pg_column_size(params) <= 2048)),
  operation_id uuid,
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, campaign_id),
  unique (campaign_id, operation_id),
  constraint campaign_images_path check (storage_path ~ ('^' || campaign_id::text || '/[0-9a-f-]{36}\.(png|jpg|webp)$')),
  constraint campaign_images_provenance check (
    (origin = 'generated') = (provider is not null and model is not null and prompt is not null and params is not null and operation_id is not null)
    and (origin = 'generated' or (provider is null and model is null and prompt is null and params is null and operation_id is null)))
);
create index campaign_images_campaign_idx on public.campaign_images (campaign_id, created_at desc);

alter table public.campaign_images enable row level security;
create policy "managers read campaign images" on public.campaign_images
  for select to authenticated using (private.can_manage_campaign(campaign_id));
create policy "managers edit campaign images" on public.campaign_images
  for update to authenticated using (private.can_manage_campaign(campaign_id))
  with check (private.can_manage_campaign(campaign_id));
revoke all on public.campaign_images from public, anon, authenticated;
grant select on public.campaign_images to authenticated;
grant update (title, license, shared) on public.campaign_images to authenticated;
grant select, insert, update, delete on public.campaign_images to service_role;

alter table public.maps add column background_image_id uuid;
alter table public.maps add constraint maps_background_image_campaign
  foreign key (background_image_id, campaign_id) references public.campaign_images (id, campaign_id)
  on delete set null (background_image_id);

create or replace function private.map_background_visible(p_document jsonb)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select not coalesce((p_document -> 'fog' ->> 'enabled')::boolean, false)
     and not coalesce((p_document -> 'fog' ->> 'line_of_sight')::boolean, false);
$$;
revoke all on function private.map_background_visible(jsonb) from public, anon, authenticated;

create or replace function private.campaign_image_visible(p_path text)
returns boolean language sql stable security definer set search_path = pg_catalog, public, private as $$
  select auth.uid() is not null and exists (
    select 1 from public.campaign_images i
     where i.storage_path = p_path
       and (private.can_manage_campaign(i.campaign_id)
            or (private.is_campaign_member(i.campaign_id)
                and (i.shared or exists (
                  select 1 from public.maps m
                   where m.campaign_id = i.campaign_id and m.background_image_id = i.id
                     and m.shared_with_players and private.map_background_visible(m.document))))));
$$;
revoke all on function private.campaign_image_visible(text) from public, anon;
grant execute on function private.campaign_image_visible(text) to authenticated;

create policy "members view visible campaign images" on storage.objects for select to authenticated
  using (bucket_id = 'campaign-images' and private.campaign_image_visible(name));

-- O que os jogadores veem da galeria: sem prompt, provedor, modelo nem autor.
create or replace function public.list_shared_campaign_images(p_campaign_id uuid)
returns table (id uuid, title text, storage_path text, origin text, license text, width integer, height integer)
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select i.id, i.title, i.storage_path, i.origin, i.license, i.width, i.height
    from public.campaign_images i
   where i.campaign_id = p_campaign_id and i.shared and private.is_campaign_member(p_campaign_id)
   order by i.created_at desc, i.id;
$$;
revoke all on function public.list_shared_campaign_images(uuid) from public, anon;
grant execute on function public.list_shared_campaign_images(uuid) to authenticated;

create or replace function public.get_player_map(p_map_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  map public.maps;
  background jsonb;
begin
  select * into map from public.maps where id = p_map_id;
  if not found or not map.shared_with_players or not private.is_campaign_member(map.campaign_id) then
    raise exception 'map not found or not shared' using errcode = '42501';
  end if;
  if map.background_image_id is not null and private.map_background_visible(map.document) then
    select i.storage_path into background from (select to_jsonb(storage_path) as storage_path
      from public.campaign_images where id = map.background_image_id) i;
  end if;
  return jsonb_build_object('id', map.id, 'campaign_id', map.campaign_id, 'name', map.name, 'version', map.version,
    'system_key', map.system_key, 'document', private.redact_map_document(map.document, auth.uid()),
    'background_path', background);
end;
$$;
revoke all on function public.get_player_map(uuid) from public, anon;
grant execute on function public.get_player_map(uuid) to authenticated;

-- Cotas de armazenamento. Qualquer conta cria campanha e vira dona dela, então o teto vale por
-- campanha e também por conta (soma das campanhas de que a pessoa é dona). Para mudar os números,
-- basta editar esta função.
create or replace function private.campaign_image_limits()
returns table (max_images integer, max_campaign_bytes bigint, max_account_bytes bigint)
language sql immutable set search_path = pg_catalog as $$
  select 200, (250 * 1024 * 1024)::bigint, (1024 * 1024 * 1024)::bigint;
$$;
revoke all on function private.campaign_image_limits() from public, anon, authenticated;

-- Uma linha por arquivo que ocupa, ou pode ocupar, o bucket. Sem chave estrangeira de propósito:
-- apagar a campanha remove os registros em campaign_images, mas o arquivo continua no bucket e
-- continua contando para a conta até a API o remover.
create table private.campaign_image_files (
  image_id uuid primary key,
  campaign_id uuid not null,
  owner_id uuid not null,
  bytes bigint not null check (bytes > 0),
  created_at timestamptz not null default now()
);
create index campaign_image_files_owner_idx on private.campaign_image_files (owner_id);
create index campaign_image_files_campaign_idx on private.campaign_image_files (campaign_id);
alter table private.campaign_image_files enable row level security;
revoke all on private.campaign_image_files from public, anon, authenticated;

-- Confere as cotas e ocupa a vaga na mesma transação. A trava por dono faz dois pedidos
-- simultâneos na última vaga passarem um de cada vez.
create or replace function private.take_campaign_image_slot(p_campaign_id uuid, p_image_id uuid, p_bytes bigint)
returns void language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare
  owner uuid;
  limits record;
  campaign_count integer;
  campaign_bytes bigint;
  account_bytes bigint;
begin
  select owner_id into owner from public.campaigns where id = p_campaign_id;
  if owner is null then
    raise exception 'campaign not found' using errcode = '23503';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('campaign_image_quota:' || owner::text, 0));
  select * into limits from private.campaign_image_limits();
  select count(*), coalesce(sum(bytes), 0) into campaign_count, campaign_bytes
    from private.campaign_image_files where campaign_id = p_campaign_id;
  select coalesce(sum(bytes), 0) into account_bytes from private.campaign_image_files where owner_id = owner;
  if campaign_count >= limits.max_images then
    raise exception 'campaign_image_quota' using errcode = 'PT413', detail = 'campaign_images';
  end if;
  if campaign_bytes + p_bytes > limits.max_campaign_bytes then
    raise exception 'campaign_image_quota' using errcode = 'PT413', detail = 'campaign_bytes';
  end if;
  if account_bytes + p_bytes > limits.max_account_bytes then
    raise exception 'campaign_image_quota' using errcode = 'PT413', detail = 'account_bytes';
  end if;
  insert into private.campaign_image_files (image_id, campaign_id, owner_id, bytes)
    values (p_image_id, p_campaign_id, owner, p_bytes);
end;
$$;
revoke all on function private.take_campaign_image_slot(uuid, uuid, bigint) from public, anon, authenticated;

-- O registro usa a vaga reservada antes do envio. Sem reserva, ou com arquivo maior que o
-- reservado, as cotas são conferidas aqui mesmo.
create or replace function private.count_campaign_image()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare
  held bigint;
begin
  delete from private.campaign_image_files
   where image_id = new.id and campaign_id = new.campaign_id returning bytes into held;
  if held is not null and new.bytes <= held then
    insert into private.campaign_image_files (image_id, campaign_id, owner_id, bytes)
      select new.id, new.campaign_id, c.owner_id, new.bytes from public.campaigns c where c.id = new.campaign_id;
  else
    perform private.take_campaign_image_slot(new.campaign_id, new.id, new.bytes);
  end if;
  return new;
end;
$$;
revoke all on function private.count_campaign_image() from public, anon, authenticated;
create trigger campaign_images_quota before insert on public.campaign_images
  for each row execute function private.count_campaign_image();

-- A exclusão de uma imagem só acontece depois que a API remove o arquivo, e libera a vaga. Na
-- cascata de uma campanha apagada o arquivo fica, então a vaga fica até a limpeza.
create or replace function private.release_campaign_image()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
begin
  if exists (select 1 from public.campaigns where id = old.campaign_id) then
    delete from private.campaign_image_files where image_id = old.id;
  end if;
  return old;
end;
$$;
revoke all on function private.release_campaign_image() from public, anon, authenticated;
create trigger campaign_images_release after delete on public.campaign_images
  for each row execute function private.release_campaign_image();

-- Funções da API (chave de serviço). Nenhum cliente as executa.
create or replace function public.campaign_image_reserve(p_campaign_id uuid, p_image_id uuid, p_bytes bigint)
returns void language sql security definer set search_path = pg_catalog, public, private as $$
  select private.take_campaign_image_slot(p_campaign_id, p_image_id, p_bytes);
$$;

create or replace function public.campaign_image_release(p_image_id uuid)
returns void language sql security definer set search_path = pg_catalog, public, private as $$
  delete from private.campaign_image_files f
   where f.image_id = p_image_id and not exists (select 1 from public.campaign_images i where i.id = f.image_id);
$$;

-- Arquivos sem registro que a API deve remover antes de um novo envio: os de campanhas apagadas e
-- as reservas abandonadas há 15 minutos, desta conta ou de contas que já não existem.
create or replace function public.campaign_image_leftovers(p_campaign_id uuid)
returns table (image_id uuid, campaign_id uuid)
language sql stable security definer set search_path = pg_catalog, public, private, auth as $$
  select f.image_id, f.campaign_id from private.campaign_image_files f
   where (f.owner_id = (select c.owner_id from public.campaigns c where c.id = p_campaign_id)
          or not exists (select 1 from auth.users u where u.id = f.owner_id))
     and not exists (select 1 from public.campaign_images i where i.id = f.image_id)
     and (f.created_at < now() - interval '15 minutes'
          or not exists (select 1 from public.campaigns c where c.id = f.campaign_id))
   order by f.created_at
   limit 50;
$$;

create or replace function public.campaign_image_usage(p_campaign_id uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog, public, private as $$
  select jsonb_build_object(
    'images', (select count(*) from private.campaign_image_files where campaign_id = c.id),
    'bytes', (select coalesce(sum(bytes), 0) from private.campaign_image_files where campaign_id = c.id),
    'account_bytes', (select coalesce(sum(bytes), 0) from private.campaign_image_files where owner_id = c.owner_id),
    'max_images', l.max_images, 'max_bytes', l.max_campaign_bytes, 'max_account_bytes', l.max_account_bytes)
  from public.campaigns c, private.campaign_image_limits() l
  where c.id = p_campaign_id;
$$;

revoke all on function public.campaign_image_reserve(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function public.campaign_image_release(uuid) from public, anon, authenticated;
revoke all on function public.campaign_image_leftovers(uuid) from public, anon, authenticated;
revoke all on function public.campaign_image_usage(uuid) from public, anon, authenticated;
grant execute on function public.campaign_image_reserve(uuid, uuid, bigint) to service_role;
grant execute on function public.campaign_image_release(uuid) to service_role;
grant execute on function public.campaign_image_leftovers(uuid) to service_role;
grant execute on function public.campaign_image_usage(uuid) to service_role;
