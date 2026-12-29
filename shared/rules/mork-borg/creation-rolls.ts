/** Botões "Rolar" da criação guiada. Cada um lê o que já está na ficha (classe, habilidades). */
import type { CreationRoll } from "../creation-rolls.ts";
import type { FieldValue } from "../sheet-template.ts";
import { ABILITY_IDS, ABILITY_LABELS, rollAbilities } from "./abilities.ts";
import { classById } from "./classes.ts";
import type { AbilityId, Character, ClassId, Dice } from "./contracts.ts";
import { createCharacter, rollClass, rollHitPoints, rollLoadout, rollOmens, rollOrigin, rollSilver } from "./creation.ts";
import { randomDice } from "./dice.ts";
import { ARMORS } from "./equipment.ts";
import { characterFromValues, NO_CLASS, valuesFromCharacter, type SheetValues } from "./sheet.ts";

/** Sem classe, duas habilidades rolam 4d6 sem o menor (p. 26): o par é escolhido antes. */
export const BEST_PAIRS: readonly { label: string; pair: [AbilityId, AbilityId] }[] = ABILITY_IDS.flatMap((first, index) =>
  ABILITY_IDS.slice(index + 1).map((second) => ({ label: `${ABILITY_LABELS[first]} e ${ABILITY_LABELS[second]}`, pair: [first, second] as [AbilityId, AbilityId] })));

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");
const className = (classId: ClassId | null) => classById(classId)?.name ?? NO_CLASS;
const facesOf = (dice: Dice, label: string) => dice.log.filter((die) => die.label === label).map((die) => die.value).join("+");

const LOADOUT_FIELDS = ["armas", "equipamento", "pergaminhos", "especialidades", "armadura_original", "armadura_atual", "escudo", "dias_comida"];
const RESOURCE_FIELDS = ["pv_max", "pv_atual", "prata", "pressagios"];

function only(character: Character, fields: readonly string[]): Record<string, FieldValue> {
  const values = valuesFromCharacter(character);
  return Object.fromEntries(fields.map((id) => [id, values[id]]));
}
const bestPair = (values: SheetValues, classId: ClassId | null) =>
  (classId === null ? BEST_PAIRS.find((item) => item.label === values.habilidades_4d6)?.pair : undefined);
const abilityText = (character: Character, dice: Dice) =>
  ABILITY_IDS.map((id) => `${ABILITY_LABELS[id]} ${facesOf(dice, ABILITY_LABELS[id])}: ${signed(character.abilities[id])}`).join("; ");

type Rolled = { character: Character; detail: string };
function button(id: string, label: string, step: CreationRoll["step"], fields: string[], act: (dice: Dice, before: Character, values: SheetValues) => Rolled): CreationRoll {
  return {
    id, label, step, fields,
    roll(random, values = {}) {
      const { character, detail } = act(randomDice(random), characterFromValues(values), values);
      return { values: only(character, fields), detail };
    },
  };
}

export const MORK_BORG_ROLLS: CreationRoll[] = [
  button("classe", "Sortear classe (d6)", "identity", ["classe"], (dice, before) => {
    const classId = rollClass(dice);
    return { character: { ...before, classId }, detail: `d6 ${dice.log[0].value}: ${className(classId)}` };
  }),
  button("origem", "Rolar origem", "identity", ["origem"], (dice, before) => {
    const origin = rollOrigin(dice, before.classId);
    return { character: { ...before, origin }, detail: origin === null ? "Só classes têm tabela de origem." : `d${dice.log[0].sides} ${origin}: leia a linha ${origin} na página ${classById(before.classId)!.origins.page}` };
  }),
  button("tudo", "Rolar o personagem inteiro", "identity", ["origem", ...ABILITY_IDS, ...LOADOUT_FIELDS, ...RESOURCE_FIELDS], (dice, before, values) => {
    const { classId } = before;
    // Sem par escolhido, o sorteio completo dá 4d6 às duas primeiras; o jogador pode escolher e rolar de novo.
    const character = createCharacter(dice, { classId, ...(classId === null ? { bestOfFour: bestPair(values, classId) ?? BEST_PAIRS[0].pair } : {}) });
    return { character, detail: `${className(classId)}. ${abilityText(character, dice)}. ${character.hp} PV, ${character.silver} de prata, ${character.omens} presságio(s). Confira as próximas etapas.` };
  }),
  button("habilidades", "Rolar habilidades", "attributes", [...ABILITY_IDS], (dice, before, values) => {
    const character = { ...before, abilities: rollAbilities(dice, before.classId, bestPair(values, before.classId)) };
    return { character, detail: abilityText(character, dice) };
  }),
  button("equipamento", "Rolar equipamento, arma, armadura e especialidade", "traits", LOADOUT_FIELDS, (dice, before) => {
    const { armor, ...loadout } = rollLoadout(dice, before.classId, before.abilities);
    return {
      character: { ...before, ...loadout, armorOriginal: armor, armorCurrent: armor },
      detail: `${loadout.items.map((item) => item.name).join(", ")}. ${ARMORS[armor].name}${loadout.shield ? " e escudo" : ""}.`,
    };
  }),
  button("recursos", "Rolar PV, prata e presságios", "resources", RESOURCE_FIELDS, (dice, before) => {
    const hp = rollHitPoints(dice, before.classId, before.abilities);
    const silver = rollSilver(dice, before.classId);
    const omens = rollOmens(dice, before.classId);
    return {
      character: { ...before, hp, hpMax: hp, silver, omens },
      detail: `PV d${dice.log[0].sides} ${dice.log[0].value} ${signed(before.abilities.resistencia)} = ${hp}; prata ${facesOf(dice, "prata")} ×10 = ${silver}; presságios ${omens}`,
    };
  }),
];
