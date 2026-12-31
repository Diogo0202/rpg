import type { CheckResult, DieRoll } from "../rules/mork-borg/contracts.ts";
import { MAX_TRAY_DICE } from "./simulate.ts";
import type { TrayResult } from "./result.ts";
import type { DieKind, DieRequest } from "./types.ts";

const KINDS: Partial<Record<number, DieKind>> = { 4: "d4", 6: "d6", 8: "d8", 10: "d10", 12: "d12", 20: "d20" };

export type MorkBorgTray = {
  requests: DieRequest[];
  /** Rolls the tray does not show: no solid (d2, for one) or beyond the tray limit. */
  textOnly: DieRoll[];
};

/**
 * Maps the log of an already resolved MÖRK BORG roll (`Dice.log`) to the 3D tray, in the order
 * rolled. Never rerolls a result.
 */
export function morkBorgDice(rolls: readonly DieRoll[]): MorkBorgTray {
  const requests: DieRequest[] = [];
  const textOnly: DieRoll[] = [];
  for (const roll of rolls) {
    const { sides, value, label } = roll;
    if (!Number.isInteger(value) || value < 1 || value > sides) throw new Error(`${value} não é face de d${sides} (${label})`);
    const kind = KINDS[sides];
    if (kind && requests.length < MAX_TRAY_DICE) requests.push({ kind, value, role: "main" });
    else textOnly.push({ ...roll });
  }
  return { requests, textOnly };
}

/** Conta e veredito da bandeja. Sem teste de CD, a soma dos dados não diz nada: devolve `undefined`. */
export function morkBorgResult(check: CheckResult | undefined, rolls: readonly DieRoll[]): TrayResult | undefined {
  // Presságio que só muda o dano não rola d20: a conta antiga não vai para a mesa.
  if (!check || !rolls.some((roll) => roll.sides === 20 && roll.value === check.natural)) return undefined;
  return {
    parts: [{ label: "d20", value: check.natural }, ...(check.modifier ? [{ label: "Habilidade", value: check.modifier }] : [])],
    total: check.total,
    against: { label: "CD", value: check.dc.total },
    verdict: check.crit ? "Crítico" : check.fumble ? "Vexame" : check.success ? "Sucesso" : "Falha",
    tone: check.crit ? "critical" : check.fumble ? "warning" : check.success ? "success" : "failure",
  };
}
