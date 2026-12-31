-- ATL-04: notas da célula, notas do alvo e ameaça passam a ser lidas e gravadas só por dono e mestres.
--
-- RLS protege linhas, não colunas, e o privilégio de coluna não separa mestre de jogador (os dois são
-- "authenticated"): os valores vão para tabelas próprias com RLS de quem gerencia a campanha.
-- As funções notes() e threat() viram campos calculados: o PostgREST continua aceitando
-- select=...,notes,threat (a tela publicada continua abrindo) e quem não gerencia recebe nulo.

create table public.hunter_cell_secrets (
  cell_id uuid primary key,
  campaign_id uuid not null,
  notes text not null default '' check (char_length(notes) <= 4000),
  foreign key (cell_id, campaign_id) references public.hunter_cells(id, campaign_id) on delete cascade
);

create table public.hunter_target_secrets (
  target_id uuid primary key,
  cell_id uuid not null,
  campaign_id uuid not null,
  threat smallint not null default 1 check (threat between 0 and 5),
  notes text not null default '' check (char_length(notes) <= 2000),
  foreign key (target_id, cell_id) references public.hunter_cell_targets(id, cell_id) on delete cascade,
  foreign key (cell_id, campaign_id) references public.hunter_cells(id, campaign_id) on delete cascade
);

-- Os dados gravados são copiados antes de as colunas saírem.
insert into public.hunter_cell_secrets (cell_id, campaign_id, notes)
  select id, campaign_id, notes from public.hunter_cells where notes <> '';
insert into public.hunter_target_secrets (target_id, cell_id, campaign_id, threat, notes)
  select id, cell_id, campaign_id, threat, notes from public.hunter_cell_targets;

alter table public.hunter_cells drop column notes;
alter table public.hunter_cell_targets drop column threat, drop column notes;

-- Gravação só pelas funções abaixo, que conferem a versão junto.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['hunter_cell_secrets', 'hunter_target_secrets'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy "managers read %1$s" on public.%1$I for select to authenticated using (private.can_manage_campaign(campaign_id))', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select on public.%I to authenticated', table_name);
  end loop;
end;
$$;

-- Vazio para quem gerencia e não escreveu nada; nulo para quem não pode ver.
create function public.notes(public.hunter_cells)
returns text language sql stable security invoker
set search_path = pg_catalog, public, private
as $$
  select case when private.can_manage_campaign($1.campaign_id)
    then coalesce((select s.notes from public.hunter_cell_secrets s where s.cell_id = $1.id), '') end;
$$;

create function public.notes(public.hunter_cell_targets)
returns text language sql stable security invoker
set search_path = pg_catalog, public
as $$
  select s.notes from public.hunter_target_secrets s where s.target_id = $1.id;
$$;

create function public.threat(public.hunter_cell_targets)
returns smallint language sql stable security invoker
set search_path = pg_catalog, public
as $$
  select s.threat from public.hunter_target_secrets s where s.target_id = $1.id;
$$;

-- Devolve o id gravado, ou nada quando a versão lida já mudou. A versão da célula cobre também as notas.
create function public.save_hunter_cell(p_cell_id uuid, p_version integer, p_patch jsonb)
returns setof uuid
language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  cell public.hunter_cells;
begin
  select * into cell from public.hunter_cells where id = p_cell_id;
  if not found or not private.can_manage_campaign(cell.campaign_id) then
    raise exception 'cell not found or not writable' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object'
     or p_patch - array['name', 'danger', 'desperation', 'notes'] <> '{}'::jsonb then
    raise exception 'unknown cell field' using errcode = '22023';
  end if;
  update public.hunter_cells set
         name = case when p_patch ? 'name' then p_patch ->> 'name' else name end,
         danger = case when p_patch ? 'danger' then (p_patch ->> 'danger')::smallint else danger end,
         desperation = case when p_patch ? 'desperation' then (p_patch ->> 'desperation')::smallint else desperation end
   where id = cell.id and version = p_version;
  if not found then return; end if;
  if p_patch ? 'notes' then
    insert into public.hunter_cell_secrets (cell_id, campaign_id, notes) values (cell.id, cell.campaign_id, p_patch ->> 'notes')
      on conflict (cell_id) do update set notes = excluded.notes;
  end if;
  return next cell.id;
end;
$$;

create function public.add_hunter_target(p_cell_id uuid, p_name text, p_kind text, p_threat integer, p_notes text default '')
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  cell public.hunter_cells;
  target_id uuid;
begin
  select * into cell from public.hunter_cells where id = p_cell_id;
  if not found or not private.can_manage_campaign(cell.campaign_id) then
    raise exception 'cell not found or not writable' using errcode = '42501';
  end if;
  insert into public.hunter_cell_targets (cell_id, campaign_id, name, kind)
    values (cell.id, cell.campaign_id, p_name, p_kind) returning id into target_id;
  insert into public.hunter_target_secrets (target_id, cell_id, campaign_id, threat, notes)
    values (target_id, cell.id, cell.campaign_id, p_threat, coalesce(p_notes, ''));
  return target_id;
end;
$$;

-- updated_at lido na abertura do formulário funciona como versão do alvo.
create function public.save_hunter_target(p_target_id uuid, p_updated_at timestamptz, p_name text, p_kind text, p_threat integer, p_notes text)
returns setof uuid
language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  target public.hunter_cell_targets;
begin
  select * into target from public.hunter_cell_targets where id = p_target_id;
  if found and not private.can_manage_campaign(target.campaign_id) then
    raise exception 'target not writable' using errcode = '42501';
  end if;
  update public.hunter_cell_targets set name = p_name, kind = p_kind
   where id = p_target_id and updated_at = p_updated_at;
  if not found then return; end if;
  insert into public.hunter_target_secrets (target_id, cell_id, campaign_id, threat, notes)
    values (target.id, target.cell_id, target.campaign_id, p_threat, p_notes)
    on conflict (target_id) do update set threat = excluded.threat, notes = excluded.notes;
  return next target.id;
end;
$$;

revoke all on function public.notes(public.hunter_cells) from public, anon;
revoke all on function public.notes(public.hunter_cell_targets) from public, anon;
revoke all on function public.threat(public.hunter_cell_targets) from public, anon;
revoke all on function public.save_hunter_cell(uuid, integer, jsonb) from public, anon;
revoke all on function public.add_hunter_target(uuid, text, text, integer, text) from public, anon;
revoke all on function public.save_hunter_target(uuid, timestamptz, text, text, integer, text) from public, anon;
grant execute on function public.notes(public.hunter_cells) to authenticated;
grant execute on function public.notes(public.hunter_cell_targets) to authenticated;
grant execute on function public.threat(public.hunter_cell_targets) to authenticated;
grant execute on function public.save_hunter_cell(uuid, integer, jsonb) to authenticated;
grant execute on function public.add_hunter_target(uuid, text, text, integer, text) to authenticated;
grant execute on function public.save_hunter_target(uuid, timestamptz, text, text, integer, text) to authenticated;

notify pgrst, 'reload schema';
