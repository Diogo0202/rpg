import type { CheckResult, DieRoll } from "../../../shared/rules/mork-borg/contracts.ts";
import { resolveAttack, resolveCheck, resolveResistance, type MmAttackRequest, type MmCheckRequest, type MmResistanceRequest } from "../../../shared/rules/mm-rolls.ts";
import type { MmRollResult } from "../../../shared/rules/mm-types.ts";

/**
 * Local dice roller. Resolves NdM terms and integer modifiers with
 * crypto.getRandomValues (rejection sampling). No eval/Function.
 */
import { SHADOWLORDS_CURSES } from "../../../shared/rules/shadowlords-catalog.ts";

export const DICE_LIMITS = {
  maxDice: 100,
  maxFaces: 1000,
  maxTerms: 10,
  maxModifier: 1000,
} as const;

export type DiceDiceTerm = { sign: 1 | -1; count: number; faces: number };
export type DiceConstantTerm = { sign: 1 | -1; constant: number };
export type DiceTerm = DiceDiceTerm | DiceConstantTerm;
export type DiceRoll = {
  id: string;
  expression: string;
  terms: { label: string; rolls: number[]; subtotal: number }[];
  total: number;
  createdAt: number;
  label?: string;
  pool?: { successes: number; tens: number; hungerDice: number[] };
  sotdl?: { target: number; success: boolean; critical: boolean };
  mm?: MmRollResult;
  shadowlords?: ShadowlordsOutcome;
  morkBorg?: { message: string; check?: CheckResult };
  hunter?: {
    difficulty: number;
    success: boolean;
    critical: boolean;
    criticalPairs: number;
    desperationOnes: number;
    desperationConsequence: "despair" | "table_choice" | null;
  };
};

/** Same names as the API contract of /system-rolls/shadowlords (and /spell, /oracle). */
export type ShadowlordsOutcome =
  | {
      kind: "test" | "spell";
      modifier: number;
      skill_bonus: 0 | 1;
      situational: number;
      target: number;
      success: boolean;
      missing: number;
      damage_dice: number[];
      damage_total: number | null;
      potential_damage: number | null;
      curse: { roll: number; min: number; max: number; effect: string } | null;
    }
  | { kind: "yes_no" | "golden"; die: number; verdict: string; outcome: "yes" | "no" | "face" };

export function parseDice(input: string): DiceTerm[] {
  if (typeof input !== "string") throw new Error("Informe uma expressão como 2d6+3.");
  const expr = input.replace(/\s+/g, "").toLowerCase();
  if (!expr || expr.length > 60) throw new Error("Informe uma expressão como 2d6+3.");
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(expr))
    throw new Error("Use apenas termos NdM e números, unidos por + ou -.");
  const parts = expr.match(/[+-]?(\d*d\d+|\d+)/g) ?? [];
  if (parts.length > DICE_LIMITS.maxTerms)
    throw new Error(`No máximo ${DICE_LIMITS.maxTerms} termos.`);
  let totalDice = 0;
  return parts.map((part) => {
    const sign: 1 | -1 = part.startsWith("-") ? -1 : 1;
    const body = part.replace(/^[+-]/, "");
    if (body.includes("d")) {
      const [countRaw, facesRaw] = body.split("d");
      const count = countRaw ? Number(countRaw) : 1;
      const faces = Number(facesRaw);
      if (!Number.isSafeInteger(count) || count < 1) throw new Error("Role ao menos 1 dado.");
      if (!Number.isSafeInteger(faces) || faces < 2 || faces > DICE_LIMITS.maxFaces)
        throw new Error(`Dados devem ter entre 2 e ${DICE_LIMITS.maxFaces} faces.`);
      totalDice += count;
      if (totalDice > DICE_LIMITS.maxDice)
        throw new Error(`No máximo ${DICE_LIMITS.maxDice} dados por rolagem.`);
      return { sign, count, faces };
    }
    const constant = Number(body);
    if (!Number.isSafeInteger(constant) || constant > DICE_LIMITS.maxModifier)
      throw new Error(`Modificador máximo: ${DICE_LIMITS.maxModifier}.`);
    return { sign, constant };
  });
}

export function randomInt(
  faces: number,
  source: (arr: Uint32Array) => unknown = (a) => crypto.getRandomValues(a),
): number {
  if (!Number.isInteger(faces) || faces < 2 || faces > DICE_LIMITS.maxFaces)
    throw new Error("Número de faces inválido.");
  const limit = Math.floor(0x100000000 / faces) * faces;
  const buf = new Uint32Array(1);
  // A broken or hostile injected random source must not hang the UI forever.
  for (let attempt = 0; attempt < 128; attempt++) {
    source(buf);
    const v = buf[0];
    if (v !== undefined && v < limit) return (v % faces) + 1;
  }
  throw new Error("Não foi possível obter um número aleatório válido.");
}

export function rollExpression(input: string, modifier = 0, label?: string): DiceRoll {
  if (!Number.isSafeInteger(modifier) || Math.abs(modifier) > DICE_LIMITS.maxModifier)
    throw new Error("Modificador inválido.");
  const terms = parseDice(input);
  const out: DiceRoll["terms"] = [];
  let total = 0;
  for (const term of terms) {
    if ("constant" in term) {
      out.push({
        label: `${term.sign < 0 ? "-" : "+"}${term.constant}`,
        rolls: [],
        subtotal: term.sign * term.constant,
      });
      total += term.sign * term.constant;
    } else {
      const rolls = Array.from({ length: term.count }, () => randomInt(term.faces));
      const subtotal = term.sign * rolls.reduce((a, b) => a + b, 0);
      out.push({
        label: `${term.sign < 0 ? "-" : ""}${term.count}d${term.faces}`,
        rolls,
        subtotal,
      });
      total += subtotal;
    }
  }
  if (modifier) {
    out.push({
      label: `modificador ${modifier > 0 ? "+" : ""}${modifier}`,
      rolls: [],
      subtotal: modifier,
    });
    total += modifier;
  }
  return {
    id: crypto.randomUUID(),
    expression: input.trim(),
    terms: out,
    total,
    createdAt: Date.now(),
    ...(label ? { label } : {}),
  };
}

/** Registro de uma ação de MÖRK BORG já resolvida: um termo por dado, na ordem rolada. */
export function morkBorgRoll(
  title: string,
  message: string,
  log: readonly DieRoll[],
  check?: CheckResult,
): DiceRoll {
  return {
    id: crypto.randomUUID(),
    expression: log.map((die) => `${die.label} d${die.sides}`).join(", "),
    terms: log.map((die) => ({ label: `1d${die.sides}`, rolls: [die.value], subtotal: die.value })),
    total: check ? check.total : log.reduce((sum, die) => sum + die.value, 0),
    createdAt: Date.now(),
    label: title,
    morkBorg: { message, ...(check ? { check } : {}) },
  };
}

/**
 * Shadow of the Demon Lord: d20 + (attribute - 10) against `target`. Boons and banes cancel
 * one for one; the rest roll d6 and only the highest counts. Mirrors backend roll_sotdl.
 */
export function rollSotdl(attribute: number, boons = 0, banes = 0, target = 10, label?: string): DiceRoll {
  if (!Number.isInteger(attribute) || attribute < 1 || attribute > 20) throw new Error("O atributo deve ficar entre 1 e 20.");
  if ([boons, banes].some((count) => !Number.isInteger(count) || count < 0 || count > 10)) throw new Error("Dádivas e perdições vão de 0 a 10.");
  if (!Number.isInteger(target) || target < 1 || target > 40) throw new Error("O alvo deve ficar entre 1 e 40.");
  const modifier = attribute - 10;
  const net = boons - banes;
  const d20 = randomInt(20);
  const boonDice = Array.from({ length: Math.abs(net) }, () => randomInt(6));
  const boonValue = (boonDice.length ? Math.max(...boonDice) : 0) * (net >= 0 ? 1 : -1);
  const total = d20 + modifier + boonValue;
  const success = total >= target;
  const terms: DiceRoll["terms"] = [{ label: "1d20", rolls: [d20], subtotal: d20 }, { label: `atributo ${modifier >= 0 ? "+" : ""}${modifier}`, rolls: [], subtotal: modifier }];
  if (net) terms.push({ label: `${Math.abs(net)} ${net > 0 ? "dádiva(s)" : "perdição(ões)"}`, rolls: boonDice, subtotal: boonValue });
  return {
    id: crypto.randomUUID(),
    expression: `d20 contra ${target}`,
    terms,
    total,
    createdAt: Date.now(),
    sotdl: { target, success, critical: success && total >= 20 && total - target >= 5 },
    ...(label ? { label } : {}),
  };
}

export type MmRollInput =
  | { kind: "check"; request: MmCheckRequest }
  | { kind: "attack"; request: MmAttackRequest }
  | { kind: "resistance"; request: MmResistanceRequest };

/** Mutantes & Malfeitores sem internet: sorteia o d20 e aplica as mesmas regras do servidor. */
export function rollMm(input: MmRollInput, label?: string): DiceRoll {
  // Na rotina o d20 sorteado é ignorado pela regra.
  const d20 = randomInt(20);
  const result = input.kind === "check" ? resolveCheck(input.request, d20)
    : input.kind === "attack" ? resolveAttack(input.request, d20)
    : resolveResistance(input.request, d20);
  const routine = result.kind !== "resistance" && result.routine;
  const terms: DiceRoll["terms"] = [routine ? { label: "rotina", rolls: [], subtotal: 10 } : { label: "1d20", rolls: [d20], subtotal: d20 }];
  const add = (name: string, value: number) => { if (value) terms.push({ label: `${name} ${value > 0 ? "+" : ""}${value}`, rolls: [], subtotal: value }); };
  if (result.kind !== "attack" && result.hero_point && d20 <= 10) add("ponto heroico", 10);
  add("bônus", result.bonus);
  if (result.kind === "resistance") add("penalidade", -result.penalty);
  else add("circunstância", result.circumstance);
  const against = result.kind === "attack" ? `defesa ${result.defense}` : `CD ${result.dc}`;
  return {
    id: crypto.randomUUID(),
    expression: `${routine ? "rotina" : "d20"} contra ${against}`,
    terms,
    total: result.total,
    createdAt: Date.now(),
    mm: result,
    ...(label ? { label } : {}),
  };
}

/** Local d10 pool: counts faces >= 6 as successes and each pair of 10s as two extra. */
export function rollPool(size: number, hunger = 0, label?: string): DiceRoll {
  if (!Number.isInteger(size) || size < 1 || size > 30)
    throw new Error("A parada deve ter de 1 a 30 dados.");
  if (!Number.isInteger(hunger) || hunger < 0 || hunger > Math.min(size, 5))
    throw new Error("Dados de fome inválidos.");
  const h = hunger;
  const rolls = Array.from({ length: size }, () => randomInt(10));
  const base = rolls.filter((r) => r >= 6).length;
  const tens = rolls.filter((r) => r === 10).length;
  const successes = base + Math.floor(tens / 2) * 2;
  return {
    id: crypto.randomUUID(),
    expression: `parada ${size}d10${h ? `, ${h} de fome` : ""}`,
    terms: [{ label: `${size}d10`, rolls, subtotal: successes }],
    total: successes,
    createdAt: Date.now(),
    pool: { successes, tens, hungerDice: rolls.slice(0, h) },
    ...(label ? { label } : {}),
  };
}

/** Local Hunter roll; the presentation receives these resolved faces. */
export function rollHunter(basePool: number, desperation: number, useDesperation: boolean, difficulty: number, label?: string): DiceRoll {
  if (!Number.isSafeInteger(basePool) || basePool < 1 || basePool > 30) throw new Error("A parada deve ter de 1 a 30 dados.");
  if (!Number.isSafeInteger(desperation) || desperation < 0 || desperation > 5) throw new Error("Desespero deve ficar entre 0 e 5.");
  if (!Number.isSafeInteger(difficulty) || difficulty < 1 || difficulty > 69) throw new Error("Dificuldade deve ficar entre 1 e 69.");
  const normal = Array.from({ length: basePool }, () => randomInt(10));
  const desperate = Array.from({ length: useDesperation ? desperation : 0 }, () => randomInt(10));
  const all = [...normal, ...desperate];
  const criticalPairs = Math.floor(all.filter((value) => value === 10).length / 2);
  const successes = all.filter((value) => value >= 6).length + criticalPairs * 2;
  const success = successes >= difficulty;
  const desperationOnes = desperate.filter((value) => value === 1).length;
  return {
    id: crypto.randomUUID(), expression: `Caçador ${basePool}d10${desperate.length ? ` + ${desperate.length} Desespero` : ""}`,
    terms: [
      { label: "Dados comuns", rolls: normal, subtotal: normal.filter((value) => value >= 6).length },
      { label: "Dados de Desespero", rolls: desperate, subtotal: desperate.filter((value) => value >= 6).length },
    ],
    total: successes, createdAt: Date.now(),
    hunter: { difficulty, success, critical: success && criticalPairs > 0, criticalPairs, desperationOnes,
      desperationConsequence: desperationOnes ? (success ? "table_choice" : "despair") : null },
    ...(label ? { label } : {}),
  };
}

export type ShadowlordsInput = {
  modifier?: number;
  skilled?: boolean;
  boons?: number;
  banes?: number;
  target?: number;
  damageDice?: number;
  damageModifier?: number;
  spell?: boolean;
  label?: string;
};

function between(value: number, min: number, max: number, message: string) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(message);
}

const signedText = (value: number) => `${value >= 0 ? "+" : ""}${value}`;

/**
 * Shadowlords: 3d6 + modifier (+1 with a fitting skill, +1 per boon, -1 per bane) against 13 to 18
 * or the foe's Defense. Damage is rolled together, so it is ready if the player pays PV to pass.
 * A failed spell draws a d66 Curse.
 */
export function rollShadowlords({
  modifier = 0,
  skilled = false,
  boons = 0,
  banes = 0,
  target = 13,
  damageDice = 0,
  damageModifier = 0,
  spell = false,
  label,
}: ShadowlordsInput = {}): DiceRoll {
  between(modifier, -6, 10, "O modificador deve ficar entre -6 e 10.");
  between(boons, 0, 3, "Dádivas e perdições vão de 0 a 3.");
  between(banes, 0, 3, "Dádivas e perdições vão de 0 a 3.");
  between(target, 1, 40, "O alvo deve ficar entre 1 e 40.");
  between(damageDice, 0, 6, "O dano usa de 0 a 6 dados.");
  between(damageModifier, -6, 10, "O modificador de dano deve ficar entre -6 e 10.");
  if (spell) damageDice = 0;
  const dice = Array.from({ length: 3 }, () => randomInt(6));
  const sum = dice.reduce((a, b) => a + b, 0);
  const skillBonus = skilled ? 1 : 0;
  const situational = boons - banes;
  const total = sum + modifier + skillBonus + situational;
  const success = total >= target;
  const terms: DiceRoll["terms"] = [{ label: "3d6", rolls: dice, subtotal: sum }];
  if (modifier)
    terms.push({ label: `modificador ${signedText(modifier)}`, rolls: [], subtotal: modifier });
  if (skillBonus) terms.push({ label: "habilidade +1", rolls: [], subtotal: 1 });
  if (situational)
    terms.push({
      label: `${situational > 0 ? "dádivas" : "perdições"} ${signedText(situational)}`,
      rolls: [],
      subtotal: situational,
    });
  const damage = Array.from({ length: damageDice }, () => randomInt(6));
  const damageTotal = damage.length
    ? Math.max(
        1,
        damage.reduce((a, b) => a + b, damageModifier),
      )
    : null;
  // Outside `total`: the damage term only shows the faces.
  // The damage is already there when a failed test is turned with PV.
  if (damageTotal !== null)
    terms.push({
      label: `dano ${damage.length}d6${damageModifier ? signedText(damageModifier) : ""}`,
      rolls: damage,
      subtotal: damageTotal,
    });
  return {
    id: crypto.randomUUID(),
    expression: `${spell ? "feitiço" : "3d6"} contra ${target}`,
    terms,
    total,
    createdAt: Date.now(),
    shadowlords: {
      kind: spell ? "spell" : "test",
      modifier,
      skill_bonus: skillBonus,
      situational,
      target,
      success,
      missing: success ? 0 : target - total,
      damage_dice: damage,
      damage_total: success ? damageTotal : null,
      potential_damage: damageTotal,
      curse: spell && !success ? rollCurse() : null,
    },
    ...(label ? { label } : {}),
  };
}

function rollCurse() {
  const roll = randomInt(6) * 10 + randomInt(6);
  const curse = SHADOWLORDS_CURSES.find((item) => roll >= item.min && roll <= item.max);
  if (!curse) throw new Error("Tabela de Maldições incompleta.");
  return { roll, min: curse.min, max: curse.max, effect: curse.effect };
}

/** Solo oracle (p. 30: 1 to 3 is yes) and the Golden Rule (p. 43: estimate, then read one d6). */
export function rollShadowlordsOracle(kind: "yes_no" | "golden", label?: string): DiceRoll {
  const die = randomInt(6);
  const outcome = kind === "golden" ? "face" : die <= 3 ? "yes" : "no";
  const verdict = outcome === "face" ? `Saiu ${die}` : outcome === "yes" ? "Sim" : "Não";
  return {
    id: crypto.randomUUID(),
    expression: kind === "yes_no" ? "Oráculo Sim ou Não" : "Regra de Ouro",
    terms: [{ label: "1d6", rolls: [die], subtotal: die }],
    total: die,
    createdAt: Date.now(),
    shadowlords: { kind, die, verdict, outcome },
    ...(label ? { label } : {}),
  };
}
