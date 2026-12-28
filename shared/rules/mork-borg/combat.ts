/** Combate (p. 24, 25, 28 e 29). Ordem dos dados em cada função. */
import type { AttackOutcome, BrokenResult, Character, CheckOptions, DefenseOutcome, Dice, DiceSpec, HealthState, ArmorTier, WeaponData } from "./contracts.ts";
import { rollCheck } from "./checks.ts";
import { rollSpec } from "./dice.ts";
import { ARMORS, REPAIR_COST, SHIELD } from "./equipment.ts";

export function healthState(hp: number): HealthState {
  if (hp > 0) return "vivo";
  return hp === 0 ? "caido" : "morto";
}

/** Dados: d20 e, se acertar, o dano da arma. */
export function rollAttack(dice: Dice, character: Character, weapon: WeaponData, options: CheckOptions = {}): AttackOutcome {
  const check = rollCheck(dice, character, weapon.attack, { ...options, baseDc: options.baseDc ?? weapon.fixedDc?.attack });
  const rolled = check.success ? rollSpec(dice, weapon.damage, "dano") : 0;
  return { check, damage: check.crit ? rolled * 2 : rolled, targetArmorDrops: check.crit, weaponBreaks: check.fumble };
}

/**
 * Dados: d20 e, se falhar, o dano do inimigo e o dado da armadura.
 * A CD fixa de defesa de uma arma chega por `options.baseDc`.
 */
export function rollDefense(
  dice: Dice,
  character: Character,
  enemyDamage: DiceSpec,
  options: CheckOptions & { breakShield?: boolean } = {},
): DefenseOutcome {
  const check = rollCheck(dice, character, "defesa", options);
  const reduction = { armor: 0, shield: 0 };
  let damageTaken = 0;
  let after: Character = { ...character };
  if (!check.success) {
    if (options.breakShield && character.shield) {
      after.shield = false;
    } else {
      // [nossa] o Vexame dobra o dano antes da redução.
      const damage = rollSpec(dice, enemyDamage, "dano do inimigo") * (check.fumble ? 2 : 1);
      reduction.armor = armorReduction(dice, character.armorCurrent);
      reduction.shield = character.shield ? SHIELD.reduction : 0;
      damageTaken = Math.max(0, damage - reduction.armor - reduction.shield);
      after.hp -= damageTaken;
    }
  }
  // [nossa] a armadura perde o grau depois do dano, mesmo com o escudo quebrado.
  if (check.fumble) after = dropArmor(after);
  return { check, damageTaken, reduction, extraAttack: check.crit, character: after };
}

/** Avaria: desce um grau e mantém a penalidade do original (p. 29). */
export function dropArmor(character: Character): Character {
  return { ...character, armorCurrent: Math.max(0, character.armorCurrent - 1) as ArmorTier };
}

/** Tira a armadura do corpo: sem proteção e sem penalidade. */
export function removeArmor(character: Character): Character {
  return { ...character, armorOriginal: 0, armorCurrent: 0 };
}

/** Sobe um grau por vez, até o original. Armadura em 0 não tem conserto. */
export function repairArmor(character: Character): { character: Character; cost: number } | null {
  const tier = character.armorCurrent;
  if (tier === 0 || tier >= character.armorOriginal) return null;
  const cost = REPAIR_COST[tier as 1 | 2];
  if (character.silver < cost) return null;
  return { cost, character: { ...character, armorCurrent: (tier + 1) as ArmorTier, silver: character.silver - cost } };
}

/** Dados: o da armadura do grau (nenhum no grau 0). */
export function armorReduction(dice: Dice, tier: ArmorTier): number {
  const sides = ARMORS[tier].reductionDie;
  return sides === 0 ? 0 : dice.roll(sides, "armadura");
}

/** Dados: d6. */
export function rollInitiative(dice: Dice): "inimigos" | "grupo" {
  return dice.roll(6, "iniciativa") <= 3 ? "inimigos" : "grupo";
}

/** Dados: d6. */
export function rollOwnInitiative(dice: Dice, character: Character): number {
  return dice.roll(6, "iniciativa") + character.abilities.agilidade;
}

/** Dados: d4 e depois (1) d4 turnos, d4 PV; (2) d6, d4 turnos, d4 PV; (3) d2 horas. */
export function rollBroken(dice: Dice): BrokenResult {
  const die = dice.roll(4, "caído");
  // As propriedades são avaliadas na ordem escrita: turnos antes dos PV.
  if (die === 1) return { die, kind: "inconsciente", turns: dice.roll(4, "turnos"), hpBack: dice.roll(4, "PV ao voltar") };
  if (die === 2) {
    const kind = dice.roll(6, "membro ou olho") === 6 ? "olho" : "membro";
    return { die, kind, turns: dice.roll(4, "turnos"), hpBack: dice.roll(4, "PV ao voltar") };
  }
  if (die === 3) return { die, kind: "hemorragia", hours: dice.roll(2, "horas"), firstHourDc: 16, lastHourDc: 18 };
  return { die: 4, kind: "morte" };
}

/** Depois de ver o golpe, o escudo quebra e anula todo o dano (p. 24). null se não há escudo ou dano. */
export function sacrificeShield(outcome: DefenseOutcome): DefenseOutcome | null {
  const { character, damageTaken } = outcome;
  if (!character.shield || damageTaken === 0) return null;
  return { ...outcome, damageTaken: 0, character: { ...character, shield: false, hp: character.hp + damageTaken } };
}

/** Presságio: tira d6 do dano recebido (p. 38). Dado: d6. null se não há presságio ou dano. */
export function omenReducesDamage(dice: Dice, outcome: DefenseOutcome): DefenseOutcome | null {
  const { character, damageTaken } = outcome;
  if (character.omens === 0 || damageTaken === 0) return null;
  const spared = Math.min(damageTaken, dice.roll(6, "presságio"));
  return { ...outcome, damageTaken: damageTaken - spared, character: { ...character, omens: character.omens - 1, hp: character.hp + spared } };
}

/** Presságio: o acerto causa o dano máximo da arma (p. 38). Quem chama desconta com `spendOmen`. */
export function maximizeDamage(outcome: AttackOutcome, { damage }: WeaponData): AttackOutcome {
  if (!outcome.check.success) return outcome;
  const most = damage.count * damage.sides * (damage.times ?? 1) + (damage.plus ?? 0);
  return { ...outcome, damage: outcome.check.crit ? most * 2 : most };
}

/**
 * Presságio que anula o Vexame da defesa: o dano volta ao valor sem dobrar e a armadura não cai.
 * `before` é quem defendeu, `rolled` o dano que saiu nos dados. `null` se não houver o que anular.
 */
export function cancelDefenseFumble(outcome: DefenseOutcome, before: Character, rolled: number): DefenseOutcome | null {
  const { character, check, damageTaken, reduction } = outcome;
  if (!check.fumble || character.omens === 0) return null;
  const single = Math.max(0, rolled - reduction.armor - reduction.shield);
  const taken = Math.min(damageTaken, single);
  return {
    ...outcome,
    check: { ...check, fumble: false },
    damageTaken: taken,
    character: { ...character, omens: character.omens - 1, armorCurrent: before.armorCurrent, hp: character.hp + damageTaken - taken },
  };
}
