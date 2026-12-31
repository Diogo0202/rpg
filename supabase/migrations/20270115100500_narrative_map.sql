-- ATL-07: mapa narrativo por campanha. Nasce vazio: nenhum conteúdo do manual entra aqui.
-- O narrador lê as tabelas; quem não narra lê só por narrative_map_player_view, que
-- nunca devolve linha oculta nem notas do narrador.

create table public.narrative_maps (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null unique references public.campaigns(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 2000),
  narrator_notes text not null default '' check (char_length(narrator_notes) <= 4000),
  tension integer not null default 0 check (tension >= 0),
  tension_limit integer not null default 6 check (tension_limit between 1 and 20),
  revealed boolean not null default false,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  check (tension <= tension_limit),
  unique (id, campaign_id)
);

create table public.narrative_map_regions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  map_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  narrator_notes text not null default '' check (char_length(narrator_notes) <= 4000),
  x numeric(5,2) not null default 50 check (x between 0 and 100),
  y numeric(5,2) not null default 50 check (y between 0 and 100),
  revealed boolean not null default false,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  unique (id, map_id),
  foreign key (map_id, campaign_id) references public.narrative_maps(id, campaign_id) on delete cascade
);

create table public.narrative_map_routes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  map_id uuid not null,
  from_region_id uuid not null,
  to_region_id uuid not null,
  label text not null default '' check (char_length(label) <= 120),
  narrator_notes text not null default '' check (char_length(narrator_notes) <= 4000),
  revealed boolean not null default false,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  check (from_region_id <> to_region_id),
  foreign key (map_id, campaign_id) references public.narrative_maps(id, campaign_id) on delete cascade,
  foreign key (from_region_id, map_id) references public.narrative_map_regions(id, map_id) on delete cascade,
  foreign key (to_region_id, map_id) references public.narrative_map_regions(id, map_id) on delete cascade
);

create table public.narrative_map_blessings (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  map_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  narrator_notes text not null default '' check (char_length(narrator_notes) <= 4000),
  effect text not null default '' check (char_length(effect) <= 2000),
  source text not null default '' check (char_length(source) <= 240),
  revealed boolean not null default false,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  unique (id, map_id),
  foreign key (map_id, campaign_id) references public.narrative_maps(id, campaign_id) on delete cascade
);

create table public.narrative_map_encounters (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  map_id uuid not null,
  region_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  narrator_notes text not null default '' check (char_length(narrator_notes) <= 4000),
  entity_id uuid,
  blessing_id uuid,
  -- Sinal chega ao jogador; dificuldade, ameaça, resposta e consequência são do narrador.
  difficulty integer check (difficulty between 0 and 30),
  threat text check (threat in ('baixo', 'médio', 'alto')),
  signal text not null default '' check (char_length(signal) <= 2000),
  response text not null default '' check (char_length(response) <= 4000),
  consequence text not null default '' check (char_length(consequence) <= 4000),
  resolved boolean not null default false,
  revealed boolean not null default false,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  foreign key (map_id, campaign_id) references public.narrative_maps(id, campaign_id) on delete cascade,
  foreign key (region_id, map_id) references public.narrative_map_regions(id, map_id) on delete cascade,
  foreign key (entity_id, campaign_id) references public.world_entities(id, campaign_id) on delete set null (entity_id),
  foreign key (blessing_id, map_id) references public.narrative_map_blessings(id, map_id) on delete set null (blessing_id)
);

create or replace function private.narrative_map_stamp()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    new.id := old.id;
    new.campaign_id := old.campaign_id;
    new.version := old.version + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke all on function private.narrative_map_stamp() from public, anon, authenticated;

do $$
declare target text;
begin
  foreach target in array array['narrative_maps','narrative_map_regions','narrative_map_routes','narrative_map_blessings','narrative_map_encounters'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function private.narrative_map_stamp()', target || '_stamp', target);
    execute format('create index %I on public.%I(campaign_id)', target || '_campaign_idx', target);
    execute format('alter table public.%I enable row level security', target);
    execute format('revoke all on public.%I from public, anon, authenticated', target);
    execute format('grant select, insert, update, delete on public.%I to authenticated', target);
    execute format('create policy "narrators manage narrative map rows" on public.%I for all to authenticated using (private.can_manage_campaign(campaign_id)) with check (private.can_manage_campaign(campaign_id))', target);
  end loop;
end $$;

create or replace function public.narrative_map_player_view(p_campaign uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, private as $$
declare
  chosen public.narrative_maps%rowtype;
begin
  if (select auth.uid()) is null or not private.is_campaign_member(p_campaign) then
    raise exception 'campaign access denied' using errcode = '42501';
  end if;
  select * into chosen from public.narrative_maps m where m.campaign_id = p_campaign and m.revealed;
  if not found then
    return jsonb_build_object('map', null, 'regions', '[]'::jsonb, 'routes', '[]'::jsonb, 'blessings', '[]'::jsonb, 'encounters', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'map', jsonb_build_object('id', chosen.id, 'title', chosen.title, 'summary', chosen.summary,
      'tension', chosen.tension, 'tension_limit', chosen.tension_limit),
    'regions', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'description', r.description, 'x', r.x, 'y', r.y) order by r.name, r.id), '[]'::jsonb)
      from public.narrative_map_regions r where r.map_id = chosen.id and r.revealed),
    'routes', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'from_region_id', w.from_region_id, 'to_region_id', w.to_region_id, 'label', w.label) order by w.label, w.id), '[]'::jsonb)
      from public.narrative_map_routes w
      join public.narrative_map_regions a on a.id = w.from_region_id and a.revealed
      join public.narrative_map_regions b on b.id = w.to_region_id and b.revealed
      where w.map_id = chosen.id and w.revealed),
    'blessings', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'description', g.description, 'effect', g.effect, 'source', g.source) order by g.name, g.id), '[]'::jsonb)
      from public.narrative_map_blessings g where g.map_id = chosen.id and g.revealed),
    'encounters', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'region_id', e.region_id, 'name', e.name, 'description', e.description,
        'signal', e.signal,
        'resolved', e.resolved, 'entity_name', w.name, 'blessing_id', g.id) order by e.name, e.id), '[]'::jsonb)
      from public.narrative_map_encounters e
      join public.narrative_map_regions r on r.id = e.region_id and r.revealed
      left join public.world_entities w on w.id = e.entity_id
      left join public.narrative_map_blessings g on g.id = e.blessing_id and g.revealed
      where e.map_id = chosen.id and e.revealed));
end $$;
revoke all on function public.narrative_map_player_view(uuid) from public, anon;
grant execute on function public.narrative_map_player_view(uuid) to authenticated;
