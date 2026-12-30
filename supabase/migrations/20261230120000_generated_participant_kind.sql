-- GER-06: o participante inserido por conteúdo gerado passa a ter `kind` (npc ou enemy),
-- lido de p_source_ref. Assinatura, permissões e trava seguem iguais às de 20261026150000.
-- Não toca em tabelas nem em funções de ficha, por isso não depende de ordem com elas.

create or replace function public.rpg_apply_generated_content(
  p_campaign_id uuid,
  p_idempotency_key uuid,
  p_source_kind text,
  p_source_ref jsonb,
  p_name text,
  p_entity_kind text default 'npc',
  p_entity_body jsonb default '{}'::jsonb,
  p_save_entity boolean default true,
  p_combat_id uuid default null,
  p_initiative integer default null,
  p_health integer default null,
  p_combat_block jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  previous public.generated_content_applications%rowtype;
  application_id uuid := gen_random_uuid();
  clean_name text := btrim(coalesce(p_name, ''));
  new_entity_id uuid;
  scene public.combat_sessions%rowtype;
  participants jsonb;
  active_id text;
  turn_index integer;
  candidate text;
  suffix integer := 1;
  new_participant_id uuid;
  sorted jsonb;
  next_state jsonb;
  new_version integer;
begin
  if uid is null then
    raise exception using errcode = '42501', message = 'authentication required';
  end if;
  if p_campaign_id is null or not private.can_manage_campaign(p_campaign_id) then
    raise exception using errcode = '42501', message = 'only campaign managers apply generated content';
  end if;
  if p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'idempotency key required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('generated-content:' || p_campaign_id::text || ':' || p_idempotency_key::text, 0));
  select * into previous from public.generated_content_applications
   where campaign_id = p_campaign_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'application_id', previous.id, 'entity_id', previous.entity_id, 'combat_id', previous.combat_id,
      'participant_id', previous.participant_id, 'participant_name', previous.participant_name, 'replayed', true);
  end if;

  if p_source_kind is null or p_source_kind not in ('generator', 'second_inquisition') then
    raise exception using errcode = '22023', message = 'invalid source kind';
  end if;
  if p_source_ref is null or jsonb_typeof(p_source_ref) <> 'object' then
    raise exception using errcode = '22023', message = 'source reference must be an object';
  end if;
  if char_length(clean_name) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'name must have 1 to 120 characters';
  end if;
  if not coalesce(p_save_entity, false) and p_combat_id is null then
    raise exception using errcode = '22023', message = 'choose a world entity, a combat or both';
  end if;
  if coalesce(p_entity_kind, '') not in ('npc', 'event') then
    raise exception using errcode = '22023', message = 'invalid entity kind';
  end if;
  if p_entity_body is null or jsonb_typeof(p_entity_body) <> 'object' or octet_length(p_entity_body::text) > 32768 then
    raise exception using errcode = '22023', message = 'invalid entity body';
  end if;

  if coalesce(p_save_entity, false) then
    insert into public.world_entities (campaign_id, kind, name, body, created_by)
    values (
      p_campaign_id, p_entity_kind::public.world_entity_kind, clean_name,
      p_entity_body || jsonb_build_object('origin', jsonb_build_object(
        'application_id', application_id, 'source_kind', p_source_kind, 'applied_at', now())),
      uid)
    returning id into new_entity_id;
  end if;

  if p_combat_id is not null then
    if p_initiative is null or p_initiative not between 0 and 1000 then
      raise exception using errcode = '22023', message = 'initiative must be between 0 and 1000';
    end if;
    if p_health is null or p_health not between 1 and 1000 then
      raise exception using errcode = '22023', message = 'health must be between 1 and 1000';
    end if;
    select * into scene from public.combat_sessions
     where id = p_combat_id and campaign_id = p_campaign_id
     for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'combat not found in campaign';
    end if;
    if not scene.active then
      raise exception using errcode = '55000', message = 'combat is closed';
    end if;

    participants := case when jsonb_typeof(scene.state->'participants') = 'array'
      then scene.state->'participants' else '[]'::jsonb end;
    if jsonb_array_length(participants) >= 50 then
      raise exception using errcode = '54000', message = 'combat already has 50 participants';
    end if;
    turn_index := case when jsonb_typeof(scene.state->'turn') = 'number' then (scene.state->>'turn')::integer else 0 end;
    active_id := participants->turn_index->>'id';

    candidate := clean_name;
    while exists (select 1 from jsonb_array_elements(participants) as item(value)
                   where lower(item.value->>'name') = lower(candidate)) loop
      suffix := suffix + 1;
      candidate := left(clean_name, 114) || ' ' || suffix::text;
    end loop;

    new_participant_id := gen_random_uuid();
    select coalesce(jsonb_agg(item.value order by (item.value->>'initiative')::numeric desc, item.value->>'name'), '[]'::jsonb)
      into sorted
      from jsonb_array_elements(participants || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'id', new_participant_id::text, 'name', candidate, 'initiative', p_initiative,
        'health', p_health, 'health_max', p_health, 'entity_id', new_entity_id,
        'kind', case when p_source_kind = 'generator' and p_source_ref->>'kind' in ('npc', 'enemy') then p_source_ref->>'kind' end,
        'origin', jsonb_build_object('application_id', application_id, 'source_kind', p_source_kind))))) as item(value);

    if active_id is null then
      turn_index := 0;
    else
      select (ord - 1)::integer into turn_index
        from jsonb_array_elements(sorted) with ordinality as x(value, ord)
       where x.value->>'id' = active_id;
      turn_index := coalesce(turn_index, 0);
    end if;

    next_state := scene.state || jsonb_build_object(
      'participants', sorted,
      'turn', turn_index,
      'round', case when jsonb_typeof(scene.state->'round') = 'number' then scene.state->'round' else to_jsonb(1) end,
      'paused', case when jsonb_typeof(scene.state->'paused') = 'boolean' then scene.state->'paused' else to_jsonb(false) end);

    update public.combat_sessions set state = next_state
     where id = scene.id
     returning version into new_version;

    insert into public.combat_events (combat_id, actor_id, event_type, payload)
    values (scene.id, uid, 'generated_participant', jsonb_build_object(
      'participant_id', new_participant_id, 'name', candidate, 'source_kind', p_source_kind,
      'application_id', application_id, 'entity_id', new_entity_id));
  end if;

  insert into public.generated_content_applications (
    id, campaign_id, idempotency_key, source_kind, source_ref, combat_block,
    entity_id, combat_id, participant_id, participant_name, applied_by)
  values (
    application_id, p_campaign_id, p_idempotency_key, p_source_kind, p_source_ref, p_combat_block,
    new_entity_id, p_combat_id, new_participant_id, candidate, uid);

  return jsonb_build_object(
    'application_id', application_id, 'entity_id', new_entity_id, 'combat_id', p_combat_id,
    'participant_id', new_participant_id, 'participant_name', candidate,
    'combat_version', new_version, 'replayed', false);
end;
$$;

revoke all on function public.rpg_apply_generated_content(uuid, uuid, text, jsonb, text, text, jsonb, boolean, uuid, integer, integer, jsonb) from public, anon;
grant execute on function public.rpg_apply_generated_content(uuid, uuid, text, jsonb, text, text, jsonb, boolean, uuid, integer, integer, jsonb) to authenticated;
