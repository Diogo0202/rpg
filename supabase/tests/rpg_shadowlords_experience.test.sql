begin;
select plan(24);

-- XP do Shadowlords (manual, página 63). Os campos vêm do modelo inicial
-- (backend/tests/fixtures/shadowlords_starter.json); as regras de criação ficam
-- vazias porque só a compra com XP está em teste.
insert into auth.users (id, aud, role, email)
values
  ('13600000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'sl-player@example.test'),
  ('13600000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'sl-master@example.test');
insert into public.campaigns (id, owner_id, name)
values ('23600000-0000-0000-0000-000000000001', '13600000-0000-0000-0000-000000000002', 'Shadowlords XP');
insert into public.campaign_members (campaign_id, user_id, role)
values ('23600000-0000-0000-0000-000000000001', '13600000-0000-0000-0000-000000000001', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
values ('33600000-0000-0000-0000-000000000001', '23600000-0000-0000-0000-000000000001', '13600000-0000-0000-0000-000000000002', 'Shadowlords', 'approved',
  $json${"system_key":"shadowlords","experience_field":"experiencia","meta_currencies":[{"id":"pv","label":"Pontos de Vida","field":"pv_perdidos","mode":"track","max_field":"pv_max"}],"creation_rules":[],"fields":[
     {"id":"nome","label":"Nome","kind":"text"},
     {"id":"forca","label":"Força","kind":"number","min":9,"max":20},
     {"id":"agilidade","label":"Agilidade","kind":"number","min":9,"max":20},
     {"id":"saude","label":"Saúde","kind":"number","min":9,"max":20},
     {"id":"inteligencia","label":"Inteligência","kind":"number","min":9,"max":20},
     {"id":"sabedoria","label":"Sabedoria","kind":"number","min":9,"max":20},
     {"id":"personalidade","label":"Personalidade","kind":"number","min":9,"max":20},
     {"id":"mod_forca","label":"Modificador de Força","kind":"formula","expression":"forca // 13 + forca // 16 + mod_xp_forca + maldicao_forca"},
     {"id":"mod_agilidade","label":"Modificador de Agilidade","kind":"formula","expression":"agilidade // 13 + agilidade // 16 + mod_xp_agilidade + maldicao_agilidade"},
     {"id":"mod_saude","label":"Modificador de Saúde","kind":"formula","expression":"saude // 13 + saude // 16 + mod_xp_saude + maldicao_saude"},
     {"id":"mod_inteligencia","label":"Modificador de Inteligência","kind":"formula","expression":"inteligencia // 13 + inteligencia // 16 + mod_xp_inteligencia + maldicao_inteligencia"},
     {"id":"mod_sabedoria","label":"Modificador de Sabedoria","kind":"formula","expression":"sabedoria // 13 + sabedoria // 16 + mod_xp_sabedoria + maldicao_sabedoria"},
     {"id":"mod_personalidade","label":"Modificador de Personalidade","kind":"formula","expression":"personalidade // 13 + personalidade // 16 + mod_xp_personalidade + maldicao_personalidade"},
     {"id":"habilidades","label":"Habilidades","kind":"collection","item_options":["Arremesso","Ataque Duplo","Caça","Combate","Conhecimento","Construção","Cura","Diplomacia","Erudição","Escalada","Exploração","Feitiçaria","Furtividade","Herbalismo","Idioma","Intimidação","Lábia","Ladinagem","Lei","Liderança","Luta","Manha","Montaria","Navegação","Negociação","Observação","Ocultismo","Ofício","Persuasão","Pontaria","Prontidão","Rastreio","Religião","Resistência","Sobrevivência","Tradição"]},
     {"id":"armadura_bonus","label":"Bônus de armadura","kind":"number","min":0,"max":5},
     {"id":"escudo_bonus","label":"Bônus de escudo","kind":"number","min":0,"max":2},
     {"id":"moedas","label":"Moedas","kind":"number","min":0,"max":999999},
     {"id":"pv_dado","label":"PV do dado (1d6+6)","kind":"number","min":7,"max":12},
     {"id":"pv_xp","label":"PV comprado com XP","kind":"number","min":0,"max":20},
     {"id":"pv_max","label":"PV máximo","kind":"formula","expression":"pv_dado + pv_xp + mod_forca + mod_agilidade + mod_saude + mod_inteligencia + mod_sabedoria + mod_personalidade"},
     {"id":"pv_perdidos","label":"PV perdidos","kind":"number","min":0,"max":200},
     {"id":"pv_atual","label":"PV atual","kind":"formula","expression":"pv_max - pv_perdidos"},
     {"id":"defesa_xp","label":"Defesa comprada com XP","kind":"number","min":0,"max":10},
     {"id":"defesa","label":"Defesa","kind":"formula","expression":"10 + mod_agilidade + armadura_bonus + escudo_bonus + defesa_xp"},
     {"id":"mod_xp_forca","label":"Força: modificador comprado com XP","kind":"number","min":0,"max":5},
     {"id":"mod_xp_agilidade","label":"Agilidade: modificador comprado com XP","kind":"number","min":0,"max":5},
     {"id":"mod_xp_saude","label":"Saúde: modificador comprado com XP","kind":"number","min":0,"max":5},
     {"id":"mod_xp_inteligencia","label":"Inteligência: modificador comprado com XP","kind":"number","min":0,"max":5},
     {"id":"mod_xp_sabedoria","label":"Sabedoria: modificador comprado com XP","kind":"number","min":0,"max":5},
     {"id":"mod_xp_personalidade","label":"Personalidade: modificador comprado com XP","kind":"number","min":0,"max":5},
     {"id":"maldicao_forca","label":"Força: ajuste de Maldição","kind":"number","min":-6,"max":0},
     {"id":"maldicao_agilidade","label":"Agilidade: ajuste de Maldição","kind":"number","min":-6,"max":0},
     {"id":"maldicao_saude","label":"Saúde: ajuste de Maldição","kind":"number","min":-6,"max":0},
     {"id":"maldicao_inteligencia","label":"Inteligência: ajuste de Maldição","kind":"number","min":-6,"max":0},
     {"id":"maldicao_sabedoria","label":"Sabedoria: ajuste de Maldição","kind":"number","min":-6,"max":0},
     {"id":"maldicao_personalidade","label":"Personalidade: ajuste de Maldição","kind":"number","min":-6,"max":0},
     {"id":"experiencia","label":"Experiência disponível","kind":"number","min":0,"max":9999}]}$json$::jsonb);
insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
values ('43600000-0000-0000-0000-000000000001', '23600000-0000-0000-0000-000000000001', '33600000-0000-0000-0000-000000000001', '13600000-0000-0000-0000-000000000001', 'Kira',
  '{"nome":"Kira","forca":12,"pv_dado":9,"pv_xp":0,"defesa_xp":0,"mod_xp_forca":0,"habilidades":["Ladinagem"],"experiencia":0}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub', '13600000-0000-0000-0000-000000000002', true);
select lives_ok($$select public.increment_xp('43600000-0000-0000-0000-000000000001', 20, 'aventuras')$$, 'master grants XP');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '13600000-0000-0000-0000-000000000001', true);
select is(public.quote_advance('43600000-0000-0000-0000-000000000001', 'habilidades', 1, 'Luta') ->> 'needs_book_check', 'false',
  'costs were read in the book');
select is(public.purchase_advance('43600000-0000-0000-0000-000000000001', 'pv_xp', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000001') -> 'advance' ->> 'cost', '1', 'hit_points costs 1');
select is((select (values ->> 'experiencia')::integer from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), 19, 'hit_points debits the XP');
select is((select values ->> 'pv_xp' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), '1', 'hit_points raises pv_xp');
select is(public.purchase_advance('43600000-0000-0000-0000-000000000001', 'habilidades', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000002', 'Luta') -> 'advance' ->> 'cost', '2', 'skill costs 2');
select is((select (values ->> 'experiencia')::integer from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), 17, 'skill debits the XP');
select is(public.purchase_advance('43600000-0000-0000-0000-000000000001', 'defesa_xp', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000003') -> 'advance' ->> 'cost', '3', 'defense costs 3');
select is((select (values ->> 'experiencia')::integer from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), 14, 'defense debits the XP');
select is((select values ->> 'defesa_xp' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), '1', 'defense raises defesa_xp');
select is(public.purchase_advance('43600000-0000-0000-0000-000000000001', 'forca', 13, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000004') -> 'advance' ->> 'cost', '4', 'attribute costs 4');
select is((select (values ->> 'experiencia')::integer from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), 10, 'attribute debits the XP');
select is((select values ->> 'forca' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), '13', 'attribute raises forca');
select is(public.purchase_advance('43600000-0000-0000-0000-000000000001', 'mod_xp_forca', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000005') -> 'advance' ->> 'cost', '5', 'modifier costs 5');
select is((select (values ->> 'experiencia')::integer from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), 5, 'modifier debits the XP');
select is((select values ->> 'mod_xp_forca' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), '1', 'modifier raises mod_xp_forca');
select is((select values ->> 'habilidades' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), '["Ladinagem", "Luta"]', 'the skill joins the list');
select throws_ok($$select public.purchase_advance('43600000-0000-0000-0000-000000000001', 'habilidades', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000006', 'Voar')$$,
  '23514', null, 'a skill outside item_options is refused');
select throws_ok($$select public.purchase_advance('43600000-0000-0000-0000-000000000001', 'habilidades', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000007', 'Luta')$$,
  '22023', null, 'a repeated skill is refused');
select throws_ok($$select public.purchase_advance('43600000-0000-0000-0000-000000000001', 'maldicao_forca', 1, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000009')$$,
  '22023', null, 'curse adjustments cannot be bought');
select throws_ok($$select public.purchase_advance('43600000-0000-0000-0000-000000000001', 'forca', 15, (select version from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'),
  '53600000-0000-0000-0000-000000000010')$$,
  'XP001', null, 'not enough XP for two attribute levels (8) with 5 left');
select is((select (values ->> 'experiencia')::integer from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), 5, 'refused purchases charge nothing');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '13600000-0000-0000-0000-000000000002', true);
select is(public.refund_advance((select id from public.character_advances where operation_id = '53600000-0000-0000-0000-000000000002'))
  -> 'advance' ->> 'status', 'refunded', 'master refunds the skill');
select is((select values ->> 'habilidades' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001') || '/' || (select values ->> 'experiencia' from public.character_sheets where id = '43600000-0000-0000-0000-000000000001'), '["Ladinagem"]/7', 'refund removes the skill and returns 2 XP');

select * from finish();
rollback;
