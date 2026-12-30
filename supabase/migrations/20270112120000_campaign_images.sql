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
