/** Regras do rolador local, sem React: validação das entradas, rolagem por modo e histórico. */

import {
  DICE_LIMITS,
  rollExpression,
  rollHunter,
  rollMm,
  rollPool,
  rollShadowlords,
  rollShadowlordsOracle,
  rollSotdl,
  type DiceRoll,
} from "@/lib/dice";
import type { RollContext } from "@/lib/dice-roller";

export const HISTORY_KEY = "dice-roll-history-v1";
export const HISTORY_LIMIT = 30;
export const LABEL_LIMIT = 48;

export type RollMode = "expression" | "v5" | "sotdl" | "hunter" | "mm" | "shadowlords" | "mork-borg";

export type ShadowlordsKind = "test" | "spell" | "yes_no" | "golden";

export const ROLL_MODES: Array<{ mode: RollMode; label: string }> = [
  { mode: "expression", label: "NdM + modificador" },
  { mode: "v5", label: "Parada V5 local" },
  { mode: "sotdl", label: "d20 Demon Lord" },
  { mode: "hunter", label: "d10 Caçador" },
  { mode: "mm", label: "d20 M&M" },
  { mode: "shadowlords", label: "3d6 Shadowlords" },
  { mode: "mork-borg", label: "d20 MÖRK BORG" },
];

/** Entradas do formulário, todas como texto digitado, menos a escolha de somar Desespero. */
export type DiceInputs = {
  expression: string;
  modifier: string;
  poolSize: string;
  hunger: string;
  difficulty: string;
  willpowerDice: string;
  attribute: string;
  boons: string;
  banes: string;
  target: string;
  desperation: string;
  useDesperation: boolean;
  mmAction: "check" | "attack" | "resistance";
  mmBonus: string;
  mmDc: string;
  mmCircumstance: string;
  mmRoutine: boolean;
  mmHeroPoint: boolean;
  mmDefense: string;
  mmRank: string;
  mmThreat: string;
  mmEffect: "damage" | "affliction" | "other";
  mmPenalty: string;
  mmMinion: boolean;
  mmStaggered: boolean;
  mmCritical: boolean;
  slKind: ShadowlordsKind;
  slModifier: string;
  slSkilled: boolean;
  slTarget: string;
  damageDice: string;
  damageModifier: string;
  label: string;
};

export const INITIAL_INPUTS: DiceInputs = {
  expression: "2d6",
  modifier: "0",
  poolSize: "5",
  hunger: "0",
  difficulty: "3",
  willpowerDice: "3",
  attribute: "10",
  boons: "0",
  banes: "0",
  target: "10",
  desperation: "0",
  useDesperation: false,
  mmAction: "check",
  mmBonus: "0",
  mmDc: "10",
  mmCircumstance: "0",
  mmRoutine: false,
  mmHeroPoint: false,
  mmDefense: "10",
  mmRank: "0",
  mmThreat: "20",
  mmEffect: "damage",
  mmPenalty: "0",
  mmMinion: false,
  mmStaggered: false,
  mmCritical: false,
  slKind: "test",
  slModifier: "0",
  slSkilled: false,
  slTarget: "13",
  damageDice: "0",
  damageModifier: "0",
  label: "",
};

export function readInteger(value: string): number | null {
  return /^\d+$/.test(value.trim()) ? Number(value) : null;
}

/** Lê vários inteiros de uma vez; nulo se algum não for inteiro. */
export function readIntegers(values: string[]): number[] | null {
  const numbers = values.map(readInteger);
  return numbers.some((value) => value === null) ? null : (numbers as number[]);
}

function readModifier(text: string): number {
  if (!/^-?\d+$/.test(text.trim())) throw new Error("O modificador precisa ser um número inteiro.");
  const value = Number(text);
  if (!Number.isSafeInteger(value) || Math.abs(value) > DICE_LIMITS.maxModifier)
    throw new Error(`O modificador deve ficar entre -${DICE_LIMITS.maxModifier} e ${DICE_LIMITS.maxModifier}.`);
  return value;
}

function rollShadowlordsMode(
  inputs: DiceInputs,
  label: string,
): { roll: DiceRoll; context: RollContext } {
  const context: RollContext = { mode: "shadowlords" };
  if (inputs.slKind === "yes_no" || inputs.slKind === "golden")
    return { roll: rollShadowlordsOracle(inputs.slKind, label || undefined), context };
  const numbers = readIntegers([inputs.boons, inputs.banes, inputs.slTarget, inputs.damageDice]);
  if (!numbers)
    throw new Error("Dádivas, perdições, alvo e dados de dano precisam ser números inteiros.");
  const [boons, banes, target, damageDice] = numbers;
  const spell = inputs.slKind === "spell";
  return {
    roll: rollShadowlords({
      modifier: readSigned(inputs.slModifier, "O modificador"),
      skilled: inputs.slSkilled,
      boons: boons!,
      banes: banes!,
      target: target!,
      damageDice: damageDice!,
      damageModifier: readSigned(inputs.damageModifier, "O modificador de dano"),
      spell,
      label: label || "Shadowlords",
    }),
    context,
  };
}

function rollV5(inputs: DiceInputs, label: string): { roll: DiceRoll; context: RollContext } {
  const pool = readInteger(inputs.poolSize);
  const hunger = readInteger(inputs.hunger);
  if (pool === null || hunger === null) throw new Error("A parada e os dados de fome precisam ser números inteiros.");
  if (pool < 1 || pool > 30) throw new Error("A parada deve ter de 1 a 30 dados.");
  if (hunger > pool) throw new Error("Dados de fome não podem exceder a parada.");
  if (hunger > 5) throw new Error("Fome deve ficar entre 0 e 5.");
  const difficulty = readInteger(inputs.difficulty);
  return {
    roll: rollPool(pool, hunger, label || "V5 local"),
    context: { mode: "v5", hunger, ...(difficulty !== null && difficulty >= 1 ? { difficulty } : {}) },
  };
}

function readSigned(text: string, name: string): number {
  if (!/^-?\d+$/.test(text.trim())) throw new Error(`${name} precisa ser um número inteiro.`);
  return Number(text);
}

function rollMmInputs(inputs: DiceInputs, label: string): { roll: DiceRoll; context: RollContext } {
  const action = inputs.mmAction;
  const bonus = readSigned(inputs.mmBonus, "O bônus");
  const effect = inputs.mmEffect;
  const roll = action === "check"
    ? rollMm({ kind: "check", request: {
        bonus, dc: readSigned(inputs.mmDc, "A CD"), circumstance: readSigned(inputs.mmCircumstance, "A circunstância"),
        routine: inputs.mmRoutine, hero_point: inputs.mmHeroPoint,
      } }, label || "Teste M&M")
    : action === "attack"
      ? rollMm({ kind: "attack", request: {
          bonus, defense: readSigned(inputs.mmDefense, "A defesa"), rank: readSigned(inputs.mmRank, "A graduação"),
          circumstance: readSigned(inputs.mmCircumstance, "A circunstância"), routine: inputs.mmRoutine,
          critical_threat: readSigned(inputs.mmThreat, "A margem de ameaça"), effect,
        } }, label || "Ataque M&M")
      : rollMm({ kind: "resistance", request: {
          bonus, rank: readSigned(inputs.mmRank, "A graduação"), effect, hero_point: inputs.mmHeroPoint,
          penalty: effect === "damage" ? readSigned(inputs.mmPenalty, "A penalidade") : 0,
          minion: inputs.mmMinion, critical: inputs.mmCritical, staggered: effect === "damage" && inputs.mmStaggered,
        } }, label || "Resistência M&M");
  return { roll, context: { mode: "mm" } };
}

/** Característica da ficha que preenche o formulário; só traz os campos que ela conhece. */
export type MmTrait = { id: string; label: string; fill: Partial<DiceInputs> };

const MM_ABILITIES = [
  ["forca", "Força"], ["vigor", "Vigor"], ["agilidade", "Agilidade"], ["destreza", "Destreza"],
  ["luta", "Luta"], ["intelecto", "Intelecto"], ["prontidao", "Prontidão"], ["presenca", "Presença"],
] as const;
const MM_DEFENSES = [
  ["esquiva", "Esquiva", "agilidade"], ["aparar", "Aparar", "luta"], ["fortitude", "Fortitude", "vigor"],
  ["resistencia", "Resistência", "vigor"], ["vontade", "Vontade", "prontidao"],
] as const;
const MM_SKILLS = [
  ["acrobacia", "Acrobacia", "agilidade"], ["atletismo", "Atletismo", "forca"], ["enganacao", "Enganação", "presenca"],
  ["furtividade", "Furtividade", "agilidade"], ["intimidacao", "Intimidação", "presenca"], ["intuicao", "Intuição", "prontidao"],
  ["investigacao", "Investigação", "intelecto"], ["percepcao", "Percepção", "prontidao"], ["persuasao", "Persuasão", "presenca"],
  ["prestidigitacao", "Prestidigitação", "destreza"], ["tecnologia", "Tecnologia", "intelecto"], ["tratamento", "Tratamento", "intelecto"],
  ["veiculos", "Veículos", "destreza"],
] as const;
const MM_NAMED_SKILLS = [
  ["corpo", 3, "Combate corpo a corpo", "luta"], ["distancia", 4, "Combate à distância", "destreza"], ["especialidade", 4, "Especialidade", "intelecto"],
] as const;

/** Opções da ficha para a ação escolhida, com os totais somados dos campos brutos. */
export function mmSheetTraits(values: Record<string, unknown>, action: DiceInputs["mmAction"]): MmTrait[] {
  const num = (id: string) => (Number.isInteger(values[id]) ? (values[id] as number) : 0);
  const text = (id: string) => (typeof values[id] === "string" ? (values[id] as string).trim() : "");
  const ability = (id: string) => num(id) + num(`aum_${id}`);
  const trait = (id: string, label: string, bonus: number, extra: Partial<DiceInputs> = {}): MmTrait => ({
    id, label: `${label} (${bonus >= 0 ? "+" : ""}${bonus})`, fill: { mmBonus: String(bonus), ...extra },
  });
  if (action === "attack") {
    return [1, 2, 3, 4]
      .filter((index) => text(`ataque_${index}_nome`))
      .map((index) => trait(`ataque_${index}`, text(`ataque_${index}_nome`), num(`ataque_${index}_bonus`), { mmRank: String(num(`ataque_${index}_efeito`)) }));
  }
  const defenses = MM_DEFENSES.map(([id, label, base]) => {
    const total = ability(base) + num(id) + num(`outros_${id}`);
    const extra = action === "resistance" ? { mmPenalty: String(num("dano_penalidade")) } : {};
    return trait(id, label, total, extra);
  });
  if (action === "resistance") return defenses;
  return [
    ...MM_ABILITIES.map(([id, label]) => trait(id, label, ability(id))),
    trait("iniciativa", "Iniciativa", ability("agilidade") + num("outros_iniciativa")),
    ...MM_SKILLS.map(([id, label, base]) => trait(id, label, ability(base) + num(`per_${id}`) + num(`outros_per_${id}`))),
    ...MM_NAMED_SKILLS.flatMap(([prefix, count, group, base]) =>
      Array.from({ length: count }, (_, index) => `${prefix}_${index + 1}`)
        .filter((id) => text(`nome_${id}`))
        .map((id) => trait(id, `${group}: ${text(`nome_${id}`)}`, ability(base) + num(`per_${id}`) + num(`outros_per_${id}`)))),
    ...defenses,
  ];
}

/** Rola no modo escolhido; lança erro com a mensagem para o jogador quando a entrada é inválida. */
export function rollFor(mode: RollMode, inputs: DiceInputs): { roll: DiceRoll; context: RollContext } {
  const label = inputs.label.trim();
  if (label.length > LABEL_LIMIT) throw new Error(`O rótulo deve ter até ${LABEL_LIMIT} caracteres.`);
  if (mode === "expression") {
    return { roll: rollExpression(inputs.expression, readModifier(inputs.modifier), label || undefined), context: { mode } };
  }
  if (mode === "sotdl") {
    const numbers = readIntegers([inputs.attribute, inputs.boons, inputs.banes, inputs.target]);
    if (!numbers) throw new Error("Atributo, dádivas, perdições e alvo precisam ser números inteiros.");
    const [attribute, boons, banes, target] = numbers;
    return { roll: rollSotdl(attribute!, boons!, banes!, target!, label || "Shadow of the Demon Lord"), context: { mode } };
  }
  if (mode === "hunter") {
    const numbers = readIntegers([inputs.poolSize, inputs.desperation, inputs.difficulty]);
    if (!numbers) throw new Error("Parada, Desespero e dificuldade precisam ser números inteiros.");
    const [pool, desperation, difficulty] = numbers;
    return { roll: rollHunter(pool!, desperation!, inputs.useDesperation, difficulty!, label || "Caçador local"), context: { mode } };
  }
  if (mode === "mm") return rollMmInputs(inputs, label);
  if (mode === "shadowlords") return rollShadowlordsMode(inputs, label);
  return rollV5(inputs, label);
}

function isValidTerm(term: DiceRoll["terms"][number]): boolean {
  return Boolean(term)
    && typeof term.label === "string"
    && Array.isArray(term.rolls)
    && term.rolls.every((roll: number) => Number.isInteger(roll) && roll > 0 && roll <= DICE_LIMITS.maxFaces)
    && Number.isFinite(term.subtotal);
}

/** Aceita do histórico salvo só rolagens bem formadas, até o limite. */
export function validHistory(value: unknown): DiceRoll[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is DiceRoll => Boolean(
      item
      && typeof item === "object"
      && typeof item.id === "string"
      && typeof item.expression === "string"
      && Number.isFinite(item.total)
      && Number.isFinite(item.createdAt)
      && Array.isArray(item.terms)
      && item.terms.every(isValidTerm),
    ))
    .slice(0, HISTORY_LIMIT);
}

export function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(timestamp);
  } catch {
    return "Horário indisponível";
  }
}

export function describeTerms(roll: DiceRoll): string {
  return roll.terms.map((term) => `${term.label}: ${term.rolls.length ? term.rolls.join(", ") : term.subtotal}`).join(" · ");
}
