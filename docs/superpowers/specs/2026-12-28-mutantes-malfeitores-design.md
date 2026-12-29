# Mutantes & Malfeitores 3ª edição no RPG-Atlas

## Context

O RPG-Atlas ganha um novo sistema, com ficha guiada, rolagens e avanço, na web e no mobile. A fonte é o Módulo Básico (3ª edição, 2018, 226 p.) e a ficha editável. Os outros oito PDFs são da 2ª edição e ficam fora das regras, porque as estatísticas são incompatíveis.

M&M foge do padrão atual por um motivo: tudo é comprado com um único orçamento, e os limites dependem do Nível de Poder (NP). Nenhuma das regras de criação existentes exprime isso.

**Decisões do dono:** 3ª edição; calculadora de poderes; escopo de ficha, rolagens e avanço; termos do livro na interface, inclusive "pontos heroicos" e "pontos de poder".

**Compromisso de execução:** antes de cada fase, apresento o motivo e o impacto das alterações e só começo depois do seu aval.

## Abordagem

Starter em `shared/rules`, uma regra genérica nova e uma calculadora compartilhada. Sem tabela nova, conforme o ADR 0003. Exibição segue a política do projeto: nomes curtos e números, sem texto do livro, arte ou personagens.

### 1. Regra genérica `linear_limits`

Uma lista de checagens. Cada uma soma `peso × termo` e compara com uma constante (`max` ou `equal`). Termo é um campo numérico ou o total de pontos de uma coleção. Item de coleção sem custo é recusado, para não passar valendo zero.

| Checagem | Expressão (p. 25-26 do PDF) |
|---|---|
| Orçamento | `4×habilidades + perícias + 2×defesas + 2×vantagens + 2×poderes − 30×NP = 0` (tudo dobrado, porque 1 PP compra 2 graduações de perícia) |
| Perícia | `habilidade + graduação + outros − NP ≤ 10` |
| Pares de defesa | `Esquiva + Resistência`, `Aparar + Resistência` e `Fortitude + Vontade`, cada um `≤ 2×NP` |
| Ataque | `bônus + efeito ≤ 2×NP`; efeito sem teste de ataque `≤ NP` |

### 2. Ficha

- **Habilidades (8):** comprada, aumento por poder e total em fórmula. Só a comprada custa PP.
- **Defesas:** comprada, outros e total. Resistência não é comprável diretamente.
- **Perícias (16):** graduação, outros e total, com espaços nomeados para combate corpo a corpo (3), combate à distância (4) e especialidade (4).
- **Ataques:** quatro estruturados, e campos próprios para efeitos sem teste de ataque.
- **Coleções:** vantagens, poderes, equipamento e complicações (mínimo de duas, uma delas Motivação).
- **Estado:** penalidade de dano e condições. O sistema não tem pontos de vida.
- **Recursos:** `pontos_heroicos` como `pool` (o mestre credita 1 por sessão); `experiencia` guarda o total de PP ganhos e nunca é descontada.
- **NP:** `np_inicial` define o orçamento e `nivel_poder` define os limites. Separá-los evita contar duas vezes os 15 PP de cada nível ganho.

São cerca de 165 campos, estimativa a confirmar na fase 2 (o teto é 200). As somas de PP usam fórmulas parciais por causa do limite de 120 caracteres.

### 3. Calculadora de poderes

Função pura em `shared/rules/mm-powers.ts`: `(base + extras − falhas) × graduações + fixos`, com custo fracionado abaixo de 1 por graduação, mínimo de 1 PP, Efeito Alternativo (1 ou 2 PP) e Removível. O resultado entra na coleção como texto legível com o custo no fim, por exemplo `Voo 5 (10)`.

Limite assumido: o servidor soma os custos gravados, mas não refaz a conta de cada poder. A aprovação do mestre, que o livro já exige, cobre esse ponto. Custo acima de 99 PP em um único item é recusado pela calculadora, pois `item_points` lê dois dígitos.

### 4. Avanço

`backend/app/domain/mm_progression.py`, chamado em `_check_new_values`, como já ocorre com SotDL:

- gasto `≤ 15×np_inicial + experiencia`, com `np_inicial` imutável;
- `15 × (nivel_poder − np_inicial) ≤ experiencia` (p. 205);
- limites de NP reavaliados só quando muda um campo de compra ou de limite. Marcar dano ou condição nunca trava.

### 5. Rolagens

Rotas em `/api/v1/system-rolls/mutantes-malfeitores/`:

- `check`: d20 + modificador contra CD, graus a cada 5 pontos, 20 natural sobe um grau, rotina e circunstância ±2/±5; rerrolagem heroica soma 10 a resultados de 1 a 10.
- `attack`: acerto, crítico e CD do salvamento.
- `resistance`: dano contra CD 15 + graduação (demais efeitos, 10 + graduação), devolvendo a condição resultante; opção de capanga.

## Mudanças, motivo e impacto

| Mudança | Por quê | Impacto no desenvolvimento |
|---|---|---|
| Corrigir `scripts/test-db.mjs:37` (`owner_id` de `uuid` para `text`) | O spec do Shadowlords registra que `test:db` não sobe por isso; reproduzo antes de mexer | Libera os testes de banco para todos os sistemas. Só afeta o banco de teste |
| Regra `linear_limits` em TS, Python e SQL | Orçamento ponderado e limites por NP não cabem nas regras atuais | Uma migração nova. É a parte de maior risco, porque recria funções usadas por todas as fichas. As regras existentes não mudam e são cobertas pela suíte atual |
| `mm-creation-data.ts` e starter | Define o sistema | Aditivo. Muda a união de ids e o pacote mobile |
| `mm-powers.ts` e editor de poderes | Evita erro na conta mais complexa | Novo componente na web e outro no mobile; ambos usam a mesma função |
| Gancho genérico de editor por coleção no assistente | Evita `system_key === "x"` no assistente | Toca `wizard-field.tsx` e `FieldInput.tsx`, comuns a todos. Sem gancho declarado, o comportamento fica igual |
| `mm_progression.py` e condição no serviço | O banco só confere regras na criação | Mais um ramo por sistema em `_check_new_values`. Uma escrita direta no Supabase não passa por ele, limitação que SotDL já tem |
| Rotas e painéis de rolagem | Graus e salvamento de dano não existem no app | Aditivo; o painel detecta por `values.sistema` |

## Fases

Cada fase termina testada e em commit próprio.

0. **Base.** Rodar as suítes e registrar o estado inicial. Corrigir `test:db`. Gravar o spec em `docs/superpowers/specs/2026-12-28-mutantes-malfeitores-design.md`.
1. **Regra `linear_limits`** nas três camadas, com pgTAP.
2. **Dados e starter**, ajuda por etapa, fixture e testes de criação.
3. **Calculadora e editor de poderes**, web e mobile.
4. **Rolagens**, dados 3D e painéis.
5. **Avanço**, documentação e verificação final.

Fora desta versão: blocos de combate, regras de veículos e bases, kit de mapas, arquétipos prontos e conteúdo da 2ª edição.

## Arquivos principais

- **Regra:** `shared/rules/sheet-template.ts`, `creation-checks.ts`, `creation-grants.ts`; `backend/app/domain/models.py`, `creation_rules.py`; nova migração em `supabase/migrations/`.
  - `creation_rule_violations` parte de `20261029150000_demon_initial_choices.sql`; `validate_template_creation_rules` parte de `20261029120000_vampire_v3_complete.sql`. Confirmar com grep que são as últimas versões.
- **Sistema:** `shared/rules/system-starters.ts`, `step-help.ts`, `scripts/package-mobile-source.mjs`, `sheet-creation-wizard-fixture.tsx`.
- **Interface:** `frontend/components/sheet-wizard/`, `system-roll-panel.tsx`; `mobile/src/routes/fichas.nova.tsx`, `mobile/src/components/nexus/FieldInput.tsx`, `DicePanel.tsx`, `mobile/src/lib/dice.ts`.
- **Rolagens:** `backend/app/domain/system_rolls.py`, `backend/app/adapters/inbound/http/system_rolls.py`, `shared/dice3d/styles.ts`.
- **Documentos:** `docs/CHECKLIST_MM.md`, `docs/MM_CRIACAO_GUIADA.md`, `README.md`, `STATUS_FUNCIONALIDADES.md`.

**Reutilizar:** `makeStarter`; `itemPoints` (`creation-grants.ts:184`) e seus espelhos `item_points` e `private.creation_item_points`; `calculate_sheet`; `_check_new_values` (`backend/app/application/sheets/service.py:204`); `increment_xp`; `spend_meta_currency`.

## Verificação

- **Referência do livro:** os 15 arquétipos (p. 36-50) têm total impresso de 150 PP. Uso só os números, sem nomes, como casos de teste. O da p. 48 imprime 26 em Defesa, mas os valores custam 27; com 27 o total fecha.
- **Paridade:** os mesmos casos de `linear_limits` rodam em TS, Python e SQL e precisam dar o mesmo resultado.
- **Recusas:** 151 PP em NP 10, perícia acima de NP + 10, par de defesa em 21, item sem custo.
- **Calculadora:** custo fracionado, mínimo de 1 PP, Efeito Alternativo e Removível.
- **Rolagens:** `force_rolls` com 1 e 20 naturais, margens de 4, 5 e 10, capanga; rotas novas na lista de 401 de `test_api.py`.
- **Avanço:** gastar PP ganho, recusar gasto acima do saldo, marcar dano sem reavaliar limites.
- **Suítes:** `test:web`, `test:api`, `test:db`, `test:mobile`, `test:mobile:ui` e `npx tsc --noEmit -p .` em `frontend` e `mobile`. O teste novo entra à mão em `test:domain`.
- **Uso real:** criar um herói NP 10 em `/dev/sheet-wizard`, no desktop e em 390 px.
- **Segurança:** HawkScan após mudanças de código. `HAWK_API_KEY` está ausente, então a varredura fica pendente até você configurá-la.

## Riscos

- **Licença.** A página 2 reserva "pontos heroicos" e "pontos de poder" como Identidade de Produto, e o repositório é público, com anúncios previstos. Você optou pelos termos do livro. Concentro os rótulos em `mm-creation-data.ts`, o que torna a troca barata. Confiança média; não é parecer jurídico.
- **Conflito com a PR #15 (MÖRK BORG).** Ela altera `frontend/package.json` e `shared/dice3d`, que este trabalho também toca. O melhor é integrá-la antes da fase 2.
- **CI.** A PR #13 corrige o workflow e a #11 mexe na fixture V3, que o spec do Shadowlords aponta como falha já existente. Sem elas, o CI pode acusar erro alheio a este sistema.
- **Etapa de poderes.** São cerca de 56 efeitos, mais extras e falhas. Se a fase 3 crescer demais, entrego primeiro os efeitos com fórmula regular e deixo os especiais com custo manual sinalizado.

## Contratos entre as partes

`system_key` é `mutantes-malfeitores`; o rótulo em `values.sistema` é `Mutantes & Malfeitores`. Tipos em `shared/rules/mm-types.ts`; tipo da regra em `shared/rules/sheet-template.ts`.

### Semântica de `linear_limits` (igual em TS, Python e SQL)

- Campo ausente ou nulo vale 0. Valor que não é número inteiro viola a regra.
- Coleção soma `item_points` de cada item. Item valendo 0 viola a regra. Coleção ausente vale 0; valor que não é lista de textos viola.
- `max` exige soma `<= constant`; `equal` exige igualdade. Uma checagem que falha basta para violar a regra.
- Limites de forma: 1 a 60 checagens; 1 a 100 termos; `weight` inteiro diferente de 0, de -100 a 100; `constant` inteiro de -10000 a 10000; cada termo cita exatamente um campo numérico ou uma coleção; ids de checagem únicos; `fields` com até 100 ids e igual ao conjunto de campos numéricos citados.

### Campos da ficha

| Grupo | Ids |
|---|---|
| Identidade | `nome`, `identidade`, `grupo`, `base_operacoes`, `np_inicial` (1 a 20, padrão 10), `nivel_poder` (1 a 30, padrão 10) |
| Habilidades `H` | `forca`, `vigor`, `agilidade`, `destreza`, `luta`, `intelecto`, `prontidao`, `presenca` (-5 a 20); `aum_H`; fórmula `total_H = H + aum_H` |
| Defesas `D` | `esquiva` (agilidade), `aparar` (luta), `fortitude` (vigor), `vontade` (prontidao); `outros_D`; fórmula `total_D`; `outros_resistencia` e `total_resistencia` (vigor); `outros_iniciativa` e `total_iniciativa` (agilidade) |
| Perícias `P` | `per_P`, `outros_per_P`, fórmula `total_per_P`, com `P` em `acrobacia`, `atletismo`, `enganacao`, `furtividade`, `intimidacao`, `intuicao`, `investigacao`, `percepcao`, `persuasao`, `prestidigitacao`, `tecnologia`, `tratamento`, `veiculos` |
| Perícias nomeadas `S` | `nome_S`, `per_S`, `outros_per_S`, `total_per_S`, com `S` em `corpo_1..3` (luta), `distancia_1..4` (destreza), `especialidade_1..4` (intelecto) |
| Ataques | `ataque_1..4_nome`, `ataque_1..4_bonus`, `ataque_1..4_efeito`; `efeito_1..2_nome`, `efeito_1..2_graduacao` (sem teste de ataque) |
| Coleções | `vantagens`, `poderes`, `equipamento`, `complicacoes`, `condicoes` |
| Estado e recursos | `dano_penalidade` (0 a 50), `pontos_heroicos` (`pool`), `experiencia` ("Pontos de poder ganhos") |
| História | `motivacao` (obrigatória; é a primeira complicação), `aparencia`, `historia`, `notas` |
| Somas de PP | `pp_habilidades`, `pp_defesas`, `pp_pericias_a`, `pp_pericias_b`, `pp_pericias` |

### Regras do modelo

- `pp_orcamento`: checagem `total`, `equal` 0: `4×H + 1×per_* + 2×D + 2×vantagens + 2×poderes − 30×np_inicial`. Checagem `np`, `equal` 0: `nivel_poder − np_inicial`.
- `np_pericias`: uma checagem por perícia, id igual a `P` ou `S`: `H + aum_H + per + outros − nivel_poder ≤ 10`.
- `np_defesas`: `esquiva_resistencia`, `aparar_resistencia`, `fortitude_vontade`, com `− 2×nivel_poder ≤ 0`.
- `np_ataques`: `ataque_1..4` (`bonus + efeito − 2×nivel_poder ≤ 0`) e `efeito_1..2` (`graduacao − nivel_poder ≤ 0`).

### Itens de coleção

Todo item de `vantagens` e `poderes` termina com o custo em PP entre parênteses: `Ataque Poderoso (1)`, `Iniciativa Aprimorada 2 (2)`, `Voo: Voo 5 (10)`. Item de até 300 caracteres e custo de 1 a 99.

### Rolagens

`POST /api/v1/system-rolls/mutantes-malfeitores/{check,attack,resistance}`. Respostas em `mm-types.ts`. Pedidos (`extra="forbid"`, inteiros estritos, `chronicle` opcional como nas demais rotas):

- `check`: `bonus` (-20 a 60), `dc` (0 a 60), `circumstance` (-10 a 10, padrão 0), `routine` (padrão false), `hero_point` (padrão false).
- `attack`: `bonus`, `defense` (0 a 60, já com o 10 somado), `rank` (0 a 40), `circumstance`, `routine`, `critical_threat` (16 a 20, padrão 20), `effect` (`damage`, `affliction`, `other`).
- `resistance`: `bonus`, `rank`, `effect`, `penalty` (0 a 50, só para dano), `minion`, `hero_point`, `critical` (soma 5 na CD).
