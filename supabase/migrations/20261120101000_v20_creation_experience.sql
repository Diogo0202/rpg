-- V20 core, character creation and experience (Drive 1NfZBIYirNSnWGgc2SDGKc4PS6LYdSjkP).
-- Count only eligible dots against the initial budgets. All purchased dots count against bonus points.
create or replace function private.priority_point_violations(p_schema jsonb, p_values jsonb)
returns text[]
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  rule jsonb;
  pool jsonb;
  pool_group jsonb;
  field_id text;
  field_value numeric;
  base numeric;
  permitted jsonb;
  has_allowed boolean;
  initial_only boolean;
  initial_max numeric;
  overrides jsonb;
  field_base numeric;
  field_allowed boolean;
  total_spent numeric;
  selected text;
  group_spent numeric;
  spent numeric[];
  budgets numeric[];
  sorted_spent numeric[];
  sorted_budgets numeric[];
  bonus numeric;
  available numeric;
  bad boolean;
  index integer;
  violations text[] := array[]::text[];
begin
  for rule in select value from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]'::jsonb))
               where value ->> 'type' = 'priority_points' loop
    bad := false;
    bonus := 0;
    if exists (select 1 from jsonb_array_elements_text(rule -> 'fields') as ids(id)
                where p_values ? ids.id and jsonb_typeof(p_values -> ids.id) <> 'number') then
      violations := array_append(violations, rule ->> 'id');
      continue;
    end if;
    for pool in select value from jsonb_array_elements(rule -> 'pools') loop
      base := coalesce((pool ->> 'base')::numeric, 0) + coalesce((
        select sum(coalesce((p_values ->> source.id)::numeric, 0))
          from jsonb_array_elements_text(coalesce(pool -> 'base_from', '[]'::jsonb)) as source(id)), 0) + coalesce((
        select sum(coalesce((p_values ->> source.id)::numeric, 0))
          from (select value as id from jsonb_array_elements_text(coalesce(pool -> 'base_from_highest', '[]'::jsonb))
                order by coalesce((p_values ->> value)::numeric, 0) desc
                limit coalesce((pool ->> 'highest_count')::integer, 0)) as source), 0);
      has_allowed := coalesce(jsonb_typeof(pool -> 'allowed') = 'object', false);
      permitted := '[]'::jsonb;
      if has_allowed then
        selected := case when jsonb_typeof(p_values -> (pool -> 'allowed' ->> 'field')) = 'string'
                         then p_values ->> (pool -> 'allowed' ->> 'field') end;
        permitted := coalesce(case when selected is not null then pool -> 'allowed' -> 'cases' -> selected end, '[]'::jsonb);
        selected := p_values ->> (pool -> 'allowed' -> 'extra' ->> 'field');
        permitted := permitted || coalesce(pool -> 'allowed' -> 'extra' -> 'cases' -> selected, '[]'::jsonb);
      end if;
      initial_only := coalesce((pool -> 'allowed' ->> 'initial_only')::boolean, false);
      initial_max := (pool ->> 'initial_max')::numeric;
      overrides := pool -> 'base_overrides' -> 'cases' -> (p_values ->> (pool -> 'base_overrides' ->> 'field'));
      spent := array[]::numeric[];
      total_spent := 0;
      for pool_group in select value from jsonb_array_elements(pool -> 'groups') loop
        group_spent := 0;
        for field_id in select value from jsonb_array_elements_text(pool_group -> 'fields') loop
          field_value := coalesce((p_values ->> field_id)::numeric, 0);
          field_base := coalesce((overrides ->> field_id)::numeric, base);
          field_allowed := not has_allowed or (permitted ? field_id);
          if field_value <> trunc(field_value) or field_value < field_base
             or (not field_allowed and not initial_only and field_value <> field_base) then
            bad := true;
          end if;
          total_spent := total_spent + field_value - field_base;
          if field_allowed then
            group_spent := group_spent + greatest(0, least(field_value, initial_max) - field_base);
          end if;
        end loop;
        spent := array_append(spent, group_spent);
      end loop;
      budgets := array(select (budget.value #>> '{}')::numeric from jsonb_array_elements(pool -> 'budgets') as budget(value));
      bonus := bonus + (total_spent
                        - (select coalesce(sum(item), 0) from unnest(budgets) as item)) * (pool ->> 'cost')::numeric;
      sorted_spent := array(select item from unnest(spent) as item order by item desc);
      sorted_budgets := array(select item from unnest(budgets) as item order by item desc);
      for index in 1 .. cardinality(sorted_budgets) loop
        if sorted_spent[index] < sorted_budgets[index] then bad := true; end if;
      end loop;
    end loop;
    -- V3: Merits cost freebies; Flaws add them up to the cap.
    available := (rule ->> 'freebies')::numeric;
    if jsonb_typeof(rule -> 'freebie_items') = 'object' then
      bonus := bonus + coalesce((select sum(private.collection_item_points_total(p_values, spend.id))
                                   from jsonb_array_elements_text(coalesce(rule -> 'freebie_items' -> 'spend', '[]'::jsonb)) as spend(id)), 0);
      if jsonb_typeof(rule -> 'freebie_items' -> 'earn') = 'object' then
        available := available + least((rule -> 'freebie_items' -> 'earn' ->> 'max')::numeric,
          private.collection_item_points_total(p_values, rule -> 'freebie_items' -> 'earn' ->> 'collection'));
      end if;
    end if;
    if coalesce((rule ->> 'exact')::boolean, true) then
      if bonus <> available then bad := true; end if;
    elsif bonus > available then
      bad := true;
    end if;
    if bad then violations := array_append(violations, rule ->> 'id'); end if;
  end loop;
  return violations;
end;
$$;
revoke all on function private.priority_point_violations(jsonb, jsonb) from public;
grant execute on function private.priority_point_violations(jsonb, jsonb) to authenticated;

insert into public.experience_cost_rules (system_key, category, basis, multiplier, new_cost, label) values
  ('vampire-v20', 'attribute', 'current', 4, null, 'Atributo'),
  ('vampire-v20', 'skill', 'current', 2, 3, 'Habilidade'),
  ('vampire-v20', 'clan_discipline', 'current', 5, 10, 'Disciplina de clã'),
  ('vampire-v20', 'out_of_clan_discipline', 'current', 7, 10, 'Disciplina externa'),
  ('vampire-v20', 'caitiff_discipline', 'current', 6, 10, 'Disciplina de Caitiff'),
  ('vampire-v20', 'secondary_path', 'current', 4, 7, 'Trilha secundária'),
  ('vampire-v20', 'virtue', 'current', 2, null, 'Virtude'),
  ('vampire-v20', 'humanity', 'current', 2, null, 'Humanidade / Trilha'),
  ('vampire-v20', 'willpower', 'current', 1, null, 'Força de Vontade');

insert into public.experience_trait_categories (system_key, field_id, category)
select 'vampire-v20', field_id, category from (values
  ('forca', 'attribute'),
  ('destreza', 'attribute'),
  ('vigor', 'attribute'),
  ('carisma', 'attribute'),
  ('manipulacao', 'attribute'),
  ('aparencia', 'attribute'),
  ('percepcao', 'attribute'),
  ('inteligencia', 'attribute'),
  ('raciocinio', 'attribute'),
  ('prontidao', 'skill'),
  ('esportes', 'skill'),
  ('presciencia', 'skill'),
  ('briga', 'skill'),
  ('empatia', 'skill'),
  ('expressao', 'skill'),
  ('intimidacao', 'skill'),
  ('lideranca', 'skill'),
  ('manha', 'skill'),
  ('labia', 'skill'),
  ('empatia_animais', 'skill'),
  ('oficios', 'skill'),
  ('conducao', 'skill'),
  ('etiqueta', 'skill'),
  ('armas_de_fogo', 'skill'),
  ('furto', 'skill'),
  ('armas_brancas', 'skill'),
  ('performance', 'skill'),
  ('furtividade', 'skill'),
  ('sobrevivencia', 'skill'),
  ('academicos', 'skill'),
  ('computador', 'skill'),
  ('financas', 'skill'),
  ('investigacao', 'skill'),
  ('direito', 'skill'),
  ('medicina', 'skill'),
  ('ocultismo', 'skill'),
  ('politica', 'skill'),
  ('ciencia', 'skill'),
  ('tecnologia', 'skill'),
  ('disc_animalismo', 'discipline'),
  ('disc_auspicios', 'discipline'),
  ('disc_rapidez', 'discipline'),
  ('disc_quimerismo', 'discipline'),
  ('disc_demencia', 'discipline'),
  ('disc_dominacao', 'discipline'),
  ('disc_fortitude', 'discipline'),
  ('disc_necromancia', 'discipline'),
  ('disc_ofuscacao', 'discipline'),
  ('disc_tenebrosidade', 'discipline'),
  ('disc_potencia', 'discipline'),
  ('disc_presenca', 'discipline'),
  ('disc_metamorfose', 'discipline'),
  ('disc_quietus', 'discipline'),
  ('disc_serpentis', 'discipline'),
  ('disc_taumaturgia', 'discipline'),
  ('disc_vicissitude', 'discipline'),
  ('disc_feiticaria_assamita', 'discipline'),
  ('disc_bardo', 'discipline'),
  ('disc_daimoinon', 'discipline'),
  ('disc_voo', 'discipline'),
  ('disc_koldunismo', 'discipline'),
  ('disc_melpomine', 'discipline'),
  ('disc_mytherceria', 'discipline'),
  ('disc_obeah', 'discipline'),
  ('disc_ogham', 'discipline'),
  ('disc_sanguinus', 'discipline'),
  ('disc_spiritus', 'discipline'),
  ('disc_temporis', 'discipline'),
  ('disc_thanatose', 'discipline'),
  ('disc_valeren', 'discipline'),
  ('disc_visceratika', 'discipline'),
  ('consciencia', 'virtue'),
  ('conviccao', 'virtue'),
  ('autocontrole', 'virtue'),
  ('instintos', 'virtue'),
  ('coragem', 'virtue'),
  ('humanidade', 'humanity'),
  ('trilha_necromancia_secundaria', 'secondary_path'),
  ('trilha_taumaturgia_secundaria', 'secondary_path'),
  ('forca_vontade', 'willpower')
) as traits(field_id, category);

alter function private.quote_advance_for(jsonb, jsonb, text, integer, text) rename to quote_advance_for_standard;

create function private.quote_advance_for(
  p_schema jsonb, p_values jsonb, p_trait text, p_target integer, p_item text
) returns jsonb language plpgsql stable security invoker
set search_path = pg_catalog, public, private as $$
declare
  discipline text;
  selected_path text;
  trait_limit jsonb;
  discipline_options jsonb;
  clan text := p_values->>'cla';
begin
  if p_schema->>'system_key' = 'vampire-v20' then
    if p_trait = 'disc_bardo' and p_values->>'ordem_v20' is distinct from 'Filhos de Osíris' then
      raise exception 'Bardo requires the Children of Osiris order' using errcode = '23514';
    end if;
    if p_trait in ('trilha_necromancia_secundaria', 'trilha_taumaturgia_secundaria') then
      discipline := case when p_trait = 'trilha_necromancia_secundaria' then 'necromancia' else 'taumaturgia' end;
      selected_path := btrim(p_values->>('nome_trilha_' || discipline));
      if coalesce(selected_path, '') = '' or private.v3_number(p_values, 'disc_' || discipline) < p_target then
        raise exception 'choose a secondary path and raise the corresponding Discipline first' using errcode = '22023';
      end if;
    end if;
    for trait_limit in
      select coalesce(chosen.limits, rule->'default')->'ranges'->p_trait
        from jsonb_array_elements(coalesce(p_schema->'creation_rules', '[]'::jsonb)) rules(rule)
        left join lateral (
          select value as limits from jsonb_array_elements(coalesce(rule->'cases', '[]'::jsonb))
            where (value->'equals') ? (p_values->>(rule->>'field')) limit 1
        ) chosen on true
        where rule->>'type' = 'select_ranges' and jsonb_typeof(p_values->(rule->>'field')) = 'string'
    loop
      if p_target not between (trait_limit->>'min')::numeric and (trait_limit->>'max')::numeric then
        raise exception 'trait % is outside the selected V20 profile limits', p_trait using errcode = '23514';
      end if;
    end loop;
    if p_trait like 'disc_%' then
      select pool->'allowed' into discipline_options
        from jsonb_array_elements(coalesce(p_schema->'creation_rules','[]'::jsonb)) rules(rule)
        cross join lateral jsonb_array_elements(coalesce(rule->'pools','[]'::jsonb)) pools(pool)
        where rule->>'type' = 'priority_points' and pool->>'id' = 'disciplinas' and pool->'allowed'->>'field' = 'cla'
        limit 1;
      if discipline_options->'unaffiliated' ? clan then
        -- Reuse the existing Caitiff cost path for sect variants without a clan.
        p_values := jsonb_set(p_values, '{cla}', '"Caitiff"');
      elsif clan is not null
        and discipline_options->'extra'->'cases'->(p_values->>(discipline_options->'extra'->>'field')) ? p_trait then
        -- The normal calculator recognizes declared V20 clan disciplines from the pool.
        p_schema := jsonb_set(p_schema, '{creation_rules}', p_schema->'creation_rules' ||
          jsonb_build_array(jsonb_build_object('type','priority_points','pools',jsonb_build_array(
            jsonb_build_object('allowed',jsonb_build_object('field','cla','cases',
              jsonb_build_object(clan,jsonb_build_array(p_trait))))))));
      end if;
    end if;
  end if;
  return private.quote_advance_for_standard(p_schema, p_values, p_trait, p_target, p_item);
end;
$$;
revoke all on function private.quote_advance_for(jsonb, jsonb, text, integer, text) from public;
grant execute on function private.quote_advance_for(jsonb, jsonb, text, integer, text) to authenticated;

create function private.v20_sheet_tracks_guard()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private, auth as $$
declare
  key text;
  starting jsonb := '{"pontos_sangue":0,"vontade_gasta":0,"experiencia":0,"dano_contundente":0,
    "dano_letal":0,"dano_agravado":0,"em_frenesi":false,"em_rotschreck":false,"torpor":false,"morte_final":false}';
begin
  if not exists(select 1 from public.system_templates t where t.id = new.template_id
      and t.campaign_id = new.campaign_id and t.status = 'approved' and t.schema->>'system_key' = 'vampire-v20') then
    return new;
  end if;
  if private.v3_number(new.values, 'disc_bardo') > 0 and new.values->>'ordem_v20' is distinct from 'Filhos de Osíris' then
    raise exception 'Bardo requires the Children of Osiris order' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    for key in select jsonb_object_keys(starting) loop
      if new.values ? key and new.values->key is distinct from starting->key then
        raise exception 'invalid V20 starting value for %', key using errcode = '23514';
      end if;
    end loop;
    return new;
  end if;
  if old.template_id is distinct from new.template_id then
    raise exception 'create a V20 sheet instead of switching templates' using errcode = '23514';
  end if;
  if auth.uid() is not null and current_setting('rpg.v20_action', true) is distinct from 'on'
      and not private.can_manage_campaign(new.campaign_id) then
    for key in select jsonb_object_keys((starting - 'experiencia') || '{"ant_geracao":0}') loop
      if new.values->key is distinct from old.values->key then
        raise exception 'use V20 actions to adjust %', key using errcode = '42501';
      end if;
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function private.v20_sheet_tracks_guard() from public;
create trigger a_v20_sheet_tracks before insert or update of template_id, values on public.character_sheets
for each row execute function private.v20_sheet_tracks_guard();
