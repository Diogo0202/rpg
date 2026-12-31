import type { CreationRule, CreationStep, FieldValue, LinearCheck, LinearTerm, MetaCurrency, SheetField } from "./sheet-template.ts";

// Mutantes & Malfeitores 3ª edição: nomes curtos e números do Módulo Básico (pp. 14-28 e 56-75 do PDF).
// Todos os rótulos do sistema ficam neste arquivo, para que trocar um nome seja uma edição só.
// Os limites min/max dos campos são técnicos (NP até 30), fora os das habilidades (-5 a 20).

export const MM_TEMPLATE_NAME = "Mutantes & Malfeitores 3ª edição";

const HERO_POINTS = "Pontos heroicos";
const POWER_POINTS = "Pontos de poder";
const POWER_POINTS_LOWER = POWER_POINTS.toLowerCase();
export const MM_EXPERIENCE_LABEL = `${POWER_POINTS} ganhos`;

export const MM_META_CURRENCIES: MetaCurrency[] = [
  { id: "pontos_heroicos", label: HERO_POINTS, field: "pontos_heroicos", mode: "pool" },
];

export const MM_ABILITIES: Array<[string, string]> = [
  ["forca", "Força"], ["vigor", "Vigor"], ["agilidade", "Agilidade"], ["destreza", "Destreza"],
  ["luta", "Luta"], ["intelecto", "Intelecto"], ["prontidao", "Prontidão"], ["presenca", "Presença"],
];

/** Defesas compráveis com a habilidade que dá a base. Resistência não se compra e fica à parte. */
export const MM_DEFENSES: Array<[string, string, string]> = [
  ["esquiva", "Esquiva", "agilidade"], ["aparar", "Aparar", "luta"],
  ["fortitude", "Fortitude", "vigor"], ["vontade", "Vontade", "prontidao"],
];

export const MM_SKILLS: Array<[string, string, string]> = [
  ["acrobacia", "Acrobacia", "agilidade"], ["atletismo", "Atletismo", "forca"], ["enganacao", "Enganação", "presenca"],
  ["furtividade", "Furtividade", "agilidade"], ["intimidacao", "Intimidação", "presenca"], ["intuicao", "Intuição", "prontidao"],
  ["investigacao", "Investigação", "intelecto"], ["percepcao", "Percepção", "prontidao"], ["persuasao", "Persuasão", "presenca"],
  ["prestidigitacao", "Prestidigitação", "destreza"], ["tecnologia", "Tecnologia", "intelecto"],
  ["tratamento", "Tratamento", "intelecto"], ["veiculos", "Veículos", "destreza"],
];

/** Perícias com nome escolhido pelo jogador: prefixo do id, rótulo, habilidade e espaços na ficha. */
const SKILL_SLOTS: Array<[string, string, string, number]> = [
  ["corpo", "Combate corpo a corpo", "luta", 3],
  ["distancia", "Combate à distância", "destreza", 4],
  ["especialidade", "Especialidade", "intelecto", 4],
];
export const MM_NAMED_SKILLS: Array<[string, string, string]> = SKILL_SLOTS.flatMap(([prefix, label, ability, count]) =>
  Array.from({ length: count }, (_, index): [string, string, string] => [`${prefix}_${index + 1}`, `${label} ${index + 1}`, ability]));

const ALL_SKILLS = [...MM_SKILLS, ...MM_NAMED_SKILLS];
const ATTACKS = [1, 2, 3, 4];
const EFFECTS = [1, 2];

export type MmFieldSeed = SheetField & { initial?: FieldValue };

function seed(id: string, label: string, kind: SheetField["kind"], extra: Partial<MmFieldSeed> = {}): MmFieldSeed {
  return { id, label, kind, required: false, options: [], expression: null, ...extra };
}
const text = (id: string, label: string, required = false) => seed(id, label, "text", { initial: "", required });
const number = (id: string, label: string, min: number, max: number, initial = 0, required = false) =>
  seed(id, label, "number", { min, max, initial, required });
const formula = (id: string, label: string, expression: string) => seed(id, label, "formula", { expression });
const collection = (id: string, label: string, extra: Partial<MmFieldSeed> = {}) => seed(id, label, "collection", { initial: [], ...extra });

/** Divide uma soma longa: cada fórmula aceita até 120 caracteres. */
function sumChunks(ids: string[], limit = 120): string[] {
  const chunks: string[] = [];
  for (const id of ids) {
    const last = chunks[chunks.length - 1];
    if (last !== undefined && last.length + 3 + id.length <= limit) chunks[chunks.length - 1] = `${last} + ${id}`;
    else chunks.push(id);
  }
  return chunks;
}

const identityFields = [
  text("nome", "Nome", true), text("identidade", "Identidade"), text("grupo", "Grupo"), text("base_operacoes", "Base de operações"),
  number("np_inicial", "Nível de poder inicial", 1, 20, 10, true), number("nivel_poder", "Nível de poder", 1, 30, 10, true),
];

const abilityFields = MM_ABILITIES.flatMap(([id, label]) => [
  number(id, label, -5, 20, 0, true),
  number(`aum_${id}`, `${label} (aumento por poder)`, 0, 20),
  formula(`total_${id}`, `${label} total`, `${id} + aum_${id}`),
]);

const defenseFields = [
  ...MM_DEFENSES.flatMap(([id, label, ability]) => [
    number(id, label, 0, 40),
    number(`outros_${id}`, `${label} (outros)`, -20, 40),
    formula(`total_${id}`, `${label} total`, `total_${ability} + ${id} + outros_${id}`),
  ]),
  number("outros_resistencia", "Resistência (outros)", -20, 40),
  formula("total_resistencia", "Resistência total", "total_vigor + outros_resistencia"),
  number("outros_iniciativa", "Iniciativa (outros)", -20, 60),
  formula("total_iniciativa", "Iniciativa total", "total_agilidade + outros_iniciativa"),
];

const skillRanks = (id: string, label: string, ability: string) => [
  number(`per_${id}`, label, 0, 50),
  number(`outros_per_${id}`, `${label} (outros)`, -20, 40),
  formula(`total_per_${id}`, `${label} total`, `total_${ability} + per_${id} + outros_per_${id}`),
];
const skillFields = [
  ...MM_SKILLS.flatMap(([id, label, ability]) => skillRanks(id, label, ability)),
  ...MM_NAMED_SKILLS.flatMap(([id, label, ability]) => [text(`nome_${id}`, `${label}: nome`), ...skillRanks(id, label, ability)]),
];

const attackFields = [
  ...ATTACKS.flatMap((n) => [
    text(`ataque_${n}_nome`, `Ataque ${n}: nome`),
    number(`ataque_${n}_bonus`, `Ataque ${n}: bônus`, -20, 60),
    number(`ataque_${n}_efeito`, `Ataque ${n}: efeito`, 0, 40),
  ]),
  ...EFFECTS.flatMap((n) => [
    text(`efeito_${n}_nome`, `Efeito sem teste ${n}: nome`),
    number(`efeito_${n}_graduacao`, `Efeito sem teste ${n}: graduação`, 0, 40),
  ]),
];

const advantageField = collection("vantagens", "Vantagens", { max_length: 300 });
const powerField = collection("poderes", "Poderes", { max_length: 300 });
const collectionFields = [
  advantageField, powerField, collection("equipamento", "Equipamento"),
  collection("complicacoes", "Complicações", { required: true }), collection("condicoes", "Condições"),
];

const stateFields = [number("dano_penalidade", "Penalidade de dano", 0, 50), number("pontos_heroicos", HERO_POINTS, 0, 99)];

const storyFields = [text("motivacao", "Motivação", true), text("aparencia", "Aparência"), text("historia", "História"), text("notas", "Notas")];

// Perícia custa 1 ponto por 2 graduações: a soma sai em parciais e a última divide por 2.
const skillChunks = sumChunks(ALL_SKILLS.map(([id]) => `per_${id}`));
const skillChunkIds = skillChunks.map((_, index) => `pp_pericias_${String.fromCharCode(97 + index)}`);
const abilitySum = formula("pp_habilidades", `${POWER_POINTS} em habilidades`, `2 * (${MM_ABILITIES.map(([id]) => id).join(" + ")})`);
const defenseSum = formula("pp_defesas", `${POWER_POINTS} em defesas`, MM_DEFENSES.map(([id]) => id).join(" + "));
const skillSums = [
  ...skillChunks.map((expression, index) => formula(skillChunkIds[index], `Graduações de perícia (parcial ${index + 1})`, expression)),
  formula("pp_pericias", `${POWER_POINTS} em perícias`, `(${skillChunkIds.join(" + ")}) / 2`),
];

export const MM_FIELDS: MmFieldSeed[] = [
  ...identityFields, ...abilityFields, ...defenseFields, ...skillFields, ...attackFields,
  ...collectionFields, ...stateFields, ...storyFields, abilitySum, defenseSum, ...skillSums,
];

const ids = (fields: MmFieldSeed[]) => fields.map((field) => field.id);

/**
 * Campos numéricos por trás de um traço rolado. A crônica só registra campos numéricos, e os
 * totais da ficha são fórmulas: "total_forca" vale "forca" e "aum_forca".
 */
export function mmTraitFields(id: string): string[] {
  const field = MM_FIELDS.find((item) => item.id === id);
  if (field?.kind !== "formula") return [id];
  return field.expression!.split(" + ").flatMap(mmTraitFields);
}

export const MM_STEPS: Record<Exclude<CreationStep, "other">, string[]> = {
  identity: ids(identityFields),
  attributes: ids([...abilityFields, abilitySum]),
  skills: ids([...skillFields, ...skillSums]),
  traits: ["vantagens", "poderes", "equipamento"],
  resources: [...ids([...defenseFields, defenseSum, ...attackFields, ...stateFields]), "condicoes", "experiencia"],
  story: ["complicacoes", ...ids(storyFields)],
};

const term = (field: string, weight = 1): LinearTerm => ({ weight, field });
const terms = (weight: number, ...fields: string[]) => fields.map((field) => term(field, weight));
const atMost = (id: string, label: string, constant: number, list: LinearTerm[]): LinearCheck =>
  ({ id, label, relation: "max", constant, terms: list });
const exactly = (id: string, label: string, list: LinearTerm[]): LinearCheck =>
  ({ id, label, relation: "equal", constant: 0, terms: list });

function linear(id: string, label: string, checks: LinearCheck[]): CreationRule {
  const fields = [...new Set(checks.flatMap((check) => check.terms.flatMap((item) => item.field ? [item.field] : [])))];
  return { type: "linear_limits", id, label, fields, checks };
}

/** Parcelas do total de uma defesa: habilidade, aumento, graduação comprada e outros. */
const defenseTerms = (id: string) => {
  const ability = MM_DEFENSES.find(([defense]) => defense === id)![2];
  return terms(1, ability, `aum_${ability}`, id, `outros_${id}`);
};
const toughnessTerms = terms(1, "vigor", "aum_vigor", "outros_resistencia");
const defensePair = (id: string, label: string, list: LinearTerm[]) => atMost(id, label, 0, [...list, term("nivel_poder", -2)]);

export const MM_CREATION_RULES: CreationRule[] = [
  linear("pp_orcamento", `Orçamento de ${POWER_POINTS_LOWER}`, [
    // Tudo dobrado, porque 1 ponto compra 2 graduações de perícia.
    exactly("total", `Total de ${POWER_POINTS_LOWER} (contado em meios pontos)`, [
      ...terms(4, ...MM_ABILITIES.map(([id]) => id)),
      ...terms(1, ...ALL_SKILLS.map(([id]) => `per_${id}`)),
      ...terms(2, ...MM_DEFENSES.map(([id]) => id)),
      { weight: 2, collection: advantageField.id },
      { weight: 2, collection: powerField.id },
      term("np_inicial", -30),
    ]),
    exactly("np", "Nível de poder igual ao inicial", [term("nivel_poder"), term("np_inicial", -1)]),
  ]),
  linear("np_pericias", "Limite de perícia", ALL_SKILLS.map(([id, label, ability]) =>
    atMost(id, label, 10, [...terms(1, ability, `aum_${ability}`, `per_${id}`, `outros_per_${id}`), term("nivel_poder", -1)]))),
  linear("np_defesas", "Limites de defesa", [
    defensePair("esquiva_resistencia", "Esquiva + Resistência", [...defenseTerms("esquiva"), ...toughnessTerms]),
    defensePair("aparar_resistencia", "Aparar + Resistência", [...defenseTerms("aparar"), ...toughnessTerms]),
    defensePair("fortitude_vontade", "Fortitude + Vontade", [...defenseTerms("fortitude"), ...defenseTerms("vontade")]),
  ]),
  linear("np_ataques", "Limites de ataque e efeito", [
    ...ATTACKS.map((n) => atMost(`ataque_${n}`, `Ataque ${n}`, 0,
      [term(`ataque_${n}_bonus`), term(`ataque_${n}_efeito`), term("nivel_poder", -2)])),
    ...EFFECTS.map((n) => atMost(`efeito_${n}`, `Efeito sem teste ${n}`, 0,
      [term(`efeito_${n}_graduacao`), term("nivel_poder", -1)])),
  ]),
];

export const MM_STEP_HELP: Record<string, string> = {
  identity: `O nível de poder inicial define o orçamento (15 ${POWER_POINTS_LOWER} por nível) e o nível de poder define os limites. Na criação os dois são iguais.`,
  attributes: `${MM_ABILITIES.map(([, label]) => label).join(", ")} vão de -5 a 20 e custam 2 ${POWER_POINTS_LOWER} por graduação; cada graduação negativa devolve 2. O aumento por poder já está pago no custo do poder.`,
  skills: `2 graduações custam 1 ponto de poder. O total (habilidade, graduação e outros) não passa de nível de poder + 10. Dê um nome a cada espaço de ${SKILL_SLOTS.map(([, label]) => label.toLowerCase()).join(", ")} que usar.`,
  traits: `Cada graduação de vantagem custa 1 ponto de poder. Cada item de vantagem ou poder termina com o custo entre parênteses, como "Ataque Poderoso (1)". O equipamento vem da vantagem Equipamento e não soma de novo.`,
  resources: `Cada graduação comprada em ${MM_DEFENSES.map(([, label]) => label).join(", ")} custa 1 ponto de poder; Resistência só sobe com poderes e vantagens. Limites: Esquiva ou Aparar + Resistência e Fortitude + Vontade até 2 × nível de poder; bônus de ataque + efeito até 2 × nível de poder; efeito sem teste de ataque até o nível de poder.`,
  story: "A motivação é a primeira complicação. Registre pelo menos mais uma.",
};
