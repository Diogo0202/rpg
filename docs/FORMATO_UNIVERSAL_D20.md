# Formato universal de ficha

Decisões do Diogo registradas em 29/12/2026:

- D&D segue só a edição mais recente, o SRD 5.2.1.
- D&D não limita a uma arma equipada. O personagem equipa o que conseguir segurar.
- Os dados de cada sistema vão num bloco próprio, sem converter números.

O Diogo adiou a conferência com o SRD 5.2.1 oficial. Até lá, o bloco `dnd5e` fica sem validação completa contra o SRD.

O arquivo leva o que é comum a todo personagem (nome, inventário, efeitos) e um bloco com os dados do sistema. Os números de um sistema nunca são convertidos para outro. Todos os modelos do Nexus exportam. Um programa de D&D 5ª edição aproveita as fichas com `system.id` igual a `dnd5e` e, nas demais, preserva o bloco e avisa.

## 1. Envelope

| Chave | Tipo | Regra |
| --- | --- | --- |
| `format` | texto | `rpg-nexus-universal` |
| `format_version` | inteiro | `1` |
| `name` | texto | 1 a 120 caracteres |
| `system.id` | texto | `^[a-z][a-z0-9-]{1,63}$` |
| `system.block_version` | inteiro | a partir de 1 |
| `inventory` | lista | até 500 itens |
| `effects` | lista | até 30 itens |
| `block` | objeto | formato definido pelo par `system.id` e `block_version` |

Todas as chaves são obrigatórias. `inventory` e `effects` vão como listas vazias quando não há dados.

O cofre usa `{"format":"rpg-nexus-universal-vault","format_version":1,"documents":[...]}`, com até 50 documentos e sistemas misturados.

`format_version` muda quando o envelope, o item ou o efeito mudam. `block_version` muda quando o bloco de um sistema muda, sem afetar os outros. A versão do modelo do Nexus (`block.template.version`) é uma terceira informação, independente das duas.

### Identificação do sistema

| `system.id` | `block_version` | Origem |
| --- | --- | --- |
| `dnd5e` | 1 | bloco da seção 4 |
| `vampire-v5`, `vampire-v3`, `hunter`, `one-ring`, `shadow-demon-lord`, `demon-the-fallen`, `shadowlords`, `mutantes-malfeitores`, `mork-borg` | 1 | `system_key` do modelo (seção 5) |
| `nexus-custom` | 1 | modelo sem `system_key` |

O backup Nexus v1 não guarda `system_key`. Ao exportar uma ficha da campanha, o programa lê `schema.system_key` do modelo aprovado. Ao exportar uma cópia do cofre local, compara os campos com os starters (`mechanicallyEquivalentFields`, em `frontend/lib/sheet-backup.ts`), sem os limites de campo, que cópias antigas não trazem. Sem correspondência, grava `nexus-custom` e não adivinha.

## 2. Inventário comum

| Chave | Tipo | Faixa | Obrigatória |
| --- | --- | --- | --- |
| `name` | texto | 1 a 160 | sim |
| `category` | texto | `weapon`, `armor`, `equipment`, `clothing`, `dwelling`, `vehicle`, `mount`, `animal` | sim |
| `quantity` | inteiro | 1 a 999 | sim |
| `notes` | texto | até 4000 | sim |
| `acquired` | booleano | | sim |
| `equipped` | booleano | só `weapon` ou `armor` adquiridos, um por categoria | sim |
| `sort_order` | inteiro | 0 a 9999 | sim |
| `data` | objeto | números do sistema; até 200 chaves | sim, pode ser `{}` |

Em `data`, cada chave segue `^[a-z][a-z0-9_]{1,63}$` e cada valor é texto (até 10000), booleano, número entre -1000000 e 1000000 ou lista de até 200 textos de 500. A única exceção é `custom_values`, um objeto cujos valores seguem a mesma regra.

Para os sistemas do Nexus, `data` leva `resource_cost`, `damage_bonus`, `damage_type`, `protection` e, quando existir, `custom_values`, com os limites atuais do backup. Em oito deles continua valendo um equipado por categoria, só `weapon` ou `armor`, porque o banco e o ataque do V5 dependem disso. O Um Anel v3 é a exceção: o banco deixa equipar qualquer categoria, sem limite, e um herói usa armadura, elmo, escudo e itens úteis ao mesmo tempo. O leitor reconhece esse modelo pela versão 3 e pelos campos `anel_armadura`, `anel_escudo`, `anel_elmo` e `anel_recompensa_alvo`.

Para `dnd5e`, as chaves reconhecidas em `data` são:

| Chave | Tipo | Regra |
| --- | --- | --- |
| `weight`, `cost_gp` | número | 0 a 1000000 (teto: formato). Peso e custo dos itens do pacote 5.2 |
| `damage_dice`, `versatile_damage_dice` | texto | como `1d8`; campos `damage` e `versatileDamage` das armas |
| `damage_type` | texto | `acid`, `bludgeoning`, `cold`, `fire`, `force`, `lightning`, `necrotic`, `piercing`, `poison`, `psychic`, `radiant`, `slashing`, `thunder` ou outro texto |
| `armor_kind` | texto | `light`, `medium`, `heavy` ou `shield` |
| `base_ac` | inteiro | 0 a 100 (teto: formato) |
| `hands_used` | inteiro | 0 a 20 (teto: formato). Mãos ocupadas agora pela linha inteira |

### Mãos e armadura em D&D

`equipped` vale para qualquer item adquirido de `dnd5e`, inclusive uma tocha em `equipment`, sem limite por categoria. Cada item equipado declara `data.hands_used`. O bloco declara `hands`, inteiro de 0 a 20, padrão 2.

- A soma de `hands_used` dos equipados não passa de `hands`.
- Duas adagas na mesma linha ocupam 2. A quantidade não multiplica o valor.
- Escudo ocupa mão. Armadura vestida ocupa 0. Arma guardada na bainha fica com `equipped` falso.
- Arma versátil leva o número de mãos em uso no momento. O pacote 5.2 diz que ela é usada com uma ou duas mãos (`tags.versatile.description`).
- Arma de duas mãos exige as duas ao atacar (`tags.two-handed.description`). Segurá-la sem atacar pode ocupar 1, por isso o leitor não impõe 2.
- No máximo uma armadura corporal (`armor_kind` `light`, `medium` ou `heavy`) equipada. O escudo (`shield`) é contado pelas mãos. Este limite é regra do formato; no pacote 5.2 não achei a regra: [falta detalhe real].
- Limite de escudos por criatura: [falta detalhe real].

Problemas viram aviso, e os dados ficam como estão. Item equipado sem `hands_used` válido é importado, com aviso, e não entra na soma. Item `armor` equipado sem `armor_kind` recebe aviso. Soma acima de `hands` recebe aviso, sem desequipar nada. `hands` fora da faixa recebe aviso e a soma não é conferida.

## 3. Efeitos comuns

| Chave | Tipo | Faixa |
| --- | --- | --- |
| `id` | texto | `^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$`, único |
| `label` | texto | 1 a 120 |
| `delta` | inteiro | -10 a 10 |
| `enabled` | booleano | |
| `applies_to_tags`, `exempt_tags` | lista de textos | até 20 de 64 |
| `remaining_scenes` | inteiro ou `null` | 0 a 1000 |
| `source_note` | texto ou `null` | até 500 |

`delta` vale na mecânica do sistema de origem (dados numa parada do V5, modificador numa jogada de d20). O leitor só aplica o efeito quando entende o `system.id`.

## 4. Bloco `dnd5e`, versão 1

### Fonte lida

Não li o SRD original. O host `www.dndbeyond.com` está fora da rede desta sessão e não achei o SRD no Drive. Li uma transcrição de terceiros publicada no npm, no formato Open Character Format: `@opencharacter/5e-srd-5.2@0.4.1`, edição declarada SRD 5.2.1, arquivos `dist/release.json`, `dist/i18n/en.json`, `pack.yaml` e `README.md`.

Abaixo, "campo `x`" significa `rules.fields.x` de `dist/release.json`. O número da seção e da página no SRD está pendente em todas as linhas: [falta detalhe real]. A validação estrita desta seção só entra no código depois que alguém conferir as regras no PDF oficial.

Licença declarada pelo pacote: CC BY 4.0 (`https://creativecommons.org/licenses/by/4.0/legalcode`). Crédito a reproduzir se o conteúdo entrar no app:

> This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

### Campos

Limites marcados com "formato" são escolha desta especificação para barrar arquivo abusivo, sem base em regra.

| Id | Tipo | Faixa | Fonte |
| --- | --- | --- | --- |
| `edition` | texto | só `srd-5.2.1` | edição declarada no pacote |
| `hands` | inteiro | 0 a 20, padrão 2 | regra do formato (seção 2) |
| `classes` | lista de `{name, level, subclass}` | 1 a 20 itens; `level` 1 a 20; soma até 20 | campos `level.total` e `xp.nextLevel` (tabela até 20) |
| `species` | texto | até 120 (formato) | conteúdo `species` |
| `background` | texto | até 120 (formato) | conteúdo `background` |
| `alignment` | texto | `lawful-good`, `neutral-good`, `chaotic-good`, `lawful-neutral`, `neutral`, `chaotic-neutral`, `lawful-evil`, `neutral-evil`, `chaotic-evil`, `unaligned` | campo `creature.alignment` |
| `size` | texto | `tiny`, `small`, `medium`, `large`, `huge`, `gargantuan` | campo `creature.size` |
| `xp` | inteiro | 0 a 1000000 (teto: formato) | campo `xp.current` |
| `abilities` | objeto com `str`, `dex`, `con`, `int`, `wis`, `cha` | inteiro 1 a 30, os seis obrigatórios | campos `abilities.*.base` |
| `saving_throw_proficiencies` | lista | subconjunto das seis habilidades | campo `proficiencies.saves` |
| `skill_proficiencies`, `skill_expertise` | listas | subconjunto das 18 perícias abaixo | campos `proficiencies.skills`, `proficiencies.expertise` |
| `hp` | `{max, current, temporary}` | `max` 1 a 10000; `current` 0 a `max`; `temporary` 0 a 10000 (tetos: formato) | campos `hp.base`, `hp.current`, `hp.temp`, `hp.max` |
| `hit_dice_spent` | inteiro | 0 à soma dos níveis | campos `hitDice.max`, `hitDice.spent` |
| `death_saves` | `{successes, failures}` | 0 a 3 cada | campos `deathSaves.*` |
| `armor_class` | inteiro | 0 a 100 (teto: formato) | campo `combat.ac` (sem armadura: 10 + mod. de Destreza) |
| `speed` | inteiro | 0 a 1000 (teto: formato) | campo `combat.speed` |
| `exhaustion` | inteiro | 0 a 6 | campo `conditions.exhaustion` |
| `conditions` | lista | `blinded`, `charmed`, `deafened`, `frightened`, `grappled`, `incapacitated`, `invisible`, `paralyzed`, `petrified`, `poisoned`, `prone`, `restrained`, `stunned`, `unconscious` | conteúdo do tipo `condition` |
| `heroic_inspiration` | booleano | | campo `heroicInspiration` |
| `spell_slots_used` | lista de 9 inteiros | 0 a 9 cada (teto: formato) | campos `spellSlots.level1..9.used` |
| `pact_slots_used` | inteiro | 0 a 9 (teto: formato) | campo `pactSlots.used` |
| `concentrating` | booleano | | campo `concentration.active` |
| `spells` | lista de `{name, level, prepared}` | até 500; `level` 0 a 9 (formato) | conteúdo do tipo `spell` |
| `coins` | `{cp, sp, ep, gp, pp}` | 0 a 1000000 (teto: formato) | campos `coins.*` |
| `senses` | `{darkvision, blindsight, tremorsense, truesight}` | 0 a 1000 (teto: formato) | campos `senses.*` |
| `damage_resistances`, `damage_immunities`, `damage_vulnerabilities` | listas de textos | até 50 de 64 (formato) | campos `damage.*` |
| `languages`, `tool_proficiencies`, `weapon_proficiencies`, `armor_proficiencies` | listas de textos | até 100 de 120 (formato) | campos `proficiencies.*` |
| `features` | lista de textos | até 200 de 500 (formato) | conteúdo dos tipos `feature`, `feat`, `trait` |
| `notes` | texto | até 10000 (formato) | |

`edition`, `classes`, `abilities` e `hp` são obrigatórios. Os demais podem faltar, e a falta significa "não informado", nunca zero.

Perícias, com a habilidade de cada uma (campos `skills.*`): `acrobatics` (dex), `animal_handling` (wis), `arcana` (int), `athletics` (str), `deception` (cha), `history` (int), `insight` (wis), `intimidation` (cha), `investigation` (int), `medicine` (wis), `nature` (int), `perception` (wis), `performance` (cha), `persuasion` (cha), `religion` (int), `sleight_of_hand` (dex), `stealth` (dex), `survival` (wis).

Valores derivados não vão no arquivo. Modificador é `floor((valor - 10) / 2)` (campo `abilities.str.mod`). Bônus de proficiência é `2 + floor((nível - 1) / 4)` (campo `proficiency.bonus`). Percepção passiva é 10 mais a perícia (campo `senses.passivePerception`). `hp.max` e `armor_class` vão gravados porque dependem de rolagens, talentos e equipamento que o arquivo não recalcula.

## 5. Sistemas do Nexus

O bloco é o par `template` e `values` do backup atual, copiado sem tradução:

| Chave do bloco | Origem |
| --- | --- |
| `template.name`, `template.version` | modelo aprovado |
| `template.fields` | campos projetados por `toBackupFields`, com `min`, `max`, `max_items` e demais limites |
| `template.rules_profile_version` | só quando o modelo tem (hoje, O Um Anel: 3) |
| `values` | `values` da ficha, com os mesmos ids |

Os limites de validação são os de `validateBackup`: 1 a 200 campos, ids `^[a-z][a-z0-9_]{1,63}$`, texto de valor até 10000, número entre -1000000 e 1000000, coleção até 200 itens de 500 caracteres. Fórmulas e rolagens viajam como texto em `expression`, não têm entrada em `values` e nunca são executadas na importação.

### Preenchimento por modelo

Cada linha descreve o starter atual em `shared/rules/system-starters.ts`.

A versão de cada modelo é a do starter e vai em `block.template.version`.

| `system.id` | Modelo | Campos | O que há em `values` e merece atenção |
| --- | --- | --- | --- |
| `vampire-v5` | Vampiro V5 essencial | 94 | atributos e habilidades em pontos, pontos por Disciplina (`disc_*`), `disciplinas` como lista de poderes, Fome, dano em Vitalidade e Vontade |
| `vampire-v3` | Vampiro V3 essencial | 103 | atributos, habilidades, `disc_*`, antecedentes (`ant_*`), virtudes, pontos de sangue, três tipos de dano |
| `hunter` | Caçador modular | 64 | credo, impulso, triunfos, distinções, dano. A Desesperação da célula pertence à campanha e não vai |
| `one-ring` | O Um Anel 2ª edição v3 | 94 | escolhas de criação (`anel_*`), atributos, perícias, recursos atuais; `custom_values` nos itens vai para `data` |
| `shadow-demon-lord` | Shadow of the Demon Lord nível 0 | 41 | atributos, ancestralidade, trilhas, talentos, magias |
| `demon-the-fallen` | Demônio: A Queda básico | 107 | atributos, habilidades, antecedentes, doutrinas (`dou_*`), Fé e Tormento |
| `shadowlords` | Shadowlords 3ª edição | 51 | seis atributos próprios, ocupação, origem, habilidades, moedas, pontos de vida |
| `mutantes-malfeitores` | Mutantes & Malfeitores 3ª edição | 166 | graduações, defesas, perícias, poderes, condições |
| `mork-borg` | MÖRK BORG | 29 | quatro habilidades, classe, armas, pergaminhos, presságios, prata |

Shadow of the Demon Lord e Shadowlords usam d20, mas não são a 5ª edição: vão no próprio bloco, como os outros.

### O que não entra

Retrato, histórico de rolagens, diário, célula do Caçador e vínculo com a campanha não fazem parte do backup atual. Nível, tags e conceito do cofre local são metadados do navegador e também ficam de fora, salvo quando o conceito é um campo do modelo.

## 6. Leitura e validação

O arquivo é entrada não confiável. A ordem de checagem é:

1. Tamanho: o texto tem até 50 MiB antes de ser interpretado; cada documento, até 1 MiB.
2. JSON válido; sem número infinito nem inteiro além de 2^53, que não voltariam iguais (decimais longos são arredondados); profundidade até 20; listas até 10000; chaves `__proto__`, `constructor` e `prototype` recusadas em qualquer nível.
3. Envelope, itens e efeitos com chaves exatas. Chave desconhecida neles recusa o documento, com o nome da chave na mensagem.
4. Bloco dos sistemas do Nexus: validação estrita do backup (seção 5). Bloco `dnd5e`: nesta etapa, só segurança; a validação estrita da seção 4 espera a conferência do PDF. Nada é cortado para caber.

Textos são exibidos como texto, sem HTML. Endereços dentro do arquivo não são abertos. Identificadores do arquivo (campanha, dono, ficha) não concedem permissão: a gravação segue as regras de acesso da conta que importa.

### Sistema ou versão desconhecidos

| Situação | O leitor faz |
| --- | --- |
| `format_version` desconhecido | não interpreta, mantém o arquivo original e informa a versão encontrada |
| `system.id` desconhecido | valida envelope e segurança, mostra nome, inventário e efeitos em leitura, guarda `block` e `data` intactos e avisa |
| `block_version` maior que o suportado | igual à linha anterior, informando as duas versões |
| `edition` diferente de `srd-5.2.1` em `dnd5e` | igual à linha de `system.id` desconhecido, informando a edição |
| modelo com campos diferentes dos aprovados | guarda no cofre e recusa a restauração, como hoje. O número da versão não entra na comparação |

Guardar intacto significa que uma nova exportação grava o mesmo `system`, o mesmo `block` e o mesmo `data` (igualdade de conteúdo JSON). Um leitor nunca descarta dado em silêncio. Quando não conseguir guardar o bloco, recusa o arquivo.

## 7. Relação com o modelo Nexus

Exportar os nove sistemas exige apenas o conversor de `SheetBackup` para este envelope e a volta.

Importar um bloco no Nexus reconstrói o `SheetBackup`: `name`, `block.template`, `block.values`, `effects` e o inventário, com `data` de volta aos campos do item. A restauração na campanha exige um modelo aprovado com os mesmos campos. Cópias antigas, sem os limites de campo, são aceitas. As restrições do banco precisam aparecer na tela; um Caçador sem as escolhas de criação, por exemplo, é recusado.

Em O Um Anel v3, quem mestra restaura um herói evoluído ou uma ficha sem as escolhas de criação, como as vindas do Atlas. O arquivo do jogador passa pelas regras de criação, e por isso um herói que mudou em jogo é recusado. Limites, tipos e opções valem para os dois.

Para `dnd5e` falta tudo no app, porque não há starter de D&D. Seriam necessários:

- um modelo com `system_key` `dnd5e` e campos para a seção 4 (o limite de 200 campos comporta a lista), com modificadores em campos `formula` usando `//`, que `backend/app/domain/sheet_calculations.py` aceita. Suporte no SQL e no mobile: não verificado;
- uma forma de guardar `classes`, `spells` e `hp`, que têm estrutura e hoje só caberiam como listas de texto e campos soltos;
- categorias e números de item que aceitem peso, custo e dano em dados, já que o inventário atual limita três números a 0..10;
- as regras de criação, se o app for criar fichas de D&D, e o crédito CC BY 4.0 visível.

## 8. Exemplo d20 completo

```json
{
  "format": "rpg-nexus-universal",
  "format_version": 1,
  "name": "Brenna Hale",
  "system": { "id": "dnd5e", "block_version": 1 },
  "inventory": [
    { "name": "Espada longa", "category": "weapon", "quantity": 1, "notes": "", "acquired": true, "equipped": true, "sort_order": 0, "data": { "damage_dice": "1d8", "versatile_damage_dice": "1d10", "damage_type": "slashing", "weight": 3, "hands_used": 1 } },
    { "name": "Escudo", "category": "armor", "quantity": 1, "notes": "", "acquired": true, "equipped": true, "sort_order": 1, "data": { "armor_kind": "shield", "base_ac": 2, "weight": 6, "hands_used": 1 } },
    { "name": "Cota de malha", "category": "armor", "quantity": 1, "notes": "", "acquired": true, "equipped": true, "sort_order": 2, "data": { "armor_kind": "heavy", "hands_used": 0 } },
    { "name": "Corda", "category": "equipment", "quantity": 1, "notes": "15 metros", "acquired": true, "equipped": false, "sort_order": 3, "data": {} }
  ],
  "effects": [
    { "id": "bencao", "label": "Bênção", "delta": 2, "enabled": true, "applies_to_tags": ["salvaguarda"], "exempt_tags": [], "remaining_scenes": 1, "source_note": null }
  ],
  "block": {
    "edition": "srd-5.2.1",
    "hands": 2,
    "classes": [{ "name": "fighter", "level": 3, "subclass": "champion" }],
    "species": "human",
    "background": "soldier",
    "alignment": "neutral-good",
    "size": "medium",
    "xp": 900,
    "abilities": { "str": 16, "dex": 14, "con": 14, "int": 10, "wis": 12, "cha": 8 },
    "saving_throw_proficiencies": ["str", "con"],
    "skill_proficiencies": ["athletics", "perception"],
    "skill_expertise": [],
    "hp": { "max": 28, "current": 20, "temporary": 0 },
    "hit_dice_spent": 1,
    "death_saves": { "successes": 0, "failures": 0 },
    "armor_class": 18,
    "speed": 30,
    "exhaustion": 0,
    "conditions": [],
    "heroic_inspiration": false,
    "spell_slots_used": [0, 0, 0, 0, 0, 0, 0, 0, 0],
    "pact_slots_used": 0,
    "concentrating": false,
    "spells": [],
    "coins": { "cp": 0, "sp": 5, "ep": 0, "gp": 12, "pp": 0 },
    "senses": { "darkvision": 0, "blindsight": 0, "tremorsense": 0, "truesight": 0 },
    "damage_resistances": [],
    "damage_immunities": [],
    "damage_vulnerabilities": [],
    "languages": ["common"],
    "tool_proficiencies": [],
    "weapon_proficiencies": ["simple", "martial"],
    "armor_proficiencies": ["light", "medium", "heavy", "shield"],
    "features": ["Second Wind"],
    "notes": ""
  }
}
```

Os valores de classe, espécie, antecedente e proficiências ilustram o formato. Não conferi a lista deles no SRD.

## 9. Exemplo de Vampiro V5

Para caber aqui, `template.fields` traz cinco dos 94 campos do starter. Um arquivo exportado leva todos. O `version` do exemplo é ilustrativo. Como está, o exemplo valida como modelo de cinco campos e não restaura sobre o starter.

```json
{
  "format": "rpg-nexus-universal",
  "format_version": 1,
  "name": "Lívia Vesper",
  "system": { "id": "vampire-v5", "block_version": 1 },
  "inventory": [
    { "name": "Faca robusta", "category": "weapon", "quantity": 1, "notes": "Arma branca discreta.", "acquired": true, "equipped": true, "sort_order": 0, "data": { "resource_cost": 1, "damage_bonus": 1, "damage_type": "superficial", "protection": 0 } }
  ],
  "effects": [
    { "id": "ferida", "label": "Ferida", "delta": -1, "enabled": true, "applies_to_tags": ["fisico"], "exempt_tags": [], "remaining_scenes": null, "source_note": null }
  ],
  "block": {
    "template": {
      "name": "Vampiro V5 essencial",
      "version": 3,
      "fields": [
        { "id": "nome", "label": "Nome", "kind": "text", "required": true, "options": [], "expression": null },
        { "id": "forca", "label": "Força", "kind": "number", "required": true, "options": [], "expression": null, "min": 1, "max": 5 },
        { "id": "vigor", "label": "Vigor", "kind": "number", "required": true, "options": [], "expression": null, "min": 1, "max": 5 },
        { "id": "fome", "label": "Fome", "kind": "number", "required": false, "options": [], "expression": null, "min": 0, "max": 5 },
        { "id": "disciplinas", "label": "Poderes de Disciplina", "kind": "collection", "required": false, "options": [], "expression": null }
      ]
    },
    "values": { "nome": "Lívia Vesper", "forca": 2, "vigor": 3, "fome": 2, "disciplinas": ["Sentidos Aguçados"] }
  }
}
```

## 10. Pendência

- Conferir as regras da seção 4 e da regra de mãos no PDF oficial do SRD 5.2.1. Adiada pelo Diogo, sem responsável definido. O bloco `dnd5e` segue sem validação completa contra o SRD.
