-- SIS-03: o avanço de Mutantes & Malfeitores também é conferido no banco. A API confere em
-- backend/app/domain/mm_progression.py e os editores em shared/rules/mm-advance.ts, mas o
-- PostgREST, o sync do celular e as funções de ajuste gravam a ficha sem passar por eles.
-- As três versões leem os mesmos casos de shared/rules/mm-advance-cases.json.
--
-- Quem grava fora da regra: ninguém, como na API, que confere dono, mestre e jogador do
-- mesmo jeito. O mestre abre espaço somando pontos de poder ganhos (o jogador não os aumenta,
-- ver private.guard_managed_sheet_resources). Ficam de fora os caminhos que a API também não
-- confere: a restauração de versão e a criação (inclusive a restauração de backup), que têm
-- as próprias regras.

-- Soma e problemas de uma conferência linear; espelha linear_check_total.
create or replace function private.mm_check_total(p_check jsonb, p_values jsonb, out total numeric, out problems text[])
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  term jsonb;
  held jsonb;
  item text;
  points integer;
begin
  total := 0;
  problems := array[]::text[];
  for term in select value from jsonb_array_elements(p_check -> 'terms') loop
    held := p_values -> coalesce(term ->> 'field', term ->> 'collection');
    if held is null or jsonb_typeof(held) = 'null' then continue; end if;
    if term ->> 'field' is not null then
      if jsonb_typeof(held) <> 'number' or (held #>> '{}')::numeric <> trunc((held #>> '{}')::numeric) then
        problems := array_append(problems, (term ->> 'field') || ' precisa ser um número inteiro');
        continue;
      end if;
      total := total + (term ->> 'weight')::numeric * (held #>> '{}')::numeric;
      continue;
    end if;
    if jsonb_typeof(held) <> 'array' or exists (select 1 from jsonb_array_elements(held) as items(entry) where jsonb_typeof(items.entry) <> 'string') then
      problems := array_append(problems, (term ->> 'collection') || ' precisa conter textos');
      continue;
    end if;
    for item in select value from jsonb_array_elements_text(held) loop
      points := private.creation_item_points(item);
      if points = 0 then
        problems := array_append(problems, 'indique os pontos de ' || item || ' em ' || (term ->> 'collection'));
      end if;
      total := total + (term ->> 'weight')::numeric * points;
    end loop;
  end loop;
  problems := array(select problem from unnest(problems) with ordinality as listed(problem, position) group by problem order by min(position));
end;
$$;

-- Quanto a mudança empurra a conferência além do limite (0 quando não piora). Um problema novo
-- de preenchimento é recusado, para que um termo ilegível não passe por economia.
create or replace function private.mm_added_excess(p_check jsonb, p_allowance numeric, p_before jsonb, p_after jsonb)
returns numeric
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  old_total numeric;
  old_problems text[];
  new_total numeric;
  new_problems text[];
  added text[];
  term jsonb;
  field_id text;
  over numeric;
  ceiling numeric := (p_check ->> 'constant')::numeric + p_allowance;
begin
  select total, problems into old_total, old_problems from private.mm_check_total(p_check, p_before);
  select total, problems into new_total, new_problems from private.mm_check_total(p_check, p_after);
  added := array(select problem from unnest(new_problems) as problem where not problem = any(old_problems));
  for term in select value from jsonb_array_elements(p_check -> 'terms') loop
    field_id := term ->> 'field';
    if field_id is not null and coalesce(p_before -> field_id, 'null') <> coalesce(p_after -> field_id, 'null') then
      added := added || (select problems from private.mm_check_total(jsonb_build_object('terms', jsonb_build_array(term)), p_after));
    end if;
  end loop;
  if cardinality(added) > 0 then
    raise exception '%: %', p_check ->> 'label', array_to_string(array(
      select problem from unnest(added) with ordinality as listed(problem, position) group by problem order by min(position)), '; ')
      using errcode = '23514', hint = 'rpg.rule';
  end if;
  over := greatest(0, new_total - ceiling);
  return case when over > greatest(0, old_total - ceiling) then over else 0 end;
end;
$$;

-- Espelha validate_mm_advance: recusa só o que a mudança piora. Os pontos ganhos vêm de p_before.
create or replace function private.check_mm_advance(p_schema jsonb, p_before jsonb, p_after jsonb)
returns void
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  experience numeric;
  level jsonb;
  old_gained numeric;
  new_gained numeric;
  over numeric;
  rule_id text;
  check_row jsonb;
begin
  if coalesce(p_after -> 'np_inicial', 'null') <> coalesce(p_before -> 'np_inicial', 'null') then
    raise exception 'o nível de poder inicial não muda depois da criação' using errcode = '23514', hint = 'rpg.rule';
  end if;
  experience := case when jsonb_typeof(p_before -> 'experiencia') = 'number' then (p_before ->> 'experiencia')::numeric else 0 end;

  level := coalesce(p_after -> 'nivel_poder', 'null');
  if level <> coalesce(p_before -> 'nivel_poder', 'null') and jsonb_typeof(level) = 'number'
     and (level #>> '{}')::numeric <> trunc((level #>> '{}')::numeric) then
    raise exception 'o nível de poder precisa ser um número inteiro' using errcode = '23514', hint = 'rpg.rule';
  end if;
  old_gained := coalesce((p_before ->> 'nivel_poder')::numeric, 0) - coalesce((p_before ->> 'np_inicial')::numeric, 0);
  new_gained := coalesce((p_after ->> 'nivel_poder')::numeric, 0) - coalesce((p_after ->> 'np_inicial')::numeric, 0);
  if new_gained < 0 and new_gained < old_gained then
    raise exception 'o nível de poder não pode ficar abaixo do inicial' using errcode = '23514', hint = 'rpg.rule';
  end if;
  -- 15 pontos de poder ganhos por nível (POINTS_PER_LEVEL na API).
  if 15 * new_gained > experience and new_gained > old_gained then
    raise exception 'esse nível de poder pede % pontos de poder ganhos', trim_scale(15 * new_gained)
      using errcode = '23514', hint = 'rpg.rule';
  end if;

  -- O orçamento é contado em meios pontos, porque 1 ponto compra 2 graduações de perícia.
  for check_row in
    select listed_check.value
      from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]')) as rules(rule)
      cross join lateral jsonb_array_elements(rules.rule -> 'checks') as listed_check(value)
     where rules.rule ->> 'type' = 'linear_limits' and rules.rule ->> 'id' = 'pp_orcamento' and listed_check.value ->> 'id' = 'total'
  loop
    over := private.mm_added_excess(check_row, 2 * experience, p_before, p_after);
    if over > 0 then
      raise exception 'faltam % pontos de poder para essa compra', replace(trim_scale(over / 2.0)::text, '.', ',')
        using errcode = '23514', hint = 'rpg.rule';
    end if;
  end loop;
  foreach rule_id in array array['np_pericias', 'np_defesas', 'np_ataques'] loop
    for check_row in
      select listed_check.value
        from jsonb_array_elements(coalesce(p_schema -> 'creation_rules', '[]')) as rules(rule)
        cross join lateral jsonb_array_elements(rules.rule -> 'checks') as listed_check(value)
       where rules.rule ->> 'type' = 'linear_limits' and rules.rule ->> 'id' = rule_id
    loop
      over := private.mm_added_excess(check_row, 0, p_before, p_after);
      if over > 0 then
        raise exception '%: passou % do limite do nível de poder', check_row ->> 'label', trim_scale(over)
          using errcode = '23514', hint = 'rpg.rule';
      end if;
    end loop;
  end loop;
end;
$$;

create or replace function private.guard_mm_advance()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  new_schema jsonb;
  old_schema jsonb;
begin
  if new.values is not distinct from old.values and new.template_id is not distinct from old.template_id then
    return new;
  end if;
  select schema into new_schema from public.system_templates where id = new.template_id;
  if new.template_id is distinct from old.template_id then
    -- Trocar de modelo, gravar e voltar escaparia da conferência; a API não troca o modelo.
    -- O jogador já não troca (guard_managed_sheet_resources); aqui vale para o mestre.
    select schema into old_schema from public.system_templates where id = old.template_id;
    if 'mutantes-malfeitores' in (old_schema ->> 'system_key', new_schema ->> 'system_key') then
      raise exception 'o modelo de uma ficha de Mutantes & Malfeitores não muda depois da criação'
        using errcode = '23514', hint = 'rpg.rule';
    end if;
    return new;
  end if;
  if new_schema ->> 'system_key' is distinct from 'mutantes-malfeitores' then return new; end if;
  -- restore_character_sheet_version regrava um retrato já aceito; o PostgREST não liga esta marca.
  if coalesce(current_setting('rpg.sheet_restored_from', true), '') <> '' then return new; end if;
  perform private.check_mm_advance(new_schema, old.values, new.values);
  return new;
end;
$$;

revoke all on function private.mm_check_total(jsonb, jsonb) from public;
revoke all on function private.mm_added_excess(jsonb, numeric, jsonb, jsonb) from public;
revoke all on function private.check_mm_advance(jsonb, jsonb, jsonb) from public;
revoke all on function private.guard_mm_advance() from public;
grant execute on function private.mm_check_total(jsonb, jsonb) to authenticated;
grant execute on function private.mm_added_excess(jsonb, numeric, jsonb, jsonb) to authenticated;
grant execute on function private.check_mm_advance(jsonb, jsonb, jsonb) to authenticated;

create trigger character_sheets_validate_mm_advance
  before update of values, template_id on public.character_sheets
  for each row execute function private.guard_mm_advance();
