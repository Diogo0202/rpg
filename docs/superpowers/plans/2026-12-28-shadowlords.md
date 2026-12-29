# Shadowlords: contrato de execução

Desenho aprovado: `docs/superpowers/specs/2026-12-28-shadowlords-design.md`. Este arquivo fixa nomes, assinaturas e dono de cada arquivo. Em conflito com o desenho, vale este contrato.

## Ajustes ao desenho

- O banco recusa compra de XP a partir de valor negativo. O antigo `ajuste_mod_X` vira dois campos: `mod_xp_X` (0 a 5, comprado) e `maldicao_X` (-6 a 0).
- Custo `flat` cobraria um só valor por até cinco níveis. Campos numéricos usam a base `per_dot`; só a habilidade, que é item de coleção, usa `flat`.
- "Rolar" na criação segue o padrão de `step-help.ts`: um mapa por sistema em `shared/rules/creation-rolls.ts`, sem mudar o schema do modelo.

## Ficha (`system_key` `shadowlords`, rótulo `Shadowlords`)

Atributos `A` = `forca`, `agilidade`, `saude`, `inteligencia`, `sabedoria`, `personalidade`.

| Etapa | Campos |
|---|---|
| identity | `nome` (texto, obrigatório), `conceito` |
| attributes | `A` (número, inicial 9, 9 a 20), `mod_A` (fórmula `A // 13 + A // 16 + mod_xp_A + maldicao_A`) |
| skills | `ocupacao` e `origem` (select obrigatório), `origem_hab_1..3` (select dependente de `origem`; 2 e 3 têm "Nenhuma"), `habilidades` (coleção, `item_options` com as 36) |
| traits | `armas` (coleção), `armadura_bonus` (0 a 5), `escudo_bonus` (0 a 2), `equipamento` (coleção), `feiticos` (coleção), `bencaos` (coleção, até 3), `moedas` (0 a 999999) |
| resources | `pv_dado` (7 a 12), `pv_xp` (0 a 20), `pv_max`, `pv_perdidos` (0 a 200), `pv_atual`, `defesa_xp` (0 a 10), `defesa`, `mod_xp_A` (0 a 5), `maldicao_A` (-6 a 0), `experiencia` |
| story | `historia`, `notas` |

```
pv_max   = pv_dado + pv_xp + soma de mod_A
pv_atual = pv_max - pv_perdidos
defesa   = 10 + mod_agilidade + armadura_bonus + escudo_bonus + defesa_xp
```

Recurso: `{ id: "pv", label: "Pontos de Vida", field: "pv_perdidos", mode: "track", max_field: "pv_max" }`. Valor positivo em `spendMetaCurrency` é dano ou gasto; negativo é cura. A API recusa passar de `pv_max`, então a interface limita antes de enviar. `pv_atual <= 0` é morte.

## Contratos entre módulos

```ts
// shared/rules/shadowlords-creation-data.ts (frente 1)
SHADOWLORDS_ATTRIBUTES: Array<[id, label]>
SHADOWLORDS_SKILLS: string[]            // 36, ordem alfabética do livro
SHADOWLORDS_NAMES: string[]             // 36, ordem do d66
SHADOWLORDS_OCCUPATIONS: Array<{ name: string; weapons: string[]; skills: [string, string] }>  // 18, ordem da tabela
SHADOWLORDS_ORIGINS: Array<{ name: string; skills: string[] }>                                 // 18, ordem da tabela
SHADOWLORDS_STEP_HELP: Record<string, string>
SHADOWLORDS_CREDIT: { title; authors; license; licenseUrl; notice }  // textos do crédito

// shared/rules/creation-rolls.ts (frente 2)
type CreationRoll = { id: string; label: string; step: CreationStep; fields: string[]; roll(random: () => number): { values: Record<string, FieldValue>; detail: string } }
CREATION_ROLLS_BY_SYSTEM: Record<string, CreationRoll[]>
creationRolls(systemKey, step): CreationRoll[]

// shared/rules/shadowlords-catalog.ts (frente 10)
type ShadowlordsWeapon = { name; dice: 1|2|3; skills: string[]; types: string[]; cost: number; ranged: boolean; page: number; source: "manual" | "casa"; properties?: string[] }
SHADOWLORDS_WEAPONS, SHADOWLORDS_ARMOR, SHADOWLORDS_EQUIPMENT, SHADOWLORDS_SPELLS ({ name; cost; effect; page }), SHADOWLORDS_CURSES ({ min; max; effect; page }), SHADOWLORDS_BLESSINGS
SHADOWLORDS_INVENTORY_SCHEMA: SheetField[]

// shared/rules/shadowlords-bestiary.ts (frente 11)
type ShadowlordsCreature = { name; category; defense: number; hitPoints: number; attacks: Array<{ name; damage: string; count?: number }>; special?: string; page: number }
SHADOWLORDS_BESTIARY: ShadowlordsCreature[]

// shared/dice3d/shadowlords.ts e result.ts (frente 5)
shadowlordsDice(dice: number[]): DieRequest[]
shadowlordsResult(input: { dice: number[]; modifier: number; skillBonus: number; situational: number; hitPoints?: number; total: number; target: number; success: boolean; verdict: string }): TrayResult
```

### API (frente 3)

`POST /api/v1/system-rolls/shadowlords`

```
pedido:  modifier (-6..10), skilled (bool), boons (0..3), banes (0..3), target (1..40, padrão 13),
         damage_dice (0..6, padrão 0), damage_modifier (-6..10, padrão 0), chronicle?
resposta: dice [3], modifier, skill_bonus (0|1), situational (boons - banes), total, target, success,
          missing (0 em sucesso; target - total em falha), damage_dice (lista das faces), damage_total (null sem dano),
          potential_damage (mesmo valor do dano rolado, também em falha), verdict ("Sucesso" | "Falha")
```

O dano é rolado junto. Se o jogador pagar PV e virar o teste, `potential_damage` vale. Dano mínimo 1. Dádiva vale +1 e Perdição -1, somadas: decisão da casa.

`POST /api/v1/system-rolls/shadowlords/spell`: `modifier`, `skilled`, `boons`, `banes`, `target`, `chronicle?`. Resposta: a do teste, sem dano, mais `curse` (`null` em sucesso; em falha `{ roll: 11..66, min, max, effect }`). Gastar PV após a falha vira o teste e anula a Maldição, então a interface só a confirma quando o jogador aceita a falha.

`POST /api/v1/system-rolls/shadowlords/oracle`: `kind` (`"yes_no"` | `"golden"`). Resposta: `die`, `verdict`, `outcome`.

### XP (frente 7)

| Categoria | Campos | Base | Custo |
|---|---|---|---|
| `hit_points` | `pv_xp` | per_dot | 1 |
| `skill` | `habilidades` | flat | 2 |
| `defense` | `defesa_xp` | per_dot | 3 |
| `attribute` | `A` | per_dot | 4 |
| `modifier` | `mod_xp_A` | per_dot | 5 |

## Regras para todas as frentes

- Cada frente edita só os arquivos que possui. Precisa de mudança em arquivo alheio? Registre no relatório.
- Nenhuma frente faz commit, stash, checkout ou reset: a árvore é compartilhada.
- Nada de prosa do livro. Nomes, números e efeitos curtos em palavras próprias, com página.
- Nada de teste pulado ou afrouxado.
- Identificadores em inglês ou no padrão do arquivo vizinho; texto visível em português.
