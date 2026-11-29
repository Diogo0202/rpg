-- V20 core (Drive 1NfZBIYirNSnWGgc2SDGKc4PS6LYdSjkP), chapters 3, 5 and 6.
-- Server-generated dice and resource changes share a row lock and a durable receipt.
create table public.v20_operations (
  sheet_id uuid not null references public.character_sheets(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  action text not null,
  input jsonb not null,
  result jsonb not null,
  resource_cost integer not null default 0,
  primary key (sheet_id, actor_id, operation_id)
);
alter table public.v20_operations enable row level security;
grant select on public.v20_operations to authenticated;
create policy "own V20 receipts for visible sheets" on public.v20_operations for select to authenticated
  using (actor_id = auth.uid() and exists(select 1 from public.character_sheets s where s.id = sheet_id));
create index v20_operations_turn_idx on public.v20_operations (sheet_id, action, (input->>'turn'));

create table public.v20_life_states (
  sheet_id uuid primary key references public.character_sheets(id) on delete cascade,
  state text not null check (state in ('active', 'torpor', 'final_death')),
  frenzy_successes integer not null default 0 check (frenzy_successes between 0 and 4)
);
alter table public.v20_life_states enable row level security;
grant select on public.v20_life_states to authenticated;
create policy "visible V20 life state" on public.v20_life_states for select to authenticated
  using (exists(select 1 from public.character_sheets s where s.id = sheet_id));

create function private.v20_read_dice(p_dice integer[], p_difficulty integer, p_specialty boolean, p_willpower boolean)
returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'dice', to_jsonb(p_dice), 'difficulty', p_difficulty, 'raw_successes', raw, 'ones', ones,
    'successes', greatest(0, raw - ones) + p_willpower::integer,
    'outcome', case when p_willpower or raw > ones then 'success'
                    when raw = 0 and ones > 0 then 'botch' else 'failure' end,
    'willpower_spent', p_willpower)
  from (
    select count(*) filter (where die >= p_difficulty)::integer
      + count(*) filter (where p_specialty and die = 10)::integer as raw,
      count(*) filter (where die = 1)::integer as ones
    from unnest(p_dice) as dice(die)
  ) counted
$$;
revoke all on function private.v20_read_dice(integer[], integer, boolean, boolean) from public;

create function private.v20_blood_limits(p_values jsonb)
returns table (blood_max integer, per_turn integer)
language sql immutable set search_path = pg_catalog, private as $$
  select 10 + background, case background when 5 then 3 when 4 then 2 else 1 end
    from (select least(5, greatest(0, private.v3_number(p_values, 'ant_geracao'))) as background) chosen
$$;
revoke all on function private.v20_blood_limits(jsonb) from public;
grant execute on function private.v20_blood_limits(jsonb) to authenticated;

create function public.v20_state(p_sheet_id uuid)
returns jsonb language sql stable security invoker set search_path = pg_catalog, public, private as $$
  select jsonb_build_object('sheet', to_jsonb(sheet), 'state', coalesce(life.state, 'active'),
    'frenzy_successes', coalesce(life.frenzy_successes, 0), 'blood_max', limits.blood_max, 'blood_per_turn', limits.per_turn)
    from public.character_sheets sheet
    join public.system_templates t on t.id = sheet.template_id and t.campaign_id = sheet.campaign_id
    left join public.v20_life_states life on life.sheet_id = sheet.id
    cross join lateral private.v20_blood_limits(sheet.values) limits
   where sheet.id = p_sheet_id and t.status = 'approved' and t.schema->>'system_key' = 'vampire-v20'
$$;
revoke all on function public.v20_state(uuid) from public, anon;
grant execute on function public.v20_state(uuid) to authenticated;

create function public.v20_execute(p_sheet_id uuid, p_operation_id uuid, p_action text, p_input jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, private, auth as $$
declare
  actor uuid := auth.uid();
  sheet public.character_sheets;
  prior public.v20_operations;
  life public.v20_life_states;
  template_schema jsonb;
  permitted_virtues jsonb;
  manager boolean;
  resource_cost integer := 0;
  night_or_turn text := p_input->>'turn';
  note text := btrim(p_input->>'note');
  kind text := p_input->>'kind';
  subject_name text := btrim(p_input->>'subject');
  amount integer;
  roll_difficulty integer;
  pool integer;
  specialty boolean := coalesce(p_input->'specialty' = 'true'::jsonb, false);
  willpower boolean := coalesce(p_input->'use_willpower' = 'true'::jsonb, false);
  blood integer;
  max_blood integer;
  blood_per_turn integer;
  spent integer;
  marked integer;
  current_damage integer;
  applied integer;
  overflow integer := 0;
  trait text;
  morality text;
  patch jsonb := '{}'::jsonb;
  dice integer[];
  result jsonb := '{}'::jsonb;
  rolled jsonb;
  allowed_keys text[];
  bond integer;
  victim_generation integer;
  target_generation integer;
  current_generation integer;
begin
  if actor is null then raise exception 'session required' using errcode = '42501'; end if;
  if p_operation_id is null or p_action is null or jsonb_typeof(p_input) is distinct from 'object'
    or p_action not in ('roll', 'sangue', 'cura', 'dano', 'sangue_inicial', 'frenesi', 'rotschreck',
                        'degeneracao', 'alimentar', 'torpor', 'despertar', 'morte_final', 'acordar',
                        'laco_sangue', 'diablerie') then
    raise exception 'invalid V20 action' using errcode = '22023';
  end if;
  allowed_keys := case
    when p_action = 'roll' then array['pool','difficulty','specialty','use_willpower','turn']
    when p_action in ('cura', 'dano') then array['amount','kind','turn','note']
    when p_action in ('sangue', 'sangue_inicial', 'alimentar') then array['amount','turn','note']
    when p_action in ('frenesi', 'rotschreck', 'degeneracao') then array['difficulty','turn','note']
    when p_action = 'laco_sangue' then array['subject','turn','note']
    when p_action = 'diablerie' then array['subject','turn','note','victim_generation','target_generation']
    else array['turn','note']
  end;
  if (p_input - allowed_keys) <> '{}'::jsonb
    or (night_or_turn is not null and night_or_turn !~ '^[A-Za-z0-9:._-]{1,80}$')
    or (note is not null and (jsonb_typeof(p_input->'note') <> 'string' or char_length(note) not between 12 and 240))
    or (subject_name is not null and (jsonb_typeof(p_input->'subject') <> 'string' or char_length(subject_name) not between 1 and 120))
    or (p_input->>'amount' is not null and (jsonb_typeof(p_input->'amount') <> 'number' or p_input->>'amount' !~ '^[1-9][0-9]?$'))
    or (p_input->>'difficulty' is not null and (jsonb_typeof(p_input->'difficulty') <> 'number' or p_input->>'difficulty' !~ '^([2-9]|10)$'))
    or (p_input ? 'specialty' and jsonb_typeof(p_input->'specialty') <> 'boolean')
    or (p_input ? 'use_willpower' and jsonb_typeof(p_input->'use_willpower') <> 'boolean')
    or ((p_input ? 'victim_generation') <> (p_input ? 'target_generation'))
    or (p_input ? 'victim_generation' and (jsonb_typeof(p_input->'victim_generation') <> 'number'
      or p_input->>'victim_generation' !~ '^([3-9]|1[0-6])$' or jsonb_typeof(p_input->'target_generation') <> 'number'
      or p_input->>'target_generation' !~ '^([3-9]|1[0-6])$')) then
    raise exception 'invalid V20 parameters' using errcode = '22023';
  end if;
  amount := (p_input->>'amount')::integer;
  roll_difficulty := (p_input->>'difficulty')::integer;
  if amount > 50 then raise exception 'invalid amount' using errcode = '22023'; end if;

  select * into sheet from public.character_sheets where id = p_sheet_id for update;
  manager := private.can_manage_campaign(sheet.campaign_id);
  if sheet.id is null or not (coalesce(manager, false)
    or (sheet.owner_id = actor and private.is_campaign_player(sheet.campaign_id))) then
    raise exception 'sheet not writable' using errcode = '42501';
  end if;
  select t.schema into template_schema from public.system_templates t where t.id = sheet.template_id
      and t.campaign_id = sheet.campaign_id and t.status = 'approved' and t.schema->>'system_key' = 'vampire-v20';
  if template_schema is null then
    raise exception 'not an approved V20 sheet' using errcode = '22023';
  end if;
  if p_action in ('alimentar', 'torpor', 'despertar', 'morte_final', 'degeneracao', 'laco_sangue', 'diablerie') then
    if not manager then raise exception 'narrator confirmation required' using errcode = '42501'; end if;
    if note is null then raise exception 'record the table decision' using errcode = '22023'; end if;
  end if;

  select * into prior from public.v20_operations where sheet_id = p_sheet_id and actor_id = actor and operation_id = p_operation_id;
  if found then
    if prior.action <> p_action or prior.input <> p_input then raise exception 'operation already used' using errcode = '23505'; end if;
    return prior.result;
  end if;
  select * into life from public.v20_life_states where sheet_id = p_sheet_id;
  life.state := coalesce(life.state, 'active');
  life.frenzy_successes := coalesce(life.frenzy_successes, 0);
  if life.state = 'final_death' or (life.state = 'torpor' and p_action not in ('dano','despertar','alimentar','morte_final')) then
    raise exception 'sheet cannot perform this action in its current state' using errcode = '55000';
  end if;
  select limits.blood_max, limits.per_turn into max_blood, blood_per_turn from private.v20_blood_limits(sheet.values) limits;
  blood := private.v3_number(sheet.values, 'pontos_sangue');
  marked := private.v3_number(sheet.values,'dano_contundente') + private.v3_number(sheet.values,'dano_letal')
          + private.v3_number(sheet.values,'dano_agravado');

  if p_action = 'roll' then
    if jsonb_typeof(p_input->'pool') is distinct from 'number' or p_input->>'pool' !~ '^[1-9][0-9]?$' or roll_difficulty is null then
      raise exception 'invalid dice pool or difficulty' using errcode = '22023';
    end if;
    pool := (p_input->>'pool')::integer;
    if pool > 50 then raise exception 'invalid dice pool' using errcode = '22023'; end if;
    if willpower then
      if night_or_turn is null then raise exception 'turn is required' using errcode = '22023'; end if;
      if private.v3_number(sheet.values,'vontade_gasta') >= private.v3_number(sheet.values,'forca_vontade')
         or exists(select 1 from public.v20_operations o where o.sheet_id = p_sheet_id and o.action = 'roll'
                   and o.input->>'turn' = night_or_turn and o.input->'use_willpower' = 'true'::jsonb) then
        raise exception 'Willpower is unavailable' using errcode = '23514';
      end if;
      patch := jsonb_build_object('vontade_gasta', private.v3_number(sheet.values,'vontade_gasta') + 1);
    end if;
    select array_agg(private.v3_d10()) into dice from generate_series(1, pool);
    result := private.v20_read_dice(dice, roll_difficulty, specialty, willpower);
  elsif p_action = 'dano' then
    if amount is null or kind is null or kind not in ('contundente', 'letal', 'agravado') then
      raise exception 'specify damage type and amount' using errcode = '22023';
    end if;
    trait := 'dano_' || kind;
    -- By this point a bashing hit was soaked, then its remaining damage is halved.
    amount := case when kind = 'contundente' then amount / 2 else amount end;
    applied := least(amount, greatest(0, 7 - marked));
    overflow := amount - applied;
    if kind = 'agravado' and (overflow > 0 or (amount > 0 and life.state = 'torpor')) then
      life.state := 'final_death';
    elsif overflow > 0 then
      life.state := 'torpor';
    end if;
    patch := jsonb_build_object(trait, private.v3_number(sheet.values, trait) + applied);
    result := jsonb_build_object('applied', applied, 'unapplied', overflow);
  elsif p_action in ('sangue', 'cura') then
    if amount is null or night_or_turn is null then raise exception 'amount and turn are required' using errcode = '22023'; end if;
    resource_cost := amount;
    if p_action = 'cura' then
      if kind is null or kind not in ('contundente', 'letal', 'agravado') then raise exception 'specify damage type' using errcode = '22023'; end if;
      trait := 'dano_' || kind;
      current_damage := private.v3_number(sheet.values, trait);
      if amount > current_damage then raise exception 'insufficient damage to heal' using errcode = '23514'; end if;
      if kind = 'agravado' then
        if not manager then raise exception 'narrator confirmation required' using errcode = '42501'; end if;
        if note is null then raise exception 'record the day of rest' using errcode = '22023'; end if;
        if private.v3_number(sheet.values,'forca_vontade') - private.v3_number(sheet.values,'vontade_gasta') < amount - 1 then
          raise exception 'insufficient Willpower' using errcode = '23514';
        end if;
        if exists(select 1 from public.v20_operations o where o.sheet_id = p_sheet_id and o.action = 'cura'
                  and o.input->>'turn' = night_or_turn and o.input->>'kind' = 'agravado') then
          raise exception 'aggravated healing already recorded for this day' using errcode = '23514';
        end if;
        resource_cost := amount * 5;
        patch := jsonb_build_object('vontade_gasta', private.v3_number(sheet.values,'vontade_gasta') + amount - 1);
      end if;
      patch := patch || jsonb_build_object(trait, current_damage - amount);
    end if;
    select coalesce(sum(o.resource_cost), 0) into spent from public.v20_operations o
      where o.sheet_id = p_sheet_id and o.action in ('sangue','cura') and o.input->>'turn' = night_or_turn
        and o.input->>'kind' is distinct from 'agravado';
    if resource_cost > blood or (kind is distinct from 'agravado' and spent + resource_cost > blood_per_turn) then
      raise exception 'blood or turn limit exceeded' using errcode = '23514';
    end if;
    patch := patch || jsonb_build_object('pontos_sangue', blood - resource_cost);
  elsif p_action = 'alimentar' then
    if amount is null then raise exception 'feeding amount required' using errcode = '22023'; end if;
    applied := least(amount, greatest(0, max_blood - blood));
    patch := jsonb_build_object('pontos_sangue', blood + applied);
    result := jsonb_build_object('applied', applied, 'unapplied', amount - applied);
  elsif p_action = 'sangue_inicial' then
    if exists(select 1 from public.v20_operations o where o.sheet_id = p_sheet_id and o.action = 'sangue_inicial') or blood <> 0 then
      raise exception 'starting blood already established' using errcode = '23514';
    end if;
    if amount is not null and not manager then raise exception 'narrator confirmation required' using errcode = '42501'; end if;
    if amount > max_blood then raise exception 'generation blood limit exceeded' using errcode = '23514'; end if;
    applied := coalesce(amount, private.v3_d10());
    patch := jsonb_build_object('pontos_sangue', applied);
    result := jsonb_build_object('applied', applied);
  elsif p_action = 'acordar' then
    if night_or_turn is null then raise exception 'night identifier required' using errcode = '22023'; end if;
    if exists(select 1 from public.v20_operations o where o.sheet_id = p_sheet_id and o.action = 'acordar' and o.input->>'turn' = night_or_turn) then
      raise exception 'night already recorded' using errcode = '23514';
    end if;
    if blood > 0 then patch := jsonb_build_object('pontos_sangue', blood - 1);
    elsif marked < 7 then patch := jsonb_build_object('dano_letal', private.v3_number(sheet.values,'dano_letal') + 1);
    else life.state := 'torpor';
    end if;
  elsif p_action = 'torpor' then
    life.state := 'torpor';
  elsif p_action = 'morte_final' then
    life.state := 'final_death';
  elsif p_action = 'despertar' then
    if life.state <> 'torpor' or blood < 1 then raise exception 'awakening requires torpor and blood' using errcode = '23514'; end if;
    -- The narrator confirms any applicable rest period and awakening test in the receipt note.
    life.state := 'active';
  elsif p_action in ('laco_sangue', 'diablerie') then
    if subject_name is null then raise exception 'record the other character' using errcode = '22023'; end if;
    if p_action = 'laco_sangue' then
      if night_or_turn is null then raise exception 'night identifier required' using errcode = '22023'; end if;
      if exists(select 1 from public.v20_operations o where o.sheet_id = p_sheet_id and o.action = 'laco_sangue'
                and o.input->>'turn' = night_or_turn and lower(btrim(o.input->>'subject')) = lower(subject_name)) then
        raise exception 'blood bond already recorded for this night' using errcode = '23514';
      end if;
      select least(3, count(*)::integer + 1) into bond from public.v20_operations o
        where o.sheet_id = p_sheet_id and o.action = 'laco_sangue' and lower(btrim(o.input->>'subject')) = lower(subject_name);
      result := jsonb_build_object('subject', subject_name, 'blood_bond', bond);
    else
      result := jsonb_build_object('subject', subject_name, 'narrator_decision', note);
      if p_input ? 'target_generation' then
        -- V20 core p. 294. A reduction of several steps requires a gap of at least five generations.
        current_generation := 13 - private.v3_number(sheet.values, 'ant_geracao');
        victim_generation := (p_input->>'victim_generation')::integer;
        target_generation := (p_input->>'target_generation')::integer;
        if current_generation not between 8 and 13 or victim_generation >= current_generation
          or target_generation >= current_generation or target_generation < victim_generation
          or (current_generation - target_generation > 1 and current_generation - victim_generation < 5) then
          raise exception 'ineligible V20 generation reduction' using errcode = '22023';
        end if;
        result := result || jsonb_build_object('generation_before', current_generation,
          'generation_after', case when target_generation >= 8 then target_generation else current_generation end,
          'generation_applied', target_generation >= 8);
        if target_generation < 8 then
          result := result || jsonb_build_object('generation_limit', 8);
        else
          patch := jsonb_build_object('ant_geracao', 13 - target_generation);
        end if;
      end if;
    end if;
  else
    if roll_difficulty is null then raise exception 'test difficulty required' using errcode = '22023'; end if;
    select pool->'allowed'->'cases'->(sheet.values->>'trilha') into permitted_virtues
      from jsonb_array_elements(coalesce(template_schema->'creation_rules', '[]'::jsonb)) rules(rule)
      cross join lateral jsonb_array_elements(coalesce(rule->'pools', '[]'::jsonb)) pools(pool)
      where rule->>'type' = 'priority_points' and pool->>'id' = 'virtudes' limit 1;
    trait := case p_action
      when 'frenesi' then case when permitted_virtues ? 'instintos' then 'instintos' else 'autocontrole' end
      when 'rotschreck' then 'coragem'
      else case when permitted_virtues ? 'conviccao' then 'conviccao' else 'consciencia' end
    end;
    pool := least(10, greatest(0, private.v3_number(sheet.values, trait)));
    if trait in ('autocontrole', 'instintos') then pool := least(pool, blood); end if;
    select coalesce(array_agg(private.v3_d10()), array[]::integer[]) into dice from generate_series(1, pool);
    rolled := private.v20_read_dice(dice, roll_difficulty, false, false);
    applied := (rolled->>'successes')::integer;
    result := jsonb_build_object('roll', rolled, 'trait', trait);
    if p_action = 'frenesi' then
      if trait = 'instintos' then
        result := result || jsonb_build_object('controlled_frenzy', applied > 0);
      elsif applied + life.frenzy_successes >= 5 then
        life.frenzy_successes := 0;
        result := result || jsonb_build_object('overcame', true);
      elsif applied > 0 then
        life.frenzy_successes := life.frenzy_successes + applied;
        result := result || jsonb_build_object('resist_turns', applied);
      else
        life.frenzy_successes := 0;
        result := result || jsonb_build_object('entered_frenzy', true);
      end if;
    elsif p_action = 'rotschreck' then
      result := result || jsonb_build_object('entered_rotschreck', applied = 0);
    elsif applied = 0 then
      morality := case when private.v3_number(sheet.values,'trilha_nivel') > 0 then 'trilha_nivel' else 'humanidade' end;
      patch := jsonb_build_object(morality, greatest(0, private.v3_number(sheet.values, morality) - 1));
      if rolled->>'outcome' = 'botch' then
        patch := patch || jsonb_build_object(trait, greatest(0, private.v3_number(sheet.values, trait) - 1));
        result := result || jsonb_build_object('narrator_derangement', true);
      end if;
    end if;
  end if;

  if patch <> '{}'::jsonb then
    perform set_config('rpg.atomic_adjustment', 'on', true);
    perform set_config('rpg.v20_action', 'on', true);
    update public.character_sheets set values = values || patch where id = p_sheet_id returning * into sheet;
    perform set_config('rpg.v20_action', 'off', true);
    perform set_config('rpg.atomic_adjustment', 'off', true);
  end if;
  insert into public.v20_life_states (sheet_id, state, frenzy_successes)
  values (p_sheet_id, life.state, life.frenzy_successes)
  on conflict (sheet_id) do update set state = excluded.state, frenzy_successes = excluded.frenzy_successes;
  if p_action <> 'roll' then
    result := result || jsonb_build_object('sheet', to_jsonb(sheet), 'state', life.state, 'frenzy_successes', life.frenzy_successes);
  end if;
  insert into public.v20_operations (sheet_id, actor_id, operation_id, action, input, result, resource_cost)
  values (p_sheet_id, actor, p_operation_id, p_action, p_input, result, resource_cost);
  return result;
end;
$$;
revoke all on function public.v20_execute(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.v20_execute(uuid, uuid, text, jsonb) to authenticated;
