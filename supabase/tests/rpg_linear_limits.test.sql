begin;
select plan(48);

insert into auth.users (id, aud, role, email)
values ('1a000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'linear-master@example.test');
insert into public.campaigns (id, owner_id, name)
values ('2a000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001', 'Linear Campaign');

-- Budget: 4 x forca + per + 2 x (vantagens + poderes) = 30 x np. Limit: forca + per - nivel <= 10.
create temporary table linear_schema (schema jsonb);
insert into linear_schema values ('{"fields":[{"id":"nome","kind":"text"},
   {"id":"np","kind":"number"},{"id":"nivel","kind":"number"},{"id":"forca","kind":"number"},{"id":"per","kind":"number"},
   {"id":"vantagens","kind":"collection"},{"id":"poderes","kind":"collection"}],
  "creation_rules":[
   {"type":"linear_limits","id":"orcamento","label":"Orçamento","fields":["forca","per","np","nivel"],"checks":[
     {"id":"total","label":"Total","relation":"equal","constant":0,"terms":[{"weight":4,"field":"forca"},{"weight":1,"field":"per"},
       {"weight":2,"collection":"vantagens"},{"weight":2,"collection":"poderes"},{"weight":-30,"field":"np"}]},
     {"id":"np","label":"NP","relation":"equal","constant":0,"terms":[{"weight":1,"field":"nivel"},{"weight":-1,"field":"np","collection":null}]}]},
   {"type":"linear_limits","id":"limites","label":"Limites","fields":["forca","nivel","per"],"checks":[
     {"id":"pericia","label":"Perícia","relation":"max","constant":10,"terms":[{"weight":1,"field":"forca"},{"weight":1,"field":"per"},{"weight":-1,"field":"nivel"}]}]},
   {"type":"group_sum","id":"soma","label":"Soma","fields":["forca"],"max":20}]}');

select lives_ok($$insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
  values ('3a000000-0000-0000-0000-000000000001', '2a000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001',
  'Linear Template', 'approved', (select schema from linear_schema))$$, 'linear_limits is accepted beside another rule type');

create function pg_temp.shape(p_path text[], p_value jsonb) returns void language sql as $$
  select private.validate_template_creation_rules(jsonb_set((select schema from linear_schema), p_path, p_value))
$$;

select throws_ok($$select pg_temp.shape('{creation_rules,0,checks}', '[]')$$, '22023', null, 'a rule needs a check');
select throws_ok($$select pg_temp.shape('{creation_rules,0,checks}', (select jsonb_agg(jsonb_build_object('id', 'c' || n, 'relation', 'max', 'constant', 0,
  'terms', '[{"weight":1,"field":"forca"}]'::jsonb)) from generate_series(1, 61) as n))$$, '22023', null, 'at most 60 checks');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms}', '[]')$$, '22023', null, 'a check needs a term');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms}', (select jsonb_agg('{"weight":1,"collection":"poderes"}'::jsonb) from generate_series(1, 101)))$$,
  '22023', null, 'at most 100 terms');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0,weight}', '0')$$, '22023', null, 'weight zero is refused');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0,weight}', '101')$$, '22023', null, 'weight stays within 100');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0,weight}', '1.5')$$, '22023', null, 'weight is an integer');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0,weight}', '"1"')$$, '22023', null, 'weight is a number');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,constant}', '10001')$$, '22023', null, 'constant stays within 10000');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,constant}', '"10"')$$, '22023', null, 'constant is a number');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,relation}', '"min"')$$, '22023', null, 'only max and equal');
select throws_ok($$select pg_temp.shape('{creation_rules,0,checks,1,id}', '"total"')$$, '22023', null, 'check ids are unique');
select throws_ok($$select pg_temp.shape('{creation_rules,0,checks,1,id}', '"n"')$$, '22023', null, 'a check id has at least two characters');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0}', '{"weight":1,"field":"forca","collection":"poderes"}')$$,
  '22023', null, 'a term cites one source only');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0}', '{"weight":1}')$$, '22023', null, 'a term cites a source');
select throws_ok($$select pg_temp.shape('{creation_rules,1,checks,0,terms,0,field}', '"nome"')$$, '22023', null, 'a field term is a number field');
select throws_ok($$select pg_temp.shape('{creation_rules,0,checks,0,terms,2,collection}', '"forca"')$$, '22023', null, 'a collection term is a collection');
select throws_ok($$select pg_temp.shape('{creation_rules,1,fields}', '["forca","nivel"]')$$, '22023', null, 'fields lists every cited field');
select throws_ok($$select pg_temp.shape('{creation_rules,1,fields}', '["forca","nivel","per","np"]')$$, '22023', null, 'fields lists no other field');
select throws_ok($$select pg_temp.shape('{creation_rules,1,id}', '"orcamento"')$$, '22023', null, 'rule ids stay unique between linear rules');
select throws_ok($$select pg_temp.shape('{creation_rules,2,id}', '"orcamento"')$$, '22023', null, 'rule ids stay unique across types');
select throws_ok($$select pg_temp.shape('{creation_rules,2,type}', '"unknown"')$$, '22023', null, 'other types are still validated');

-- forca 2, np 10, nivel 10: 8 + 280 + 2 x (2 + 4) = 300.
create temporary table linear_values (values jsonb);
insert into linear_values values ('{"nome":"A","np":10,"nivel":10,"forca":2,"per":18,
  "vantagens":["Ataque Poderoso (1)","Iniciativa Aprimorada 1 (1)"],"poderes":["Voo: Voo 2 (4)"]}');
update linear_values set values = values || '{"per":280}';
update linear_schema set schema = jsonb_set(schema, '{creation_rules,1,checks,0,constant}', '272');
update public.system_templates set schema = (select schema from linear_schema) where id = '3a000000-0000-0000-0000-000000000001';

create function pg_temp.violations(p_changes jsonb) returns text[] language sql as $$
  select private.creation_rule_violations((select schema from linear_schema), (select values from linear_values) || p_changes)
$$;

select is(pg_temp.violations('{}'), array[]::text[], 'an exact budget within the limits passes');
select is(pg_temp.violations('{"per":281}'), array['orcamento', 'limites'], 'over the budget and over the maximum');
select is(pg_temp.violations('{"per":279}'), array['orcamento'], 'equal refuses a total under the constant');
select is(pg_temp.violations('{"nivel":11}'), array['orcamento'], 'the second check of a rule is read');
select is(pg_temp.violations('{"nivel":9}'), array['orcamento', 'limites'], 'the limit follows the level');
select is(pg_temp.violations('{"poderes":["Voo: Voo 2"]}'), array['orcamento'], 'an item without cost is refused');
select is(private.linear_limit_violations(jsonb_set((select schema from linear_schema), '{creation_rules,0,checks,0,relation}', '"max"'),
  (select values from linear_values) || '{"poderes":["Voo (4)","Sentidos"]}'), array['orcamento'], 'a free item violates even under a maximum');
select is(pg_temp.violations('{"poderes":["Voo (100)"]}'), array['orcamento'], 'a three digit cost counts as no cost');
select is(pg_temp.violations('{"poderes":"Voo (4)"}'), array['orcamento'], 'a collection that is not a list violates');
select is(pg_temp.violations('{"poderes":[4]}'), array['orcamento'], 'a collection item that is not text violates');
select is(pg_temp.violations('{"poderes":{"a":"(4)"}}'), array['orcamento'], 'a collection object violates');
select is(pg_temp.violations('{"forca":"2"}'), array['soma', 'orcamento', 'limites'], 'a text number violates');
select is(pg_temp.violations('{"forca":2.5,"per":278}'), array['orcamento', 'limites'], 'a fraction violates');
select is(pg_temp.violations('{"forca":true}'), array['soma', 'orcamento', 'limites'], 'a boolean violates');
select is(private.linear_limit_violations((select schema from linear_schema), (select values from linear_values) || '{"per":1e100000}'),
  array['orcamento', 'limites'], 'a huge number violates without an overflow error');
select is(pg_temp.violations('{"forca":2.0}'), array[]::text[], 'an integral decimal is accepted');
select is(pg_temp.violations('{"poderes":null,"per":288}'), array['limites'], 'a null collection counts as zero');
select is(private.linear_limit_violations((select schema from linear_schema), '{}'), array[]::text[], 'missing fields count as zero');
select is(private.linear_limit_violations((select schema from linear_schema), '{"np":null,"forca":null,"vantagens":null}'),
  array[]::text[], 'nulls count as zero');

select lives_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values)
  values ('2a000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001',
  'Válida', (select values from linear_values))$$, 'a sheet within the rules is created');
select throws_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values)
  values ('2a000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001',
  'Cara', (select values from linear_values) || '{"nivel":11}')$$, '23514', 'creation rules violated: orcamento', 'the insert is blocked');
select throws_ok($$insert into public.character_sheets (campaign_id, template_id, owner_id, name, values)
  values ('2a000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001',
  'Hostil', (select values from linear_values) || '{"vantagens":["Sem custo"]}')$$, '23514', 'creation rules violated: orcamento',
  'an item without cost blocks the insert');

-- The older rule types behave as before.
select is(private.creation_rule_violations('{"creation_rules":[{"type":"group_sum","id":"soma","fields":["forca"],"max":3}]}', '{"forca":4}'),
  array['soma'], 'group_sum still violates on its own');
select is(private.creation_rule_violations('{"creation_rules":[{"type":"group_sum","id":"soma","fields":["forca"],"max":3}]}', '{"forca":3}'),
  array[]::text[], 'group_sum still passes on its own');
select throws_ok($$select private.validate_template_creation_rules('{"fields":[{"id":"forca","kind":"number"}],
  "creation_rules":[{"type":"group_sum","id":"soma","fields":[]}]}')$$, '22023', null, 'other types still require fields');

select * from finish();
rollback;
