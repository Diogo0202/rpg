/**
 * Local dice roller. Resolves NdM terms and integer modifiers with
 * crypto.getRandomValues (rejection sampling). No eval/Function.
 */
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
  hunter?: { difficulty: number; success: boolean; critical: boolean; criticalPairs: number; desperationOnes: number; desperationConsequence: "despair" | "table_choice" | null };
  /** Cyberpunk RED: terms[0] is the d10, terms[1] the extra d10 of a critical or fumble when there is one. */
  cpr?: { dv: number | null; success: boolean | null; critical: boolean; fumble: boolean; base: number; modifier: number; verdict: string;
    deathSave?: { body: number; penalty: number } };
};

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

function cprBounded(value: number, min: number, max: number, message: string) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(message);
}

/**
 * Cyberpunk RED: 1d10 + STAT + perícia + modificador. Um 10 rola mais 1d10 e soma; um 1 rola mais
 * 1d10 e subtrai. Sucesso quando o total supera a DV (conferir no livro). Mirrors backend roll_cyberpunk_red.
 */
export function rollCyberpunkRed(stat: number, skill = 0, modifier = 0, dv: number | null = null, label?: string): DiceRoll {
  cprBounded(stat, 0, 10, "O atributo deve ficar entre 0 e 10.");
  cprBounded(skill, 0, 10, "A perícia deve ficar entre 0 e 10.");
  cprBounded(modifier, -10, 10, "O modificador vai de -10 a +10.");
  if (dv !== null) cprBounded(dv, 0, 40, "A DV deve ficar entre 0 e 40.");
  const d10 = randomInt(10);
  const critical = d10 === 10;
  const fumble = d10 === 1;
  const terms: DiceRoll["terms"] = [{ label: "1d10", rolls: [d10], subtotal: d10 }];
  let total = d10;
  if (critical || fumble) {
    const extra = randomInt(10);
    const value = fumble ? -extra : extra;
    // NdM labels keep the 2D stage able to draw the extra d10.
    terms.push({ label: fumble ? "-1d10" : "1d10", rolls: [extra], subtotal: value });
    total += value;
  }
  terms.push({ label: `STAT + perícia +${stat + skill}`, rolls: [], subtotal: stat + skill });
  if (modifier) terms.push({ label: `modificador ${modifier > 0 ? "+" : ""}${modifier}`, rolls: [], subtotal: modifier });
  total += stat + skill + modifier;
  const success = dv === null ? null : total > dv;
  const verdict = success === null
    ? (critical ? "Crítico" : fumble ? "Falha crítica" : "Rolado")
    : success ? (critical ? "Sucesso crítico" : "Sucesso") : fumble ? "Falha crítica" : "Falha";
  return {
    id: crypto.randomUUID(),
    expression: dv === null ? "d10 livre" : `d10 contra DV ${dv}`,
    terms, total, createdAt: Date.now(),
    cpr: { dv, success, critical, fumble, base: stat + skill, modifier, verdict },
    ...(label ? { label } : {}),
  };
}

export type CprAppliedEffect = { label: string; delta: number };

/**
 * Efeitos ativos da ficha (implantes e condições) cujas tags batem com o STAT, a perícia ou outras tags
 * da rolagem, como no painel web. Entradas malformadas são ignoradas.
 */
export function cprSheetEffects(effects: unknown, tags: string[]): CprAppliedEffect[] {
  if (!Array.isArray(effects)) return [];
  const wanted = new Set(tags.filter(Boolean));
  const out: CprAppliedEffect[] = [];
  for (const raw of effects) {
    if (!raw || typeof raw !== "object") continue;
    const effect = raw as Record<string, unknown>;
    const applies = Array.isArray(effect.applies_to_tags) ? effect.applies_to_tags.filter((tag): tag is string => typeof tag === "string") : [];
    const exempt = Array.isArray(effect.exempt_tags) ? effect.exempt_tags.filter((tag): tag is string => typeof tag === "string") : [];
    if (effect.enabled !== true || effect.remaining_scenes === 0 || !Number.isSafeInteger(effect.delta)) continue;
    if (!applies.some((tag) => wanted.has(tag)) || exempt.some((tag) => wanted.has(tag))) continue;
    out.push({ label: typeof effect.label === "string" ? effect.label : "Efeito", delta: effect.delta as number });
  }
  return out;
}

/** COR para o salvamento: COR total com implantes quando a ficha tem, limitado a 14. */
export function cprSheetBody(values: Record<string, unknown>): number | null {
  const whole = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) ? value : null;
  const body = whole(values.cor_total) ?? (whole(values.cor) === null ? null : whole(values.cor)! + (whole(values.cor_implantes) ?? 0));
  return body === null || body < 0 ? null : Math.min(body, 14);
}

/** Salvamento contra a morte: 1d10 + penalidade abaixo de COR passa (conferir no livro). Mirrors roll_cpr_death_save. */
export function rollCprDeathSave(body: number, penalty = 0, label?: string): DiceRoll {
  // COR com implantes chega a 14 (Linear Frame), como no backend.
  cprBounded(body, 0, 14, "COR deve ficar entre 0 e 14.");
  cprBounded(penalty, 0, 10, "A penalidade vai de 0 a 10.");
  const die = randomInt(10);
  const total = die + penalty;
  const success = die !== 10 && total < body;
  const terms: DiceRoll["terms"] = [{ label: "1d10", rolls: [die], subtotal: die }];
  if (penalty) terms.push({ label: `penalidade +${penalty}`, rolls: [], subtotal: penalty });
  return {
    id: crypto.randomUUID(),
    expression: `salvamento contra a morte (COR ${body})`,
    terms, total, createdAt: Date.now(),
    cpr: { dv: null, success, critical: false, fumble: false, base: 0, modifier: penalty, verdict: success ? "Sobrevive" : "Morre",
      deathSave: { body, penalty } },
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
