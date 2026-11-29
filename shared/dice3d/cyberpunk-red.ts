import type { DieRequest } from "./types.ts";
import type { TrayPart, TrayResult } from "./result.ts";

/**
 * Numbers from a Cyberpunk RED check, whether from the API or the local mobile roller.
 * A natural 10 rolls one more d10 and adds it; a natural 1 rolls one more and subtracts it
 * (livro básico v1.2x, conferir no livro).
 */
export type CprDiceInput = { d10: number; extraDie: number | null; fumble: boolean };

/** The main d10 plus the extra d10 of a critical (boon rim) or a fumble (bane rim). */
export function cprDice({ d10, extraDie, fumble }: CprDiceInput): DieRequest[] {
  const dice: DieRequest[] = [{ kind: "d10", value: d10, role: "main" }];
  if (extraDie !== null) dice.push({ kind: "d10", value: extraDie, role: fumble ? "bane" : "boon" });
  return dice;
}

export function cprDeathSaveDice(die: number): DieRequest[] {
  return [{ kind: "d10", value: die, role: "fate" }];
}

export type CprResultInput = CprDiceInput & {
  critical: boolean;
  /** STAT + perícia. */
  base: number;
  modifier: number;
  total: number;
  dv: number | null;
  success: boolean | null;
  verdict?: string;
};

/** d10 ± extra d10 + STAT + perícia + modificador, against the DV when there is one. */
export function cprResult(input: CprResultInput): TrayResult {
  const parts: TrayPart[] = [{ label: "d10", value: input.d10 }];
  if (input.extraDie !== null) parts.push({ label: input.fumble ? "Falha crítica" : "Crítico", value: input.fumble ? -input.extraDie : input.extraDie });
  if (input.base) parts.push({ label: "STAT + perícia", value: input.base });
  if (input.modifier) parts.push({ label: "Modificador", value: input.modifier });
  const sum = parts.reduce((value, part) => value + part.value, 0);
  const verdict = input.verdict ?? (input.success === null
    ? (input.critical ? "Crítico" : input.fumble ? "Falha crítica" : undefined)
    : input.success ? (input.critical ? "Sucesso crítico" : "Sucesso") : input.fumble ? "Falha crítica" : "Falha");
  const tone = input.critical && input.success !== false ? "critical" as const
    : input.success === false || input.fumble ? "failure" as const
    : input.success ? "success" as const : undefined;
  const result: TrayResult = { parts: sum === input.total ? parts : [], total: input.total };
  if (input.dv !== null) result.against = { label: "DV", value: input.dv };
  if (verdict) result.verdict = verdict;
  if (tone) result.tone = tone;
  return result;
}

/** Death save: the d10 plus the accumulated penalty must stay under BODY (conferir no livro). */
export function cprDeathSaveResult(die: number, penalty: number, body: number, success: boolean): TrayResult {
  const parts: TrayPart[] = [{ label: "d10", value: die }];
  if (penalty) parts.push({ label: "Penalidade", value: penalty });
  return {
    parts, total: die + penalty, against: { label: "COR", value: body },
    verdict: success ? "Sobrevive" : "Morre", tone: success ? "success" : "failure",
  };
}
