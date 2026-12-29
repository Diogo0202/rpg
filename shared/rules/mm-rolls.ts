/**
 * Rolagens de Mutantes & Malfeitores 3e com o d20 já sorteado. Espelham o servidor; o celular
 * usa as mesmas funções sem internet.
 */
import type { MmAttackResult, MmCheckResult, MmDegree, MmResistanceResult } from "./mm-types.ts";

export type MmEffectKind = "damage" | "affliction" | "other";
export type MmCheckRequest = { bonus: number; dc: number; circumstance?: number; routine?: boolean; hero_point?: boolean };
export type MmAttackRequest = {
  bonus: number; defense: number; rank: number; circumstance?: number; routine?: boolean; critical_threat?: number; effect: MmEffectKind;
};
export type MmResistanceRequest = {
  bonus: number; rank: number; effect: MmEffectKind; penalty?: number; minion?: boolean; staggered?: boolean; hero_point?: boolean; critical?: boolean;
};

function int(value: number, min: number, max: number, name: string): number {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} deve ficar entre ${min} e ${max}.`);
  return value;
}

/** Cada 5 pontos de margem valem mais um grau; o 20 natural sobe um grau, e a primeira falha vira o primeiro sucesso. */
function degreeOf(total: number, dc: number, natural20: boolean): MmDegree {
  let success = total >= dc;
  let degrees = success ? Math.floor((total - dc) / 5) + 1 : Math.ceil((dc - total) / 5);
  if (natural20) {
    if (success) degrees += 1;
    else if (degrees === 1) success = true;
    else degrees -= 1;
  }
  return { success, degrees };
}

function degreeText({ success, degrees }: MmDegree): string {
  return `${success ? "Sucesso" : "Falha"}, ${degrees} ${degrees === 1 ? "grau" : "graus"}`;
}

/** Rotina vale 10 sem rolar. Na rerrolagem heroica, de 1 a 10 ganha 10. */
function die(d20: number, routine: boolean, heroPoint: boolean): { used: number; face: number; natural20: boolean } {
  if (routine) return { used: 10, face: 10, natural20: false };
  int(d20, 1, 20, "O d20");
  return { used: heroPoint && d20 <= 10 ? d20 + 10 : d20, face: d20, natural20: d20 === 20 };
}

export function resolveCheck(request: MmCheckRequest, d20: number): MmCheckResult {
  const routine = request.routine ?? false;
  const heroPoint = !routine && (request.hero_point ?? false);
  const bonus = int(request.bonus, -20, 60, "O bônus");
  const dc = int(request.dc, 0, 60, "A CD");
  const circumstance = int(request.circumstance ?? 0, -10, 10, "A circunstância");
  const { used, face, natural20 } = die(d20, routine, heroPoint);
  const total = used + bonus + circumstance;
  const degree = degreeOf(total, dc, natural20);
  return {
    kind: "check", d20: face, routine, hero_point: heroPoint, bonus, circumstance, total, dc, natural_20: natural20,
    ...degree, verdict: degreeText(degree),
  };
}

export function resolveAttack(request: MmAttackRequest, d20: number): MmAttackResult {
  const routine = request.routine ?? false;
  const bonus = int(request.bonus, -20, 60, "O bônus");
  const defense = int(request.defense, 0, 60, "A defesa");
  const rank = int(request.rank, 0, 40, "A graduação");
  const circumstance = int(request.circumstance ?? 0, -10, 10, "A circunstância");
  const threat = int(request.critical_threat ?? 20, 16, 20, "A margem de ameaça");
  const { face } = die(d20, routine, false);
  const total = face + bonus + circumstance;
  const beats = total >= defense;
  // Na rotina não há dado: nem acerto ou erro automático, nem ameaça.
  const hit = routine ? beats : face === 20 || (face !== 1 && beats);
  const critical = !routine && hit && beats && face >= threat;
  return {
    kind: "attack", d20: face, routine, bonus, circumstance, total, defense, hit, critical, rank,
    // O crítico entra como efeito aumentado (p. 183), para qualquer efeito.
    resistance_dc: hit ? rank + (request.effect === "damage" ? 15 : 10) + (critical ? 5 : 0) : null,
    verdict: critical ? "Acerto crítico" : hit ? "Acerto" : "Erro",
  };
}

/** Condição de cada grau de falha contra Dano; o primeiro grau só soma a penalidade. */
const DAMAGE_CONDITIONS = [[], ["tonto"], ["abatido"], ["incapacitado"]];

export function resolveResistance(request: MmResistanceRequest, d20: number): MmResistanceResult {
  const { effect } = request;
  const damage = effect === "damage";
  const heroPoint = request.hero_point ?? false;
  const minion = request.minion ?? false;
  const bonus = int(request.bonus, -20, 60, "O bônus");
  const rank = int(request.rank, 0, 40, "A graduação");
  const penalty = damage ? int(request.penalty ?? 0, 0, 50, "A penalidade") : 0;
  const { used, face, natural20 } = die(d20, false, heroPoint);
  const total = used + bonus - penalty;
  const dc = rank + (damage ? 15 : 10) + (request.critical ? 5 : 0);
  const degree = degreeOf(total, dc, natural20);
  // Capanga que falha sofre o pior grau (4 no Dano, 3 na Aflição) e não tem salvamento contra crítico (p. 183).
  if (minion && effect !== "other" && (request.critical || !degree.success)) {
    degree.success = false;
    degree.degrees = damage ? 4 : 3;
  }
  // Abatido de novo vale o quarto grau (p. 105).
  if (damage && request.staggered && !degree.success && degree.degrees === 3) degree.degrees = 4;
  const step = Math.min(degree.degrees, 4);
  const conditions = damage && !degree.success ? [...DAMAGE_CONDITIONS[step - 1]!] : [];
  const added = damage && !degree.success && step < 4 ? 1 : 0;
  const verdict = degree.success
    ? damage ? "Sem efeito" : degreeText(degree)
    : [degreeText(degree), ...conditions, ...(added ? ["−1 em Resistência"] : [])].join(" · ");
  return {
    kind: "resistance", effect, d20: face, hero_point: heroPoint, bonus, penalty, total, dc, natural_20: natural20, minion,
    ...degree, toughness_penalty_added: added, conditions, verdict,
  };
}
