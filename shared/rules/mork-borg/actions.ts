/**
 * Ações da mesa sobre um personagem, sem tela. Web, celular e a mesa de conferência usam as mesmas.
 * Cada ação recebe os dados e devolve um `Change`; quem chama grava a ficha se todos os dados saírem.
 */
import { ABILITY_IDS, ABILITY_LABELS } from "./abilities.ts";
import { rollCheck } from "./checks.ts";
import { DECOCTIONS, classById, specialtyById } from "./classes.ts";
import {
  cancelDefenseFumble, dropArmor, healthState, maximizeDamage, omenReducesDamage, repairArmor, rollAttack, rollBroken,
  rollDefense, rollInitiative, rollOwnInitiative, sacrificeShield,
} from "./combat.ts";
import type {
  AbilityId, AttackOutcome, BrokenResult, Character, CheckOptions, CheckResult, DefenseOutcome, Dice, DiceSpec, MiseryCalendar,
  PowerOutcome, RestKind, WeaponData,
} from "./contracts.ts";
import { rollMorale, rollReaction } from "./encounter.ts";
import { dawn } from "./miseries.ts";
import { rollSpec } from "./dice.ts";
import { ARMORS, IMPROVISED, SHIELD, SHOP, UNARMED, WEAPONS } from "./equipment.ts";
import { advance, rerollScumSpecialties } from "./progression.ts";
import { brewDecoctions, clearDaze, passDay, rest, spendOmen, startDay, usePower as castPower } from "./resources.ts";
import { scrollById } from "./scrolls.ts";
import { brokenText, characterFromValues, valuesFromCharacter, type SheetValue, type SheetValues } from "./sheet.ts";

/** O que uma ação muda. */
export type Change = {
  message: string;
  character?: Character;
  /** Teste que decidiu a ação, para a bandeja mostrar a conta. */
  check?: CheckResult;
  calendar?: MiseryCalendar;
  /** Calendário à espera da confirmação do mestre (sétima Miséria). */
  pendingEnd?: MiseryCalendar;
  broken?: BrokenResult;
  /** Personagem recém-criado: apaga o estado do anterior. */
  created?: boolean;
  /** Reações possíveis logo depois da rolagem. Somem na ação seguinte. */
  after?: FollowUp[];
};
export type Action = (dice: Dice) => Change;
export type FollowUp = { label: string; action: Action };
/** `traits`: habilidades testadas, para o registro na crônica. */
export type Run = (title: string, action: Action, traits?: readonly AbilityId[]) => void;

export const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

export const POWER_BLOCKED: Record<NonNullable<PowerOutcome["blocked"]>, string> = {
  "sem-usos": "sem usos de Poder hoje",
  "arma-de-duas-maos": "arma de duas mãos na mão",
  armadura: "armadura pesada demais para pergaminhos",
  analfabeto: "o personagem não lê pergaminhos",
  "sem-pergaminho": "sem pergaminho",
};

/**
 * Ficha depois da ação, ou `null` se nada mudou. Sair de 0 PV encerra o resultado de Caído.
 * `current` é a ficha gravada: campos fora das regras (nome, notas) ficam como estão.
 */
export function applyChange(current: SheetValues, change: Change): Record<string, SheetValue> | null {
  const before = characterFromValues(current);
  const character = change.character ?? before;
  const caido = change.broken ? brokenText(change.broken) : character.hp === 0 && typeof current.caido === "string" ? current.caido : "";
  const patch: Record<string, SheetValue> = { ...valuesFromCharacter(character), caido };
  const old: Record<string, unknown> = { ...valuesFromCharacter(before), caido: typeof current.caido === "string" ? current.caido : "" };
  const changed = Object.entries(patch).filter(([id, value]) => JSON.stringify(value) !== JSON.stringify(old[id]));
  // Só o que mudou entra: um texto que o jogador digitou à sua maneira não é reescrito à toa.
  return changed.length ? { ...(current as Record<string, SheetValue>), ...Object.fromEntries(changed) } : null;
}

const describe = (check: CheckResult) =>
  `d20 ${check.natural} ${check.modifier < 0 ? "−" : "+"} ${Math.abs(check.modifier)} = ${check.total} contra CD ${check.dc.total}. ` +
  `${check.success ? "✓ Sucesso" : "✖ Falha"}${check.crit ? ", Crítico" : ""}${check.fumble ? ", Vexame" : ""}.`;

/** Presságio que refaz a rolagem a partir de como o personagem estava antes dela. */
function reroll(before: Character, again: (dice: Dice, character: Character) => Change): FollowUp[] {
  const paid = spendOmen(before);
  return paid ? [{ label: "Presságio: rolar de novo", action: (dice) => again(dice, paid) }] : [];
}

/** Desconta o presságio que baixou a CD. */
export function payOmen(character: Character, options: CheckOptions): Character {
  if (!options.omenLowersDc) return character;
  const paid = spendOmen(character);
  if (!paid) throw new Error("sem presságios");
  return paid;
}

export function testAction(dice: Dice, before: Character, kind: AbilityId, options: CheckOptions = {}): Change {
  const roll = (rolling: Dice, tester: Character): Change => {
    const check = rollCheck(rolling, tester, kind, options);
    return { character: tester, check, message: describe(check), after: reroll(tester, roll) };
  };
  return roll(dice, before);
}

export type WeaponChoice = { key: string; weapon: WeaponData };
/** Armas em condição de uso. A chave numérica é a posição em `items`. */
export const weaponsOf = (character: Character): WeaponChoice[] => {
  const bite = classById(character.classId)?.naturalWeapon;
  return [
    ...character.items.flatMap((item, index) => (item.weapon && !item.broken ? [{ key: String(index), weapon: item.weapon }] : [])),
    ...(bite ? [{ key: "corpo", weapon: bite }] : []),
    { key: "desarmado", weapon: UNARMED },
    { key: "improvisada", weapon: IMPROVISED },
  ];
};

export function attackAction(dice: Dice, before: Character, { key, weapon }: WeaponChoice, options: CheckOptions = {}): Change {
  const rolled = rollAttack(dice, before, weapon, options);
  // Punho e mordida são o próprio corpo: não quebram.
  const attack = key === "corpo" || key === "desarmado" ? { ...rolled, weaponBreaks: false } : rolled;
  return attackChange(attack, before, key, weapon, reroll(before, (again, paid) => attackAction(again, paid, { key, weapon }, options)));
}

function attackChange(attack: AttackOutcome, before: Character, key: string, weapon: WeaponData, again: FollowUp[]): Change {
  const after = [...again];
  const paid = spendOmen(before);
  const best = maximizeDamage(attack, weapon);
  if (paid && best.damage > attack.damage) after.push({ label: "Presságio: dano máximo", action: () => attackChange(best, paid, key, weapon, []) });
  if (paid && attack.weaponBreaks) after.push({
    label: "Presságio: anular o Vexame",
    action: () => attackChange({ ...attack, weaponBreaks: false, check: { ...attack.check, fumble: false } }, paid, key, weapon, []),
  });
  return {
    character: attack.weaponBreaks ? { ...before, items: before.items.map((item, index) => (String(index) === key ? { ...item, broken: true } : item)) } : before,
    check: attack.check,
    message: `${describe(attack.check)}${attack.check.success ? ` Dano ${attack.damage}, antes da armadura do alvo.` : ""}` +
      `${attack.targetArmorDrops ? " A armadura do alvo cai um grau." : ""}${attack.weaponBreaks ? " A arma quebra ou se perde." : ""}`,
    after,
  };
}

export type DefenseOptions = CheckOptions & { breakShield?: boolean };

export function defenseAction(dice: Dice, before: Character, damage: DiceSpec, options: DefenseOptions = {}): Change {
  const start = dice.log.length;
  const outcome = rollDefense(dice, before, damage, options);
  const rolled = dice.log.slice(start).filter((die) => die.label === "dano do inimigo").reduce((sum, die) => sum + die.value, 0);
  return defenseChange(outcome, before, rolled, reroll(before, (again, paid) => defenseAction(again, paid, damage, options)));
}

function defenseChange(outcome: DefenseOutcome, before: Character, rolled: number, again: FollowUp[]): Change {
  const { character, check, damageTaken, reduction } = outcome;
  const after = [...again];
  const offer = (label: string, react: (dice: Dice) => DefenseOutcome | null) => after.push({
    label,
    action: (dice) => {
      const next = react(dice);
      if (!next) throw new Error("não há mais o que mudar neste golpe");
      return defenseChange(next, before, rolled, []);
    },
  });
  if (damageTaken > 0 && character.shield) offer("Quebrar o escudo e ignorar o dano", () => sacrificeShield(outcome));
  if (damageTaken > 0 && character.omens > 0) offer("Presságio: reduzir d6 do dano", (dice) => omenReducesDamage(dice, outcome));
  if (check.fumble && character.omens > 0) offer("Presságio: anular o Vexame", () => cancelDefenseFumble(outcome, before, rolled));
  const health = healthState(character.hp);
  return {
    character, check,
    message: `${describe(check)} Dano recebido ${damageTaken} (armadura −${reduction.armor}, escudo −${reduction.shield}).` +
      `${before.shield && !character.shield ? " Escudo quebrado." : ""}${outcome.extraAttack ? " Um ataque extra." : ""} PV ${character.hp}.` +
      `${health === "caido" ? " Caído." : health === "morto" ? " Morto." : ""}`,
    after,
  };
}

export function powerAction(dice: Dice, character: Character, scrollId: string, wielded: WeaponData | null, options: CheckOptions = {}): Change {
  const power = castPower(dice, character, scrollId, wielded, options);
  if (power.blocked) return { message: `Não rolou: ${POWER_BLOCKED[power.blocked]}.` };
  // Zonzo: falha sem d20, mas o d2 de PV vale.
  return {
    character: power.character,
    ...(power.check ? { check: power.check } : {}),
    message: `${power.check ? describe(power.check) : "✖ Falha sem rolar, por estar zonzo."} ` +
      `${power.success ? "Gastou um uso." : `Perdeu ${power.hpLost} PV e ficou zonzo.`} Usos restantes: ${power.character.powersLeft}.`,
  };
}

export function brokenAction(dice: Dice): Change {
  const broken = rollBroken(dice);
  return { broken, message: brokenText(broken) };
}

export const standUpAction = (character: Character, hpBack: number): Change => (
  { character: { ...character, hp: hpBack }, message: `Voltou com ${hpBack} PV.` }
);

export function restAction(dice: Dice, character: Character, kind: RestKind, hours?: number): Change {
  const result = rest(dice, character, kind, hours === undefined ? undefined : { hours });
  return { character: result.character, message: `curou ${result.healed} PV, perdeu ${result.lost} PV, recuperou ${count(result.omensRestored, "presságio", "presságios")}.` };
}

export function dawnAction(dice: Dice, character: Character): Change {
  const next = startDay(dice, character);
  return { character: next, message: `${count(next.powersLeft, "uso", "usos")} de Poder hoje.` };
}

export function dayAction(dice: Dice, before: Character, fed: boolean): Change {
  const { lost, character } = passDay(dice, before, fed);
  return { character, message: `perdeu ${lost} PV; comida para ${count(character.foodDays, "dia", "dias")}, ${count(character.hungryDays, "dia", "dias")} sem comer.` };
}

export const clearDazeAction = (character: Character): Change => ({ character: clearDaze(character), message: "não está mais zonzo." });
export const infectionAction = (character: Character, infected: boolean): Change => (
  { character: { ...character, infected }, message: infected ? "infeccionado." : "curado da infecção." }
);

export function brewAction(dice: Dice): Change {
  const brew = brewDecoctions(dice);
  const names = brew.numbers.map((number) => DECOCTIONS.find((item) => item.number === number)?.name ?? number);
  return { message: `${names.join(" e ")}, ${count(brew.doses, "dose", "doses")} no total.` };
}

export function repairAction(character: Character): Change {
  const repair = repairArmor(character);
  return repair ? { character: repair.character, message: `um grau reparado por ${repair.cost} de prata.` } : { message: "sem reparo disponível." };
}
export const dropArmorAction = (character: Character): Change => ({ character: dropArmor(character), message: "a armadura caiu um grau." });

export function advanceAction(dice: Dice, character: Character): Change {
  const { hp, loot, abilities, character: next } = advance(dice, character);
  const found = loot.kind === "nada" ? "nada" : loot.kind === "prata" ? `${loot.silver} de prata`
    : `pergaminho ${loot.kind} ${loot.scrollId ? scrollById(loot.scrollId)?.name ?? loot.scrollId : ""}`;
  const changes = ABILITY_IDS.map((id) => `${ABILITY_LABELS[id]} ${signed(abilities[id].before)} → ${signed(abilities[id].after)}`).join(", ");
  return { character: next, message: `PV máximo +${hp.increased} (6d10 = ${hp.rolled}). Achados: ${found}. ${changes}.` };
}

/** `which`: "todas" ou a posição da especialidade; ignorado na primeira melhoria. */
export function scumAction(dice: Dice, character: Character, which: string): Change {
  const choice = character.specialties.length < 2 ? "primeira" as const
    : { replace: which === "todas" ? character.specialties : [character.specialties[Number(which)]] };
  const next = rerollScumSpecialties(dice, character, choice);
  return { character: next, message: `${next.specialties.map((id) => specialtyById(id)?.name ?? id).join(" e ")}.` };
}

export function calendarAction(dice: Dice, calendar: MiseryCalendar): Change {
  const { calendar: next, roll, misery } = dawn(dice, calendar);
  if (next.ended) return { pendingEnd: next, message: `saiu ${roll}: sétima Miséria, aguarda o mestre.` };
  return { calendar: next, message: `saiu ${roll}: ${misery ? `Miséria ${misery}` : "nada acontece"}.` };
}

/** Ajuste decidido pela mesa: dano sem defesa, cura, compra ou achado. */
export function adjustAction(character: Character, field: "hp" | "silver" | "omens" | "foodDays", delta: number): Change {
  if (!Number.isInteger(delta) || delta === 0) throw new Error("informe um número inteiro diferente de zero");
  const labels = { hp: "PV", silver: "Prata", omens: "Presságios", foodDays: "Dias de comida" };
  const floor = field === "hp" ? -200 : 0;
  const ceiling = field === "hp" ? Math.max(character.hpMax, character.hp) : 999_999;
  if (field !== "hp" && character[field] + delta < 0) throw new Error(`${labels[field].toLowerCase()} insuficiente`);
  const value = Math.min(ceiling, Math.max(floor, character[field] + delta));
  return { character: { ...character, [field]: value }, message: `${labels[field]}: ${character[field]} → ${value}.` };
}

/** Gasta um uso (munição, dose, tocha) do item na posição `index`. */
export function consumeAction(character: Character, index: number): Change {
  const item = character.items[index];
  if (!item) throw new Error("item não encontrado");
  const byUse = item.uses !== undefined;
  const left = (byUse ? item.uses! : item.quantity) - 1;
  if (left < 0) throw new Error(`${item.name} acabou`);
  const next = byUse ? { ...item, uses: left } : { ...item, quantity: left };
  const items = character.items.map((entry, position) => (position === index ? next : entry)).filter((entry) => entry.quantity > 0);
  return { character: { ...character, items }, message: `${item.name}: restam ${left}.` };
}

export function initiativeAction(dice: Dice, character: Character | null): Change {
  if (character) return { message: `iniciativa ${rollOwnInitiative(dice, character)}.` };
  return { message: rollInitiative(dice) === "grupo" ? "o grupo começa." : "os inimigos começam." };
}

const REACTIONS = { matar: "querem matar", irritado: "irritados", indiferente: "indiferentes", "quase-amigavel": "quase amigáveis", prestativo: "prestativos" };
export function reactionAction(dice: Dice): Change {
  const { total, kind } = rollReaction(dice);
  return { message: `${total}: ${REACTIONS[kind]}.` };
}
export function moraleAction(dice: Dice, morale: number): Change {
  const result = rollMorale(dice, morale);
  const outcome = result.outcome === "foge" ? "foge" : "se rende";
  return { message: `${result.total} contra moral ${morale}: ${result.broken ? `quebrou, ${outcome}` : "mantém a posição"}.` };
}


export type ShopEntry = { id: string; name: string; price: number; group: "Armas" | "Proteção" | "Equipamento" };
/** Loja da p. 25: só o que tem preço de compra. */
export const SHOP_ENTRIES: readonly ShopEntry[] = [
  ...WEAPONS.flatMap(({ id, name, price }) => (price === null ? [] : [{ id, name, price, group: "Armas" as const }])),
  ...ARMORS.flatMap(({ tier, name, price }) => (price === null ? [] : [{ id: `armadura-${tier}`, name, price, group: "Proteção" as const }])),
  { id: "escudo", name: "Escudo", price: SHIELD.price, group: "Proteção" },
  ...SHOP.flatMap(({ id, name, price }) => (price === null ? [] : [{ id, name, price, group: "Equipamento" as const }])),
];

/** Compra pelo preço do livro. Dados: só os usos do item, quando rolados. */
export function buyAction(dice: Dice, character: Character, id: string): Change {
  const entry = SHOP_ENTRIES.find((item) => item.id === id);
  if (!entry) throw new Error("item fora da loja");
  if (entry.price > character.silver) throw new Error(`${entry.name} custa ${entry.price} e há ${character.silver} de prata`);
  const paid = { ...character, silver: character.silver - entry.price };
  const done = (next: Character): Change => ({ character: next, message: `${entry.name} por ${entry.price} de prata; restam ${paid.silver}.` });
  const armor = ARMORS.find(({ tier }) => id === `armadura-${tier}`);
  if (armor) return done({ ...paid, armorOriginal: armor.tier, armorCurrent: armor.tier });
  if (id === "escudo") {
    if (character.shield) throw new Error("já há um escudo na ficha");
    return done({ ...paid, shield: true });
  }
  if (id === "comida-seca") return done({ ...paid, foodDays: paid.foodDays + 1 });
  const weapon = WEAPONS.find((item) => item.id === id);
  const presence = character.abilities.presenca;
  let uses: number | undefined;
  if (weapon) uses = weapon.ammoBase === undefined ? undefined : Math.max(0, presence + weapon.ammoBase);
  else {
    const rule = SHOP.find((item) => item.id === id)?.uses;
    uses = rule === undefined || typeof rule === "number" ? rule : "presencePlus" in rule ? Math.max(0, presence + rule.presencePlus) : rollSpec(dice, rule, "usos");
  }
  const same = character.items.findIndex((item) => item.name === entry.name && item.uses === uses && !item.broken);
  const items = same < 0 || weapon
    ? [...character.items, { id, name: entry.name, quantity: 1, ...(uses === undefined ? {} : { uses }), ...(weapon ? { weapon } : {}) }]
    : character.items.map((item, index) => (index === same ? { ...item, quantity: item.quantity + 1 } : item));
  return done({ ...paid, items });
}
