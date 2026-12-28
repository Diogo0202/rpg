import type { DieRoll } from "../rules/mork-borg/contracts.ts";
import { MAX_TRAY_DICE } from "./simulate.ts";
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
