-- FIC-08/09: o jogador cria a ficha quando a regra fixa o recurso inicial (initial_equal) e
-- continua sem poder dar recurso a si mesmo.
begin;
select plan(5);

insert into auth.users (id) values ('1e000000-0000-4000-8000-000000000001'), ('1e000000-0000-4000-8000-000000000002');
insert into public.campaigns (id, owner_id, name) values ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'Recursos');
insert into public.campaign_members (campaign_id, user_id, role) values ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000002', 'player');
insert into public.system_templates (id, campaign_id, owner_id, name, status, schema) values
  ('3e000000-0000-4000-8000-000000000001', '2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000001', 'Recursos', 'approved',
   '{"fields":[{"id":"fe_permanente","label":"Fé permanente","kind":"number","min":0,"max":10},{"id":"fe_atual","label":"Fé atual","kind":"number","min":0,"max":10},
     {"id":"sangue","label":"Sangue","kind":"number","min":0,"max":10}],
     "meta_currencies":[{"id":"fe","label":"Fé","field":"fe_atual","mode":"pool","max_field":"fe_permanente"},{"id":"sg","label":"Sangue","field":"sangue","mode":"pool","max_field":"fe_permanente"}],
     "creation_rules":[{"type":"priority_points","id":"criacao","label":"Criação","fields":["fe_permanente"],"initial_equal":[{"field":"fe_atual","source":"fe_permanente"}],
       "pools":[{"id":"fundo","label":"Fundo","base":0,"budgets":[3],"cost":1,"groups":[{"label":"Fé","fields":["fe_permanente"]}]}],"freebies":0,"exact":false}]}');

create function pg_temp.ficha(nome text, valores jsonb) returns void language sql as $$
  insert into public.character_sheets (campaign_id, owner_id, template_id, name, values)
  values ('2e000000-0000-4000-8000-000000000001', '1e000000-0000-4000-8000-000000000002', '3e000000-0000-4000-8000-000000000001', nome, valores)
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '1e000000-0000-4000-8000-000000000002', true);
select lives_ok($$ select pg_temp.ficha('Auriel', '{"fe_permanente":3,"fe_atual":3}') $$, 'o jogador cria com o recurso inicial igual à fonte');
select throws_ok($$ select pg_temp.ficha('Acima', '{"fe_permanente":3,"fe_atual":9}') $$, '23514', 'creation rules violated: criacao', 'recurso diferente da fonte é recusado');
select throws_ok($$ select pg_temp.ficha('Sangue', '{"fe_permanente":3,"fe_atual":3,"sangue":5}') $$, '42501', 'only the campaign master can raise sangue', 'recurso sem initial_equal continua com o mestre');
update public.character_sheets set values = values || '{"fe_atual":2}' where name = 'Auriel';
select is((select values ->> 'fe_atual' from public.character_sheets where name = 'Auriel'), '2', 'o jogador gasta o recurso');
select throws_ok($$ update public.character_sheets set values = values || '{"fe_atual":3}' where name = 'Auriel' $$, '42501', 'only the campaign master can raise fe_atual', 'e não o recupera sozinho');

select * from finish();
rollback;
