-- Estados das fichas nos pinos do mapa. A mesa vê os estados marcados na ficha, e o Torpor de
-- Vampiro V3 fica oculto até quem mestra revelar.

-- 0. Entrar em Torpor pela decisão do narrador ----------------------------------------------
-- v3_life_action registra "torpor" e "morte_final" sem mudar número nenhum, e o histórico
-- recusava delta zero: os dois comandos falhavam sempre, assim como o golpe que derruba quem
-- já tinha os sete níveis marcados. O zero passa a valer só para esses registros.
alter table public.character_sheet_events drop constraint character_sheet_events_delta_check;
alter table public.character_sheet_events add constraint character_sheet_events_delta_check
  check ((delta <> 0 or (kind = 'adjust' and reason is not null and reason like 'v3 life %'))
    and (abs(delta) <= 1000 or (kind = 'purchase' and abs(delta) <= 999999)));
-- O motivo leva a decisão da mesa, de até 240 caracteres, dentro do pedido em JSON.
alter table public.character_sheet_events drop constraint character_sheet_events_reason_check;
alter table public.character_sheet_events add constraint character_sheet_events_reason_check
  check (reason is null or char_length(reason) <= 200 or (reason like 'v3 life %' and char_length(reason) <= 600));

-- 1. Revelação do Torpor --------------------------------------------------------------
alter table public.v3_life_states add column revealed boolean not null default false,
  add constraint v3_life_states_reveal_only_torpor check (not revealed or state = 'torpor');
comment on column public.v3_life_states.revealed is
  'Verdadeiro quando quem mestra mostrou o Torpor à mesa. Volta a falso ao sair do Torpor.';

-- v3_life_action não conhece a coluna: sair do Torpor desfaz a revelação aqui.
create function private.v3_reset_torpor_reveal() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $$
begin
  if new.state <> 'torpor' or old.state <> 'torpor' then new.revealed := false; end if;
  return new;
end;
$$;
revoke all on function private.v3_reset_torpor_reveal() from public, anon, authenticated;
create trigger v3_life_states_reset_reveal before update of state on public.v3_life_states
  for each row execute function private.v3_reset_torpor_reveal();

create function public.v3_reveal_torpor(p_sheet_id uuid, p_revealed boolean) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, auth as $$
declare
  sheet public.character_sheets;
  changed integer;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  if p_revealed is null then raise exception 'inform whether to reveal' using errcode = '22023'; end if;
  -- Mesma ordem de trava de v3_life_action: a ficha antes do estado.
  select * into sheet from public.character_sheets where id = p_sheet_id for update;
  if sheet.id is null or not private.can_manage_campaign(sheet.campaign_id) then
    raise exception 'only the narrator reveals Torpor' using errcode = '42501';
  end if;
  update public.v3_life_states set revealed = p_revealed where sheet_id = p_sheet_id and state = 'torpor';
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'the character is not in Torpor' using errcode = '23514'; end if;
  -- Avisa as outras janelas de quem mestra e do dono, sem subir a versão da ficha.
  insert into public.character_sheet_notifications (campaign_id, owner_id, revision, updated_at)
    values (sheet.campaign_id, sheet.owner_id, 1, now())
    on conflict (campaign_id, owner_id) do update
      set revision = public.character_sheet_notifications.revision + 1, updated_at = excluded.updated_at;
  return jsonb_build_object('state', 'torpor', 'revealed', p_revealed);
end;
$$;
revoke all on function public.v3_reveal_torpor(uuid, boolean) from public, anon;
grant execute on function public.v3_reveal_torpor(uuid, boolean) to authenticated;

create or replace function public.v3_life_state(p_sheet_id uuid) returns jsonb language plpgsql security invoker
set search_path = pg_catalog, public, auth as $$
declare
  life public.v3_life_states;
begin
  if auth.uid() is null or not exists(select 1 from public.character_sheets where id = p_sheet_id) then
    raise exception 'sheet not readable' using errcode = '42501';
  end if;
  select * into life from public.v3_life_states where sheet_id = p_sheet_id;
  return jsonb_build_object('state', coalesce(life.state, 'active'), 'revealed', coalesce(life.revealed, false));
end;
$$;

-- 2. Nome de condição que a mesa pode ver ---------------------------------------------
-- O nome de um efeito é texto livre e pode citar segredo da mesa. Só sai daqui o id de um
-- estado do catálogo, e só quando o nome inteiro é o de um estado: "Envenenado" vira
-- envenenado; "Envenenado pelo Strahd" não sai. Espelho de TERMS em shared/state-fx/match.ts
-- (frontend/tests/map-pin-states.test.mjs confere); "@" é a terminação de gênero e número.
create function private.public_state_id(p_system text, p_label text) returns text
language sql immutable set search_path = pg_catalog as $$
  with typed as (
    select btrim(regexp_replace(lower(regexp_replace(normalize(p_label, NFD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9]+', ' ', 'g')) as name
  ), mm(name, id) as (values
    ('atordoado', 'reeling'),
    ('compelido', 'compelled'),
    ('controlado', 'controlled'),
    ('debilitado', 'debilitated'),
    ('desabilitado', 'disabled'),
    ('desatento', 'unaware'),
    ('enfraquecido', 'weakened'),
    ('fatigado', 'fatigued'),
    ('imovel', 'immobile'),
    ('impedido', 'hindered'),
    ('indefeso', 'defenseless'),
    ('prejudicado', 'impaired'),
    ('tonto', 'dazed'),
    ('transformado', 'transformed'),
    ('vulneravel', 'vulnerable'),
    ('abatido', 'staggered'),
    ('adormecido', 'asleep'),
    ('amarrado', 'bound'),
    ('caido', 'prone'),
    ('cego', 'cego'),
    ('exausto', 'exhausted'),
    ('incapacitado', 'incapacitated'),
    ('moribundo', 'dying'),
    ('paralisado', 'paralisado'),
    ('restrito', 'restrained'),
    ('surdo', 'surdo'),
    ('surpreso', 'surprised'),
    ('transe', 'entranced')
  ), terms(id, pattern) as (values
    ('sangrando', 'sangrando|sangramentos?|sangrad@|bleed|bleeding'),
    ('envenenado', 'envenenad@|envenenamentos?|venenos?|intoxicad@|intoxicacao|poison|poisoned'),
    ('doente', 'doentes?|doencas?|enferm@|enfermidades?|febre|praga|sick|diseased?'),
    ('ferido', 'ferid@|ferimentos?|machucad@|lesionad@|wounded|wounds?|hurt|injured'),
    ('debilitado', 'debilitad@|enfraquecid@|fragilizad@|fraqueza|sem forcas|weakened|debilitated'),
    ('cansado', 'cansad@|cansaco|exaust@|exaustao|fatigad@|fadiga|tired|fatigued?|exhausted|exhaustion|weary'),
    ('lento', 'lent@|lentidao|retardad@|desacelerad@|slow|slowed'),
    ('caido', 'caid@|no chao|inconscientes?|desmaiad@|incapacitad@|prone|unconscious|knocked (?:down|out)|incapacitated'),
    ('morrendo', 'morrendo|moribund@|agonizando|agonizante|a beira da morte|quase mort@|dying'),
    ('morto', 'mort@|falecid@|obito|morte final|dead'),
    ('curado', 'curad@|cura|curando|regenerando|regeneracao|recuperando|healed|healing|cure'),
    ('armadura_avariada', 'armaduras? (?:avariad@|quebrad@|danificad@|destruid@|rachad@)|broken armou?r'),
    ('membro_quebrado', '(?:membro|braco|perna|osso|pe|mao|costela)s? (?:quebrad@|fraturad@)|fraturas?|fraturad@|(?:broken|fractured) (?:limb|arm|leg|bone)|fracture'),
    ('olho_perdido', 'olhos? (?:perdid@|arrancad@)|perdeu (?:um|o) olho|caolh@|lost (?:an )?eye'),
    ('surdo', 'surd@|surdez|ensurdecid@|sem audicao|nao (?:ouve|pode ouvir)|deafened|deaf|deafness'),
    ('sobrecarregado', 'sobrecarregad@|sobrecarga|excesso de (?:carga|peso)|encumbered|overloaded|overburdened'),
    ('alucinando', 'alucinando|alucinad@|alucinacao|alucinacoes|hallucinating|hallucinations?'),
    ('infeccionado', 'infeccionad@|infectad@|infeccao|infeccoes|infected|infection'),
    ('nauseado', 'nausead@|nauseas?|enjoad@|enjoo|vomitando|vomitos?|nauseous|nauseated|nausea|vomiting'),
    ('sufocando', 'sufocando|sufocad@|sufocamento|asfixiad@|asfixia|asfixiando|afogando|afogad@|engasgad@|sem ar(?! condicionad@)|sem folego|suffocating|suffocated|choking|drowning'),
    ('atordoado', 'atordoad@|atordoamento|desorientad@|stunned|stun'),
    ('assustado', 'assustad@|assustador|amedrontad@|aterrorizad@|apavorad@|medo|panico|terror|frightened|feared|fear|scared|afraid'),
    ('confuso', 'confus@|confusao|perplex@|confused|confusion'),
    ('enfeiticado', 'enfeiticad@|encantad@|encantamento|fascinad@|seduzid@|dominad@|hipnotizad@|charmed|enchanted|dominated|mesmerized'),
    ('enfurecido', 'enfurecid@|furios@|furia|raiva|irad@|colera|berserk|enraged|raging|rage|angry'),
    ('insano', 'insan@|insanidade|louc@|loucura|enlouquecid@|delirio|delirando|insane|madness'),
    ('adormecido', 'adormecid@|dormindo|sono|sonolent@|sedad@|asleep|sleeping|sleep'),
    ('cego', 'ceg@|cegueira|sem visao|blinded|blind|blindness'),
    ('silenciado', 'silenciad@|silencio|emudecid@|mud@|sem voz|nao pode falar|silenced|silence|muted?'),
    ('desesperado', 'desesperad@|desespero|sem esperanca|miseravel|miseraveis|despair|desperate|miserable'),
    ('em_chamas', 'em chamas?|chamas?|fogo|pegando fogo|queimando|queimad@|queimaduras?|incendiad@|flamejantes?|burning|burned|burnt|on fire|ignited'),
    ('congelado', 'congelad@|congelamento|gelad@|gelo|congelando|frozen|freezing|chilled'),
    ('eletrizado', 'eletrizad@|eletrocutad@|eletrificad@|choque|eletricidade|shocked|electrified|electrocuted'),
    ('enredado', 'enredad@|enredamento|emaranhad@|amarrad@|agarrad@|pres@|acorrentad@|enraizad@|entangled|grappled|restrained|rooted'),
    ('paralisado', 'paralisad@|paralisia|paralisante|imobilizad@|paralyzed|paralysed|paralysis'),
    ('petrificado', 'petrificad@|petrificacao|empedrad@|virou pedra|petrified'),
    ('amaldicoado', 'amaldicoad@|maldicao|maldicoes|maldit@|azarad@|azar|cursed|curse|hexed|hex'),
    ('abencoado', 'abencoad@|bencao|bencaos|bencoes|inspirad@|blessed|bless'),
    ('protegido', 'protegid@|protecao|blindad@|escudad@|escudo|barreira|protected|shielded|warded'),
    ('invisivel', 'invisivel|invisiveis|invisibilidade|invisible|invisibility'),
    ('fortalecido', 'fortalecid@|fortificad@|reforcad@|revigorad@|potencializad@|empoderad@|strengthened|empowered|buffed'),
    ('metamorfoseado', 'metamorfosead@|metamorfose|transmorfad@|polimorfad@|polimorfia|transformad@|forma (?:animal|bestial)|polymorphed|shapeshifted|shapechanged'),
    ('corrompido', 'corrompid@|corrupcao|maculad@|profanad@|corrupted|corruption'),
    ('apodrecendo', 'apodrecendo|apodrecid@|apodrecimento|podridao|necrosad@|necrose|putrefacao|decompondo|rotting|decaying|necrotic'),
    ('faminto', 'famint@|fome|esfomead@|sedent@ de sangue|hungry|hunger|starving'),
    ('frenesi', 'frenesi|em frenesi|frenetic@|frenzy|frenzied'),
    ('rotschreck', 'rotschreck|medo vermelho|terror vermelho'),
    ('torpor', 'torpor|em torpor'),
    ('atormentado', 'atormentad@|tormento|assombrad@|tormented|torment|haunted'),
    ('sombrio', 'sombri@|sombra|sombras|trevas|surto de sombra|shadow|shadowed'),
    ('ultimo_alento', 'ultimo alento|ultimo suspiro|last breath|last stand'),
    ('dazed', 'zonz@|tont@|tontura|dazed|dizzy'),
    ('hemorrhage', 'hemorragias?|hemorrhage'),
    ('prone', 'derrubad@'),
    ('restrained', 'restrit@')
  )
  select coalesce(
    (select mm.id from mm, typed where p_system = 'mutantes-malfeitores' and mm.name = typed.name),
    (select terms.id from terms, typed
      where typed.name ~ ('^(?:' || replace(terms.pattern, '@', '(?:o|a|os|as)') || ')$') limit 1));
$$;
revoke all on function private.public_state_id(text, text) from public, anon, authenticated;

create function private.public_sheet_conditions(p_system text, p_effects jsonb) returns text[]
language sql immutable set search_path = pg_catalog, private as $$
  select coalesce(array_agg(distinct found.id order by found.id), '{}'::text[])
    from (select private.public_state_id(p_system, effect ->> 'label') as id
            from jsonb_array_elements(p_effects) as effects(effect)
           where coalesce(effect -> 'enabled', 'true'::jsonb) <> 'false'::jsonb
             and coalesce(effect ->> 'remaining_scenes', '') <> '0') found
   where found.id is not null
     -- O Torpor do V3 vem de v3_life_states; escrito à mão, ele furaria a revelação.
     and not (p_system is not distinct from 'vampire-v3' and found.id = 'torpor');
$$;
revoke all on function private.public_sheet_conditions(text, jsonb) from public, anon, authenticated;

-- 3. A mesa ------------------------------------------------------------------------------
-- Recebe só o id e confere a visibilidade de novo: quem chama não escolhe dono nem campanha.
create function private.party_sheet_states(p_sheet_id uuid)
returns jsonb
language sql stable security definer set search_path = pg_catalog, public, private, auth as $$
  select jsonb_build_object(
           'system_key', template.system_key,
           'conditions', to_jsonb(private.public_sheet_conditions(template.system_key, sheet.effects)),
           'life_state', case when viewer.full_view or life.revealed then life.state end,
           'life_revealed', case when viewer.full_view or life.revealed then life.revealed end)
    from public.character_sheets sheet
    cross join lateral (select (select t.schema ->> 'system_key' from public.system_templates t
                                 where t.id = sheet.template_id) as system_key) template
    cross join lateral (select sheet.owner_id = (select auth.uid())
                                or private.can_manage_campaign(sheet.campaign_id) as full_view) viewer
    left join public.v3_life_states life on life.sheet_id = sheet.id
   where sheet.id = p_sheet_id and private.party_sheet_visible(sheet.campaign_id, sheet.owner_id);
$$;
revoke all on function private.party_sheet_states(uuid) from public, anon;
grant execute on function private.party_sheet_states(uuid) to authenticated;

create or replace view public.party_status_public with (security_barrier = true) as
  select sheet.id, sheet.campaign_id, sheet.owner_id, sheet.template_id, sheet.name, sheet.version,
         sheet.updated_at, sheet.portrait_path,
         private.public_sheet_values(sheet.template_id, sheet.values) as values,
         private.party_sheet_states(sheet.id) as states
    from public.character_sheets sheet
   where private.party_sheet_visible(sheet.campaign_id, sheet.owner_id);
comment on view public.party_status_public is
  'Fichas da mesa sem campos private: quem não mestra não vê as de quem mestra. Traz os ids das condições marcadas e o Torpor revelado do V3. Somente leitura.';

-- 4. O celular passa a gravar as condições da ficha ----------------------------------------
-- A lista viaja inteira em ["effects"]; a constraint da tabela e o RLS continuam decidindo.
create or replace function private.mobile_sync_field_allowlist(p_entity text)
returns text[] language sql immutable set search_path=pg_catalog as $$
select case p_entity
  when 'campaigns' then array['name','description']::text[]
  when 'system_templates' then array['name','schema','page_references']::text[]
  when 'character_sheets' then array['template_id','name','values','effects']::text[]
  when 'character_inventory' then array['sheet_id','name','category','quantity','resource_cost','damage_bonus','damage_type','protection','notes','acquired','equipped','sort_order','custom_values','companion']::text[]
  when 'world_entities' then array['kind','name','body']::text[]
  when 'world_relations' then array['from_entity_id','to_entity_id','relation_type','notes']::text[]
  when 'maps' then array['name','document','grid_kind','isometric']::text[]
  when 'map_pins' then array['map_id','entity_id','label','x','y']::text[]
  when 'campaign_sessions' then array['sequence','title','summary','status','played_on']::text[]
  when 'campaign_factions' then array['name','description','goal','tension','limit','consequence']::text[]
  when 'campaign_events' then array['session_id','faction_id','title','description','occurred_on','status']::text[]
  when 'combat_sessions' then array['map_id','title','state','active']::text[]
  else null::text[] end;
$$;
