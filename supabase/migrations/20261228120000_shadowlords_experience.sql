-- Shadowlords: custos de XP. Só dados; as funções de EXP-02 já cobrem as bases.
-- Fonte: manual Shadowlords Mini System 3ª edição, página 63 (custos lidos no
-- livro, por isso needs_book_check é falso).
-- Campos numéricos usam per_dot (custo por nível comprado); só a habilidade, que é
-- item de coleção, usa flat. Habilidade fora de item_options é recusada pelo
-- gatilho character_sheets_validate_text_constraints.

insert into public.experience_cost_rules (system_key, category, basis, multiplier, new_cost, label, needs_book_check) values
  ('shadowlords', 'hit_points', 'per_dot', 1, null, 'Ponto de Vida', false),
  ('shadowlords', 'skill', 'flat', 2, null, 'Habilidade', false),
  ('shadowlords', 'defense', 'per_dot', 3, null, 'Defesa', false),
  ('shadowlords', 'attribute', 'per_dot', 4, null, 'Atributo', false),
  ('shadowlords', 'modifier', 'per_dot', 5, null, 'Modificador', false);

insert into public.experience_trait_categories (system_key, field_id, category)
select 'shadowlords', field_id, 'attribute' from unnest(array[
  'forca', 'agilidade', 'saude', 'inteligencia', 'sabedoria', 'personalidade']) as f(field_id)
union all
select 'shadowlords', field_id, 'modifier' from unnest(array[
  'mod_xp_forca', 'mod_xp_agilidade', 'mod_xp_saude', 'mod_xp_inteligencia', 'mod_xp_sabedoria', 'mod_xp_personalidade']) as f(field_id)
union all
select 'shadowlords', field_id, category from (values
  ('pv_xp', 'hit_points'), ('habilidades', 'skill'), ('defesa_xp', 'defense')) as f(field_id, category);
