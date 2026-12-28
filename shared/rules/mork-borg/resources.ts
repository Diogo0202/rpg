import type { Character, CheckOptions, Dice, PowerOutcome, RestKind, RestOutcome, WeaponData } from "./contracts.ts";
import { rollCheck } from "./checks.ts";
import { CLASSLESS, classById } from "./classes.ts";

/** Amanhecer (p. 34). Dado: d4. [nossa] Usos nunca abaixo de 0. */
export function startDay(dice: Dice, character: Character): Character {
  const powersLeft = Math.max(0, character.abilities.presenca + dice.roll(4, "poderes do dia"));
  return { ...character, powersLeft, dazed: false };
}

/** Primeiro impedimento para ler um pergaminho, ou null (p. 24, 47 e 55). */
export function canUsePower(character: Character, wielded: WeaponData | null): PowerOutcome["blocked"] {
  const data = classById(character.classId);
  if (data?.illiterate) return "analfabeto";
  if (character.scrolls.length === 0) return "sem-pergaminho";
  if (wielded?.hands === 2) return "arma-de-duas-maos";
  const armor = character.armorOriginal;
  if (armor === 3 || (armor === 2 && !data?.powersInMediumArmor)) return "armadura";
  return character.powersLeft > 0 ? null : "sem-usos";
}

/** Poder (p. 34). Dados: d20 (teste), d2 (só na falha). Zonzo: falha sem d20, rola só o d2. */
export function usePower(
  dice: Dice,
  character: Character,
  scrollId: string,
  wielded: WeaponData | null,
  options?: CheckOptions,
): PowerOutcome {
  const blocked = canUsePower(character, wielded) ?? (character.scrolls.includes(scrollId) ? null : "sem-pergaminho");
  if (blocked) return { check: null, blocked, success: false, hpLost: 0, character: { ...character } };

  // [nossa] Zonzo ainda paga o d2 de PV.
  const check = character.dazed ? null : rollCheck(dice, character, "poder", options);
  if (check?.success) {
    return { check, blocked: null, success: true, hpLost: 0, character: { ...character, powersLeft: character.powersLeft - 1 } };
  }
  const hpLost = dice.roll(2, "dano do poder");
  return { check, blocked: null, success: false, hpLost, character: { ...character, hp: character.hp - hpLost, dazed: true } };
}

/** Gasta um presságio (p. 38); null se não há. */
export function spendOmen(character: Character): Character | null {
  return character.omens > 0 ? { ...character, omens: character.omens - 1 } : null;
}

/**
 * Descanso (p. 31 e 38). Dados: cura (d4 fôlego, d6 noite), depois o dado de presságios.
 * `hours` só vale para a noite (padrão 8).
 */
export function rest(dice: Dice, character: Character, kind: RestKind, options?: { hours?: number }): RestOutcome {
  if (character.hp < 0) throw new Error("personagem morto não descansa");

  // [nossa] Caído (0 PV) não recupera por descanso: tem regra própria.
  let healed = 0;
  if (character.hp > 0 && !character.infected && character.hungryDays === 0) {
    const roll = dice.roll(kind === "folego" ? 4 : 6, "cura");
    healed = Math.max(0, Math.min(roll, character.hpMax - character.hp));
  }

  let omensRestored = 0;
  if (kind === "noite" && (options?.hours ?? 8) >= 6 && character.omens === 0) {
    omensRestored = dice.roll(classById(character.classId)?.omenDie ?? CLASSLESS.omenDie, "presságios");
  }

  return {
    healed,
    lost: 0,
    omensRestored,
    character: { ...character, hp: character.hp + healed, omens: character.omens + omensRestored },
  };
}

/** Fim de um dia (p. 31). Dados: d4 (fome, do terceiro dia em diante), depois d6 (infecção). */
export function passDay(dice: Dice, character: Character, fed: boolean): { lost: number; character: Character } {
  const hungryDays = fed ? 0 : character.hungryDays + 1;
  // Comeu sem ter comida na ficha: veio de fora.
  const foodDays = fed && character.foodDays > 0 ? character.foodDays - 1 : character.foodDays;
  let lost = hungryDays >= 3 ? dice.roll(4, "fome") : 0;
  if (character.infected) lost += dice.roll(6, "infecção");
  return { lost, character: { ...character, hungryDays, foodDays, hp: character.hp - lost } };
}

/** Passou a hora de zonzo (p. 34). */
export function clearDaze(character: Character): Character {
  return { ...character, dazed: false };
}

/** Decocções do dia (p. 56). Dados: d8, d8, d4 (doses no total). [nossa] Podem sair duas iguais. */
export function brewDecoctions(dice: Dice): { numbers: [number, number]; doses: number } {
  return { numbers: [dice.roll(8, "decocção"), dice.roll(8, "decocção")], doses: dice.roll(4, "doses") };
}
