import { ABILITY_IDS } from "./abilities.ts";
import { classById } from "./classes.ts";
import type { AdvanceOutcome, Character, Dice, SpecialtyData } from "./contracts.ts";
import { rollSpec } from "./dice.ts";
import { rollScroll } from "./scrolls.ts";

/** Um d6 sobre uma habilidade (p. 33). */
export function advanceAbility(value: number, die: number): number {
  if (value <= 1) return die === 1 ? Math.max(-3, value - 1) : value + 1;
  return die >= value ? Math.min(6, value + 1) : value - 1;
}

/**
 * Ficando melhor ou pior (p. 33). O mestre decide quando chamar.
 * Ordem dos dados: 6d10; d6 de PV (só se 6d10 >= PV máximo); d6 de achados;
 * 3d10 (achado 4) ou d10 (achado 5 ou 6); um d6 por habilidade, na ordem ABILITY_IDS.
 * [nossa] O PV atual não muda.
 */
export function advance(dice: Dice, character: Character): AdvanceOutcome {
  const rolled = rollSpec(dice, { count: 6, sides: 10 }, "mais PV");
  const increased = rolled >= character.hpMax ? dice.roll(6, "aumento de PV") : 0;

  const loot: AdvanceOutcome["loot"] = { die: dice.roll(6, "achados"), kind: "nada", silver: 0, scrollId: null };
  if (loot.die === 4) {
    loot.kind = "prata";
    loot.silver = rollSpec(dice, { count: 3, sides: 10 }, "prata achada");
  } else if (loot.die >= 5) {
    // Analfabeto também leva o pergaminho: pode vender.
    loot.kind = loot.die === 5 ? "sujo" : "sagrado";
    loot.scrollId = rollScroll(dice, loot.kind).id;
  }

  const abilities = {} as AdvanceOutcome["abilities"];
  const next = { ...character.abilities };
  for (const id of ABILITY_IDS) {
    const die = dice.roll(6, id);
    const before = character.abilities[id];
    next[id] = advanceAbility(before, die);
    abilities[id] = { die, before, after: next[id] };
  }

  return {
    hp: { rolled, increased },
    loot,
    abilities,
    character: {
      ...character,
      abilities: next,
      hpMax: character.hpMax + increased,
      silver: character.silver + loot.silver,
      scrolls: loot.scrollId ? [...character.scrolls, loot.scrollId] : [...character.scrolls],
    },
  };
}

/**
 * Especialidades da Escória ao melhorar (p. 48).
 * "primeira": ganha uma segunda. `replace`: troca uma ou as duas, na ordem informada.
 * Ordem dos dados: um d6 por especialidade sorteada, repetido enquanto sair uma que o
 * personagem já tem, inclusive a que está sendo trocada [nossa].
 */
export function rerollScumSpecialties(
  dice: Dice,
  character: Character,
  choice: "primeira" | { replace: readonly string[] },
): Character {
  const scum = character.classId === "escoria" ? classById("escoria") : null;
  if (!scum) throw new Error("só a Escória da Sarjeta sorteia especialidades ao melhorar");

  const taken = new Set(character.specialties);
  const draw = (): string => {
    let found: SpecialtyData | undefined;
    do {
      const die = dice.roll(6, "especialidade");
      found = scum.specialties.find((specialty) => specialty.number === die);
      if (!found) throw new Error(`a Escória não tem especialidade ${die}`);
    } while (taken.has(found.id));
    taken.add(found.id);
    return found.id;
  };

  if (choice === "primeira") {
    if (character.specialties.length >= 2) throw new Error("a primeira melhoria já deu a segunda especialidade");
    return { ...character, specialties: [...character.specialties, draw()] };
  }

  const { replace } = choice;
  const unique = new Set(replace).size === replace.length;
  if (replace.length < 1 || replace.length > 2 || !unique) throw new Error("escolha uma ou duas especialidades diferentes");
  const specialties = [...character.specialties];
  for (const id of replace) {
    const index = character.specialties.indexOf(id);
    if (index < 0) throw new Error(`o personagem não tem a especialidade ${id}`);
    specialties[index] = draw();
  }
  return { ...character, specialties };
}
