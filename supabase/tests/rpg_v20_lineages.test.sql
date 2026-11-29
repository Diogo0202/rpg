begin;
select plan(13);
create temporary table v20_lineage_fixture(schema jsonb);
insert into v20_lineage_fixture values ('{
  "system_key":"vampire-v20",
  "fields":[
    {"id":"disc_voo","kind":"number","max":5},
    {"id":"disc_visceratika","kind":"number","max":5},
    {"id":"disc_animalismo","kind":"number","max":5},
    {"id":"disc_bardo","kind":"number","max":5},
    {"id":"aparencia","kind":"number","max":5},
    {"id":"ant_geracao","kind":"number","max":5},
    {"id":"ant_dominio","kind":"number","max":5}
  ],
  "creation_rules":[
    {"type":"priority_points","id":"disciplinas_v20","freebies":0,"exact":true,
     "fields":["disc_voo","disc_visceratika","disc_animalismo","disc_bardo"],
     "pools":[{"id":"disciplinas","base":0,"cost":7,"budgets":[3],
       "groups":[{"fields":["disc_voo","disc_visceratika","disc_animalismo","disc_bardo"]}],
       "allowed":{"field":"cla","initial_only":true,
                  "cases":{"Gárgulas":["disc_voo","disc_visceratika"],"Caitiff":["disc_animalismo"],"Panders":["disc_animalismo"]},
                  "unaffiliated":["Caitiff","Panders"],
                  "extra":{"field":"ordem_v20","cases":{"Filhos de Osíris":["disc_bardo"]}}},
       "base_overrides":{"field":"cla","cases":{"Gárgulas":{"disc_voo":1}}}}]},
    {"type":"select_ranges","id":"limites_de_linhagem","field":"cla","cases":[
       {"equals":["Caitiff"],"ranges":{"disc_voo":{"min":0,"max":0}}},
       {"equals":["Gárgulas"],"ranges":{"aparencia":{"min":0,"max":0}}},
       {"equals":["Panders"],"ranges":{"ant_geracao":{"min":0,"max":4}}}]}
  ]
}');
select is((select private.priority_point_violations(schema,
  '{"cla":"Gárgulas","disc_voo":1,"disc_visceratika":3}') from v20_lineage_fixture),
  array[]::text[],'Gargoyle Flight has a free base dot outside the three Discipline dots');
select is((select private.priority_point_violations(schema,
  '{"cla":"Gárgulas","disc_voo":1,"disc_visceratika":2}') from v20_lineage_fixture),
  array['disciplinas_v20'],'Gargoyle Flight does not buy a free initial allocation point');
select is((select private.select_range_violations(schema,
  '{"cla":"Caitiff","disc_voo":1}') from v20_lineage_fixture),
  array['limites_de_linhagem'],'a declared unavailable discipline stays unavailable despite bonus dots');
select is((select private.quote_advance_for(schema, '{"cla":"Gárgulas","disc_visceratika":1}',
  'disc_visceratika', 2, null)->>'cost' from v20_lineage_fixture),'5','lineage discipline uses the in-clan multiplier');
select is((select private.quote_advance_for(schema, '{"cla":"Gárgulas","disc_animalismo":1}',
  'disc_animalismo', 2, null)->>'cost' from v20_lineage_fixture),'7','an allowed external discipline costs the out-of-clan rate');
select is((select private.quote_advance_for(schema, '{"cla":"Caitiff","disc_animalismo":1}',
  'disc_animalismo', 2, null)->>'cost' from v20_lineage_fixture),'6','Caitiff retain their own multiplier');
select throws_ok($$select private.quote_advance_for(schema, '{"cla":"Caitiff"}','disc_voo',1,null)
  from v20_lineage_fixture$$,'23514',null,'declared Caitiff discipline cap also applies to XP');
select throws_ok($$select private.quote_advance_for(schema, '{"cla":"Gárgulas"}','ant_dominio',1,null)
  from v20_lineage_fixture$$,'22023',null,'Domain is a background and has no fixed XP price');
select is((select private.priority_point_violations(schema,
  '{"cla":"Gárgulas","ordem_v20":"Filhos de Osíris","disc_voo":1,"disc_bardo":2,"disc_visceratika":1}')
  from v20_lineage_fixture),array[]::text[],'Bardo counts in the initial pool for the Children of Osiris');
select is((select private.quote_advance_for(schema,
  '{"cla":"Gárgulas","ordem_v20":"Filhos de Osíris","disc_bardo":1}', 'disc_bardo', 2, null)->>'cost'
  from v20_lineage_fixture),'5','Children of Osiris purchase Bardo at the clan rate');
select throws_ok($$select private.quote_advance_for(schema, '{"cla":"Gárgulas"}','disc_bardo',1,null)
  from v20_lineage_fixture$$,'23514',null,'omitting the order cannot bypass Bardo access');
select is((select private.quote_advance_for(schema, '{"cla":"Panders","disc_animalismo":1}',
  'disc_animalismo', 2, null)->>'cost' from v20_lineage_fixture),'6','Panders follow the Caitiff multiplier');
select is((select private.select_range_violations(schema,'{"cla":"Panders","ant_geracao":5}')
  from v20_lineage_fixture),array['limites_de_linhagem'],'Panders cannot start below ninth generation');
select * from finish();
rollback;
