// Reação e moral (p. 31).
import type { Dice } from "./contracts.ts";

export type ReactionKind = "matar" | "irritado" | "indiferente" | "quase-amigavel" | "prestativo";

/** Dados: d6, d6. */
export function rollReaction(dice: Dice): { total: number; kind: ReactionKind } {
  const total = dice.roll(6, "reação") + dice.roll(6, "reação");
  const kind = total <= 3 ? "matar" : total <= 6 ? "irritado" : total <= 8 ? "indiferente" : total <= 10 ? "quase-amigavel" : "prestativo";
  return { total, kind };
}

/** Dados: d6, d6; se o total passar da moral, mais um d6 (1 a 3 foge, 4 a 6 se rende). */
export function rollMorale(dice: Dice, morale: number): { total: number; broken: boolean; outcome: "foge" | "rende" | null } {
  if (!Number.isInteger(morale) || morale < 2 || morale > 12) throw new Error(`moral deve ser um inteiro de 2 a 12: ${morale}`);
  const total = dice.roll(6, "moral") + dice.roll(6, "moral");
  const broken = total > morale;
  return { total, broken, outcome: broken ? (dice.roll(6, "debandada") <= 3 ? "foge" : "rende") : null };
}
