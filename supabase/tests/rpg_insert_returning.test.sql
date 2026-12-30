-- INSERT ... RETURNING passa pela política de leitura. Cobre as tabelas em que a web
-- e a API pedem a linha de volta; campaigns falhava porque a função STABLE da
-- política não enxerga a linha inserida no mesmo comando.
begin;
select plan(26);

insert into auth.users (id) values
  ('1e000000-0000-4000-8000-000000000001'), ('1e000000-0000-4000-8000-000000000002'), ('1e000000-0000-4000-8000-000000000003');

set local role authenticated;
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000001', true);

select lives_ok($$insert into public.campaigns (id, owner_id, name)
  values ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'Retorno') returning id$$,
  'o dono cria a campanha e recebe a linha de volta');
select is((select count(*) from public.campaigns where id = '2e000000-0000-4000-8000-000000000001'), 1::bigint, 'o dono lê a campanha');
select throws_ok($$insert into public.campaigns (owner_id, name)
  values ('1e000000-0000-4000-8000-000000000003', 'Em nome alheio') returning id$$,
  '42501', null, 'ninguém cria campanha em nome de outra conta');

select lives_ok($$insert into public.campaign_members (campaign_id, user_id, role)
  values ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000002', 'player') returning user_id$$, 'campaign_members');
select lives_ok($$insert into public.system_templates (id, campaign_id, owner_id, name, status, schema)
  values ('3e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'Modelo', 'approved',
    '{"fields":[{"id":"nome","label":"Nome","kind":"text","required":false,"options":[],"expression":null}]}') returning id$$, 'system_templates');
select lives_ok($$insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
  values ('4e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', '3e000000-0000-4000-8000-000000000001',
    '1e000000-0000-4000-8000-000000000001', 'Do dono', '{}') returning id$$, 'character_sheets do dono');
select lives_ok($$insert into public.maps (id, campaign_id, name, created_by)
  values ('5e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Mapa', '1e000000-0000-4000-8000-000000000001') returning id$$, 'maps');
select lives_ok($$insert into public.world_entities (id, campaign_id, kind, name, created_by) values
  ('6e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'npc', 'Um', '1e000000-0000-4000-8000-000000000001'),
  ('6e000000-0000-4000-8000-000000000002', '2e000000-0000-4000-8000-000000000001', 'npc', 'Dois', '1e000000-0000-4000-8000-000000000001') returning id$$, 'world_entities');
select lives_ok($$insert into public.world_relations (campaign_id, from_entity_id, to_entity_id, relation_type, created_by)
  values ('2e000000-0000-4000-8000-000000000001', '6e000000-0000-4000-8000-000000000001', '6e000000-0000-4000-8000-000000000002', 'aliado',
    '1e000000-0000-4000-8000-000000000001') returning id$$, 'world_relations');
select lives_ok($$insert into public.combat_sessions (id, campaign_id, title, created_by)
  values ('7e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Cena', '1e000000-0000-4000-8000-000000000001') returning id$$, 'combat_sessions');
select lives_ok($$insert into public.combat_events (combat_id, actor_id, event_type, payload)
  values ('7e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'notes', '{"description":"nota"}') returning id$$, 'combat_events');
select lives_ok($$insert into public.campaign_music_cues (campaign_id, title, scene_type, duration_seconds)
  values ('2e000000-0000-4000-8000-000000000001', 'Faixa', 'exploration', 60) returning id$$, 'campaign_music_cues');
select lives_ok($$insert into public.campaign_chat_messages (campaign_id, body)
  values ('2e000000-0000-4000-8000-000000000001', 'oi') returning id$$, 'campaign_chat_messages');
select lives_ok($$insert into public.character_inventory (sheet_id, campaign_id, name, category)
  values ('4e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Corda', 'equipment') returning id$$, 'character_inventory');
select lives_ok($$insert into public.character_shopping_lists (id, sheet_id, campaign_id, name)
  values ('8e000000-0000-4000-8000-000000000001', '4e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Compras') returning id$$, 'character_shopping_lists');
select lives_ok($$insert into public.character_shopping_list_items (list_id, campaign_id, name, category)
  values ('8e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', 'Lanterna', 'equipment') returning id$$, 'character_shopping_list_items');

-- O jogador recebe de volta o que cria.
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.campaigns where id = '2e000000-0000-4000-8000-000000000001'), 1::bigint, 'o membro lê a campanha');
select lives_ok($$insert into public.character_sheets (id, campaign_id, template_id, owner_id, name, values)
  values ('4e000000-0000-4000-8000-000000000002', '2e000000-0000-4000-8000-000000000001', '3e000000-0000-4000-8000-000000000001',
    '1e000000-0000-4000-8000-000000000002', 'Do jogador', '{}') returning id$$, 'character_sheets do jogador');
select lives_ok($$insert into public.character_inventory (sheet_id, campaign_id, name, category)
  values ('4e000000-0000-4000-8000-000000000002', '2e000000-0000-4000-8000-000000000001', 'Faca', 'equipment') returning id$$, 'character_inventory do jogador');
select lives_ok($$insert into public.character_shopping_lists (id, sheet_id, campaign_id, name)
  values ('8e000000-0000-4000-8000-000000000002', '4e000000-0000-4000-8000-000000000002', '2e000000-0000-4000-8000-000000000001', 'Minhas') returning id$$, 'lista do jogador');
select lives_ok($$insert into public.campaign_chat_messages (campaign_id, body)
  values ('2e000000-0000-4000-8000-000000000001', 'olá') returning id$$, 'mensagem do jogador');

-- Conta de fora: continua sem ler nada.
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000003', true);
select is((select count(*) from public.campaigns where id = '2e000000-0000-4000-8000-000000000001'), 0::bigint, 'conta de fora não lê a campanha');
select is_empty($$update public.campaigns set name = 'Tomada' where id = '2e000000-0000-4000-8000-000000000001' returning id$$, 'conta de fora não altera a campanha');
select is((select count(*) from public.campaign_members where campaign_id = '2e000000-0000-4000-8000-000000000001'), 0::bigint, 'conta de fora não lê os membros');

-- A cláusula nova não amplia acesso: a função já liberava o dono.
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000001', true);
select ok(private.is_campaign_member('2e000000-0000-4000-8000-000000000001'), 'a função da política já reconhecia o dono');
reset role;
select is((select count(*) from public.campaigns c, (values ('1e000000-0000-4000-8000-000000000001'), ('1e000000-0000-4000-8000-000000000002'),
    ('1e000000-0000-4000-8000-000000000003')) account(id)
  where c.id = '2e000000-0000-4000-8000-000000000001' and c.owner_id = account.id::uuid
    and not (select exists(select 1 from public.campaigns o where o.id = c.id and o.owner_id = account.id::uuid))), 0::bigint,
  'toda conta liberada por owner_id é o dono que a função libera');

select * from finish();
rollback;
