/** Habilidades: rolagem e conversão (p. 26; desenho, seção 4). */
import type { Abilities, AbilityId, ClassId, Dice } from "./contracts.ts";
import { classById } from "./classes.ts";

export const ABILITY_IDS: readonly AbilityId[] = ["agilidade", "presenca", "forca", "resistencia"];

export const ABILITY_LABELS: Record<AbilityId, string> = {
  agilidade: "Agilidade",
  presenca: "Presença",
  forca: "Força",
  resistencia: "Resistência",
};

/** Maior total de cada faixa e o modificador correspondente. */
const BANDS: readonly (readonly [number, number])[] = [[4, -3], [6, -2], [8, -1], [12, 0], [14, 1], [16, 2], [20, 3]];

export function abilityFromTotal(total: number): number {
  if (!Number.isInteger(total) || total < 1 || total > 20) throw new Error(`total de habilidade fora de 1 a 20: ${total}`);
  return BANDS.find(([max]) => total <= max)![1];
}

/**
 * Ordem dos dados: ABILITY_IDS, todos os d6 de uma habilidade antes da próxima
 * (3, ou 4 nas habilidades de `bestOfFour`). Só personagem sem classe usa `bestOfFour`.
 */
export function rollAbilities(dice: Dice, classId: ClassId | null, bestOfFour?: readonly [AbilityId, AbilityId]): Abilities {
  if (bestOfFour) {
    if (classId !== null) throw new Error("4d6 sem o menor vale só para personagem sem classe");
    if (bestOfFour[0] === bestOfFour[1]) throw new Error("escolha duas habilidades diferentes para rolar 4d6");
  }
  const adjust = classById(classId)?.abilityRoll ?? {};
  const abilities: Abilities = { agilidade: 0, presenca: 0, forca: 0, resistencia: 0 };
  for (const id of ABILITY_IDS) {
    const count = bestOfFour?.includes(id) ? 4 : 3;
    const rolls = Array.from({ length: count }, () => dice.roll(6, ABILITY_LABELS[id]));
    let total = rolls.reduce((sum, value) => sum + value, 0);
    if (count === 4) total -= Math.min(...rolls);
    abilities[id] = abilityFromTotal(total + (adjust[id] ?? 0));
  }
  return abilities;
}
