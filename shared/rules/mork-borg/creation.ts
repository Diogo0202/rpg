/**
 * Criação de personagem (p. 18 a 28 e 46 a 56; desenho, seção 4).
 *
 * Ordem dos dados de `createCharacter`:
 *   1. habilidades (`rollAbilities`);
 *   2. PV: dado da classe;
 *   3. prata;
 *   4. equipamento (`rollStartingGear`);
 *   5. pergaminho extra do Eremita (`rollScroll` sem tipo);
 *   6. arma;
 *   7. armadura (a Realeza repete enquanto sair pesada);
 *   8. especialidades: d6 cada, repetindo número fora da tabela ou já sorteado;
 *   9. origem (só com classe);
 *  10. presságios.
 */
import type { Abilities, AbilityId, ArmorTier, Character, ClassId, Dice, Item, WeaponData } from "./contracts.ts";
import { rollSpec } from "./dice.ts";
import { rollAbilities } from "./abilities.ts";
import { CLASSES, CLASSLESS, classById } from "./classes.ts";
import { STARTING_WEAPONS } from "./equipment.ts";
import { rollStartingGear } from "./starting-gear.ts";
import { rollScroll } from "./scrolls.ts";

export function rollClass(dice: Dice): ClassId {
  const number = dice.roll(6, "classe");
  return CLASSES.find((item) => item.number === number)!.id;
}

function weaponItem(weapon: WeaponData): Item {
  return { id: weapon.id, name: weapon.name, quantity: 1, weapon: { ...weapon, damage: { ...weapon.damage } } };
}

function plainItem(name: string): Item {
  const id = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/ /g, "-");
  return { id, name, quantity: 1 };
}

const rulesOf = (classId: ClassId | null) => classById(classId) ?? CLASSLESS;

/** Dado: o de PV da classe. Nunca abaixo de 1. */
export function rollHitPoints(dice: Dice, classId: ClassId | null, abilities: Abilities): number {
  return Math.max(1, abilities.resistencia + dice.roll(rulesOf(classId).hpDie, "PV"));
}
export const rollSilver = (dice: Dice, classId: ClassId | null) => rollSpec(dice, rulesOf(classId).silver, "prata");
export const rollOmens = (dice: Dice, classId: ClassId | null) => dice.roll(rulesOf(classId).omenDie, "presságios");
export function rollOrigin(dice: Dice, classId: ClassId | null): number | null {
  const klass = classById(classId);
  return klass ? dice.roll(klass.origins.die, "origem") : null;
}

export type Loadout = Pick<Character, "items" | "scrolls" | "shield" | "foodDays" | "specialties"> & { armor: ArmorTier };

/** Passos 4 a 8 da ordem acima: equipamento, pergaminho extra, arma, armadura e especialidades. */
export function rollLoadout(dice: Dice, classId: ClassId | null, abilities: Abilities): Loadout {
  const klass = classById(classId);
  const rules = rulesOf(classId);
  const gear = rollStartingGear(dice, abilities, { illiterate: klass?.illiterate ?? false });
  const scrolls = [...gear.scrolls];
  if (klass?.extraScroll) scrolls.push(rollScroll(dice).id);

  // Com pergaminho: arma d6 e armadura d2 (p. 20 e 24). [nossa] Dado de classe menor prevalece.
  const hasScroll = scrolls.length > 0;
  const weaponDie = hasScroll ? Math.min(rules.weaponDie, 6) : rules.weaponDie;
  const armorDie = hasScroll ? Math.min(rules.armorDie, 2) : rules.armorDie;

  const weapon = weaponItem(STARTING_WEAPONS[dice.roll(weaponDie, "arma") - 1]);
  const ammoBase = weapon.weapon!.ammoBase;
  if (ammoBase !== undefined) weapon.uses = Math.max(0, abilities.presenca + ammoBase);

  let armorRoll = dice.roll(armorDie, "armadura");
  while (klass?.rerollsHeavyArmor && armorRoll === 4) armorRoll = dice.roll(armorDie, "armadura");
  const armor = (armorRoll - 1) as ArmorTier;

  const items = [...gear.items, weapon];
  const specialties: string[] = [];
  while (klass && specialties.length < klass.startingSpecialties) {
    const picked = klass.specialties[dice.roll(6, "especialidade") - 1];
    if (!picked || specialties.includes(picked.id)) continue;
    specialties.push(picked.id);
    if (picked.weapon) items.push(weaponItem(picked.weapon));
    if (picked.item) items.push(plainItem(picked.item));
  }
  items.push(...(klass?.alwaysGets ?? []).map(plainItem));

  return { items, scrolls, shield: gear.shield, foodDays: gear.foodDays, specialties, armor };
}

export function createCharacter(
  dice: Dice,
  options: { classId: ClassId | null; name?: string; bestOfFour?: [AbilityId, AbilityId] },
): Character {
  const { classId } = options;
  const abilities = rollAbilities(dice, classId, options.bestOfFour);
  const hp = rollHitPoints(dice, classId, abilities);
  const silver = rollSilver(dice, classId);
  const { armor, ...loadout } = rollLoadout(dice, classId, abilities);
  const origin = rollOrigin(dice, classId);
  const omens = rollOmens(dice, classId);
  return {
    name: options.name ?? "", classId, abilities, hpMax: hp, hp, omens, powersLeft: 0,
    armorOriginal: armor, armorCurrent: armor, silver, infected: false, hungryDays: 0, dazed: false, origin, ...loadout,
  };
}
