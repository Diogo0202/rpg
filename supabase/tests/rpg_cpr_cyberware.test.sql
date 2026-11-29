begin;
select plan(10);

-- Cyberpunk RED: weighted skill budget and implants with Humanity. Mirrors the cyberpunk-red starter in miniature.
create function pg_temp.cpr_schema() returns jsonb language sql as $$
  select '{"fields":[{"id":"nome","kind":"text"},{"id":"emp","kind":"number"},{"id":"humanidade","kind":"number"},
     {"id":"briga","kind":"number"},{"id":"tiro_automatico","kind":"number"},{"id":"implantes","kind":"collection"}],
    "creation_rules":[
      {"type":"weighted_budget","id":"pericias","label":"Perícias","fields":["briga","tiro_automatico"],
       "weights":{"briga":1,"tiro_automatico":2},"budget":10,"exact":true},
      {"type":"cyberware_picks","id":"implantes","label":"Implantes","collection":"implantes","humanity_field":"humanidade",
       "humanity_from":"emp","humanity_per_point":10,"fields":["humanidade"],"allow_homebrew":true,"budget":1000,
       "catalog":[{"name":"Conector Neural","category":"neural","install":"clinica","humanity_loss":7,"cost":500,"slots":5},
                  {"name":"Sandevistan","category":"neural","install":"clinica","humanity_loss":7,"cost":500,"requires":"Conector Neural"},
                  {"name":"Ciberolho","category":"optico","install":"clinica","humanity_loss":7,"cost":100,"slots":3},
                  {"name":"Visão Noturna/IV/UV","category":"optico","install":"clinica","humanity_loss":3,"cost":500,"requires":"Ciberolho","slot_cost":2}]}]}'::jsonb
$$;

create function pg_temp.violations(p_values jsonb) returns text[] language sql as $$
  select private.creation_rule_violations(pg_temp.cpr_schema(), p_values)
$$;

select lives_ok($$select private.validate_template_creation_rules(pg_temp.cpr_schema())$$, 'the two new rule types validate');
select throws_ok($$select private.validate_template_creation_rules(jsonb_set(pg_temp.cpr_schema(), '{creation_rules,1,humanity_field}', '"nome"'))$$,
  '22023', null, 'humanity must point at a number field');
select is(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":46,"briga":6,"tiro_automatico":2,"implantes":["Conector Neural","Sandevistan"]}'),
  array[]::text[], 'budgets, foundation and humanity agree');
select ok('pericias' = any(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":46,"briga":4,"tiro_automatico":2,"implantes":["Conector Neural","Sandevistan"]}')),
  'skills that do not spend the weighted budget are refused');
select ok('implantes' = any(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":60,"briga":6,"tiro_automatico":2,"implantes":["Conector Neural","Sandevistan"]}')),
  'humanity that ignores the implants is refused');
select ok('implantes' = any(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":53,"briga":6,"tiro_automatico":2,"implantes":["Sandevistan"]}')),
  'an option without its foundation is refused');
select ok('implantes' = any(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":47,"briga":6,"tiro_automatico":2,"implantes":["Ciberolho","Visão Noturna/IV/UV","Visão Noturna/IV/UV"]}')),
  'options beyond the foundation slots are refused');
select is(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":46,"briga":6,"tiro_automatico":2,"implantes":["Conector Neural","Remendo-19 (PH 7, 300eb, membros, requer Conector Neural)"]}'),
  array[]::text[], 'a homebrew implant in the agreed format counts its humanity and price');
select ok('implantes' = any(pg_temp.violations('{"nome":"Sabina","emp":6,"humanidade":46,"briga":6,"tiro_automatico":2,"implantes":["Conector Neural","Remendo-19 (PH 7, 900eb, membros)"]}')),
  'implants above the budget are refused');

-- Chips need the Chipware Socket but take no slots (slot_cost 0); the socket takes none of the Neural Link either.
select is(private.creation_rule_violations(
  jsonb_set(pg_temp.cpr_schema(), '{creation_rules,1,catalog}', (pg_temp.cpr_schema() #> '{creation_rules,1,catalog}') || '[
    {"name":"Soquete de Chipware","category":"neural","install":"clinica","humanity_loss":7,"cost":0,"requires":"Conector Neural","slot_cost":0,"slots":1},
    {"name":"Chip de Memória","category":"neural","install":"clinica","humanity_loss":0,"cost":0,"requires":"Soquete de Chipware","slot_cost":0}]'::jsonb),
  '{"nome":"Sabina","emp":6,"humanidade":39,"briga":6,"tiro_automatico":2,"implantes":["Conector Neural","Sandevistan","Soquete de Chipware","Chip de Memória","Chip de Memória"]}'),
  array[]::text[], 'chips fit a one-slot socket because they take no slots');

select * from finish();
rollback;
