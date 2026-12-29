/**
 * Ficha do RPG-Atlas (`values`) <-> `Character` das regras. Os itens ficam em texto legível, para o
 * jogador editar no editor comum: "Arco · usos 12", "Tocha ×5", "Espada · quebrada", "Foice (d8)".
 */
import { ABILITY_IDS } from "./abilities.ts";
import { CLASSES, classById } from "./classes.ts";
import type { Abilities, ArmorTier, BrokenResult, Character, Item, WeaponData } from "./contracts.ts";
import { specText } from "./dice.ts";
import { WEAPONS } from "./equipment.ts";
import { SCROLLS, scrollById } from "./scrolls.ts";
import { GEAR_TABLE_A, GEAR_TABLE_B } from "./starting-gear.ts";

export const MORK_BORG_KEY = "mork-borg";
export const MORK_BORG_LABEL = "MÖRK BORG";
export const NO_CLASS = "Sem classe";
export const CLASS_NAMES: readonly string[] = [NO_CLASS, ...CLASSES.map((item) => item.name)];

export type SheetValue = string | number | boolean | string[];
export type SheetValues = Record<string, unknown>;

export const isMorkBorgSheet = (systemKey: string | null | undefined, values: SheetValues | null | undefined) =>
  systemKey === MORK_BORG_KEY || values?.sistema === MORK_BORG_LABEL;

const SPECIALTIES = CLASSES.flatMap((item) => item.specialties);
export const SPECIALTY_NAMES: readonly string[] = SPECIALTIES.map((item) => item.name);

/** Armas com nome conhecido: loja, especialidades e equipamento inicial. */
const NAMED_WEAPONS = new Map<string, WeaponData>([
  ...WEAPONS,
  ...SPECIALTIES.flatMap((item) => item.weapon ?? []),
  ...[...GEAR_TABLE_A, ...GEAR_TABLE_B].flatMap((row) => row.weapon ?? []),
].map((weapon) => [plain(weapon.name), weapon]));

function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}
const slug = (name: string) => plain(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
const integer = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const texts = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : []);

export function itemText(item: Item): string {
  const { weapon } = item;
  const known = weapon && NAMED_WEAPONS.has(plain(item.name));
  const custom = weapon && !known && !/\(\d*d\d/.test(item.name)
    ? ` (${specText(weapon.damage)}${weapon.attack === "distancia" ? ", à distância" : ""}${weapon.hands === 2 ? ", duas mãos" : ""})` : "";
  return `${item.name}${custom}${item.quantity !== 1 ? ` ×${item.quantity}` : ""}` +
    `${item.uses !== undefined ? ` · usos ${item.uses}` : ""}${item.broken ? " · quebrada" : ""}`;
}

/** Uma arma digitada fora do catálogo vale se trouxer o dado: "Foice (d8)", "Dardo (d4, à distância)". */
function customWeapon(name: string): WeaponData | undefined {
  const match = /\((\d*)d(\d+)(?:([+−-])(\d+))?([^)]*)\)\s*$/.exec(name);
  if (!match) return undefined;
  const count = Number(match[1] || 1);
  const sides = Number(match[2]);
  if (count < 1 || count > 10 || ![2, 4, 6, 8, 10, 12, 20].includes(sides)) return undefined;
  const plus = match[4] ? Number(match[4]) * (match[3] === "+" ? 1 : -1) : 0;
  const notes = plain(match[5]);
  return {
    id: slug(name), name, page: 0, price: null, damage: { count, sides, ...(plus ? { plus } : {}) },
    attack: notes.includes("distancia") ? "distancia" : "corpo", hands: notes.includes("duas maos") ? 2 : 1,
  };
}

export function parseItem(text: string, asWeapon: boolean): Item {
  const [head, ...notes] = text.split("·").map((part) => part.trim());
  const amount = /^(.*\S)\s*×\s*(\d{1,4})$/.exec(head);
  const name = amount ? amount[1] : head;
  const item: Item = { id: slug(name), name, quantity: amount ? Number(amount[2]) : 1 };
  for (const note of notes) {
    const uses = /^usos\s+(\d{1,4})$/i.exec(note);
    if (uses) item.uses = Number(uses[1]);
    else if (/^quebrad[ao]$/i.test(note)) item.broken = true;
    else item.name += ` · ${note}`; // Anotação do jogador: fica como está.
  }
  const weapon = NAMED_WEAPONS.get(plain(name)) ?? (asWeapon ? customWeapon(name) : undefined);
  if (weapon) { item.id = weapon.id; item.weapon = weapon; }
  return item;
}

const byName = <T extends { id: string; name: string }>(list: readonly T[], name: string) =>
  list.find((item) => plain(item.name) === plain(name))?.id ?? name;

/** Lê a ficha com tolerância: campo ausente ou fora da faixa vira o valor seguro mais próximo. */
export function characterFromValues(values: SheetValues): Character {
  const abilities = Object.fromEntries(ABILITY_IDS.map((id) => [id, clamp(integer(values[id]), -3, 6)])) as Abilities;
  const hpMax = Math.max(1, integer(values.pv_max, 1));
  const armorOriginal = clamp(integer(values.armadura_original), 0, 3) as ArmorTier;
  const count = (id: string) => Math.max(0, integer(values[id]));
  return {
    name: typeof values.nome === "string" ? values.nome : "",
    classId: CLASSES.find((item) => item.name === values.classe)?.id ?? null,
    abilities, hpMax,
    hp: integer(values.pv_atual, hpMax),
    omens: count("pressagios"), powersLeft: count("poderes_restantes"),
    armorOriginal, armorCurrent: clamp(integer(values.armadura_atual), 0, armorOriginal) as ArmorTier,
    shield: values.escudo === true, silver: count("prata"), foodDays: count("dias_comida"),
    infected: values.infeccionado === true, hungryDays: count("dias_fome"), dazed: values.zonzo === true,
    scrolls: texts(values.pergaminhos).map((name) => byName(SCROLLS, name)),
    specialties: texts(values.especialidades).map((name) => byName(SPECIALTIES, name)),
    origin: integer(values.origem) || null,
    items: [...texts(values.armas).map((text) => parseItem(text, true)), ...texts(values.equipamento).map((text) => parseItem(text, false))],
  };
}

/** Só os campos que as regras conhecem; quem chama junta com o resto da ficha. */
export function valuesFromCharacter(character: Character): Record<string, SheetValue> {
  return {
    classe: classById(character.classId)?.name ?? NO_CLASS,
    origem: character.origin ?? 0,
    ...character.abilities,
    pv_max: character.hpMax, pv_atual: character.hp, pressagios: character.omens, poderes_restantes: character.powersLeft,
    armadura_original: character.armorOriginal, armadura_atual: character.armorCurrent, escudo: character.shield,
    prata: character.silver, dias_comida: character.foodDays, dias_fome: character.hungryDays,
    infeccionado: character.infected, zonzo: character.dazed,
    pergaminhos: character.scrolls.map((id) => scrollById(id)?.name ?? id),
    especialidades: character.specialties.map((id) => SPECIALTIES.find((item) => item.id === id)?.name ?? id),
    armas: character.items.filter((item) => item.weapon).map(itemText),
    equipamento: character.items.filter((item) => !item.weapon).map(itemText),
  };
}

const plural = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** Texto do resultado de Caído, guardado na ficha para sobreviver à troca de tela. */
export function brokenText(result: BrokenResult): string {
  if (result.kind === "inconsciente") return `1: inconsciente por ${plural(result.turns, "turno", "turnos")}; volta com ${result.hpBack} PV.`;
  if (result.kind === "membro" || result.kind === "olho") return `2: perde um ${result.kind}; fora por ${plural(result.turns, "turno", "turnos")}, volta com ${result.hpBack} PV.`;
  if (result.kind === "hemorragia") return `3: hemorragia, morre em ${plural(result.hours, "hora", "horas")} sem tratamento; CD ${result.firstHourDc} na primeira hora, ${result.lastHourDc} na última.`;
  return "4: morte.";
}

/** O que a tela precisa do texto acima: se morreu e com quantos PV volta. */
export function readBroken(value: unknown): { text: string; dead: boolean; hpBack: number | null } | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const back = /volta com (\d+) PV/.exec(value);
  return { text: value, dead: /^4\b/.test(value.trim()), hpBack: back ? Number(back[1]) : null };
}

/** Caído em 0 PV; morto abaixo de 0 ou com 4 na tabela (p. 28). */
export function sheetHealth(values: SheetValues): "vivo" | "caido" | "morto" {
  const { hp } = characterFromValues(values);
  if (hp > 0) return "vivo";
  return hp < 0 || readBroken(values.caido)?.dead ? "morto" : "caido";
}
