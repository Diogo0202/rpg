import type { MmRollResult } from "../rules/mm-types.ts";
import type { DieRequest } from "./types.ts";

/** O d20 sorteado, antes do +10 heroico. Na rotina não há dado, e a bandeja não abre. */
export function mmDice(result: MmRollResult): DieRequest[] {
  if (result.kind !== "resistance" && result.routine) return [];
  return [{ kind: "d20", value: result.d20, role: "main" }];
}
