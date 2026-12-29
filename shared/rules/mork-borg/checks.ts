import { classById } from "./classes.ts";
import type { AbilityId, Abilities, Character, CheckKind, CheckOptions, CheckResult, DcBreakdown, DcPart, Dice } from "./contracts.ts";
import { ARMORS } from "./equipment.ts";

const BASE_DC = 12;

const ABILITY_BY_KIND: Record<CheckKind, AbilityId> = {
  agilidade: "agilidade", presenca: "presenca", forca: "forca", resistencia: "resistencia",
  corpo: "forca", distancia: "presenca", defesa: "agilidade", poder: "presenca",
};

export function abilityOf(kind: CheckKind): AbilityId {
  return ABILITY_BY_KIND[kind];
}

/** Força + 8 sem penalidade; o dobro é o máximo (p. 27). */
export function carryLimit(abilities: Abilities): { normal: number; max: number } {
  const normal = abilities.forca + 8;
  return { normal, max: normal * 2 };
}

/** Cada unidade e cada pergaminho contam 1; munição (`uses`) não conta. [nossa] Armadura vestida e escudo ficam fora. */
export function carriedCount(character: Character): number {
  return character.items.reduce((total, item) => total + item.quantity, character.scrolls.length);
}

export function isOverloaded(character: Character): boolean {
  return carriedCount(character) > carryLimit(character.abilities).normal;
}

/** CD final e a origem de cada parcela (p. 24, 27 e 29). [nossa] Os modificadores se somam. */
export function dcFor(character: Character, kind: CheckKind, options: CheckOptions = {}): DcBreakdown {
  const ability = abilityOf(kind);
  // A armadura avariada, mesmo arruinada, penaliza pelo grau original enquanto vestida (p. 29).
  const armor = ARMORS[character.armorOriginal];
  const classDc = classById(character.classId)?.dc;

  let armorDc = 0;
  let classPart = 0;
  if (kind === "defesa") {
    armorDc = armor.defenseDc;
    classPart = classDc?.defesa ?? 0;
  } else if (ability === "agilidade") {
    armorDc = armor.agilityDc;
    classPart = classDc?.agilidade ?? 0;
  } else if (ability === "presenca") {
    classPart = classDc?.presenca ?? 0;
  }
  const overload = (ability === "forca" || ability === "agilidade") && isOverloaded(character) ? 2 : 0;

  const parts: DcPart[] = [
    { label: "Base", value: options.baseDc ?? BASE_DC },
    ...[
      { label: "Carga", value: overload },
      { label: "Armadura", value: armorDc },
      { label: "Classe", value: classPart },
      { label: "Presságio", value: options.omenLowersDc ? -4 : 0 },
      ...(options.extra ?? []),
    ].filter((part) => part.value !== 0).map((part) => ({ ...part })),
  ];
  return { total: parts.reduce((sum, part) => sum + part.value, 0), parts };
}

/** Dados: um d20. [nossa] 20 natural sempre passa e 1 natural sempre falha. */
export function rollCheck(dice: Dice, character: Character, kind: CheckKind, options?: CheckOptions): CheckResult {
  const dc = dcFor(character, kind, options);
  const modifier = character.abilities[abilityOf(kind)];
  const natural = dice.roll(20, `teste de ${kind}`);
  const total = natural + modifier;
  const crit = natural === 20;
  const fumble = natural === 1;
  return { kind, natural, modifier, total, dc, success: crit || (!fumble && total >= dc.total), crit, fumble };
}
