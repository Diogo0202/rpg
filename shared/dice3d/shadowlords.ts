import type { DieRequest } from "./types.ts";

/** The test d6 (3d6, or the single die of the oracle), with the faces the server decided. */
export function shadowlordsDice(dice: number[]): DieRequest[] {
  return dice.map((value): DieRequest => ({ kind: "d6", value, role: "main" }));
}

/** Damage d6, thrown with the test or alone; the "fate" role gives them another rim. */
export function shadowlordsDamageDice(dice: number[]): DieRequest[] {
  return dice.map((value): DieRequest => ({ kind: "d6", value, role: "fate" }));
}
