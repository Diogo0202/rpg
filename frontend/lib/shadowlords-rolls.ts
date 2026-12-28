// Decisões do rolador de Shadowlords: PV, plano de ataque e gasto de PV. Funções puras, sem rede.
import { SHADOWLORDS_SPELLS, SHADOWLORDS_WEAPONS, type ShadowlordsSpell, type ShadowlordsWeapon } from "../../shared/rules/shadowlords-catalog.ts";
import { SHADOWLORDS_ATTRIBUTES } from "../../shared/rules/shadowlords-creation-data.ts";

export const SHADOWLORDS_SYSTEM = "Shadowlords";
export const DOUBLE_ATTACK = "Ataque Duplo";
export const SPELL_ATTRIBUTES = ["inteligencia", "sabedoria", "personalidade"];

type Values = Record<string, unknown>;

export function isShadowlordsSheet(values: Values): boolean {
  return values.sistema === SHADOWLORDS_SYSTEM;
}

const number = (value: unknown, fallback = 0) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const texts = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : [];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/** As mesmas fórmulas do modelo: mod, PV máximo, PV atual e Defesa (p.20-23). */
export function shadowlordsDerived(values: Values) {
  const mods: Record<string, number> = {};
  for (const [id] of SHADOWLORDS_ATTRIBUTES) {
    const score = number(values[id], 9);
    mods[id] = Math.floor(score / 13) + Math.floor(score / 16) + number(values[`mod_xp_${id}`]) + number(values[`maldicao_${id}`]);
  }
  const pvMax = number(values.pv_dado) + number(values.pv_xp) + Object.values(mods).reduce((sum, value) => sum + value, 0);
  const pvLost = number(values.pv_perdidos);
  const pv = pvMax - pvLost;
  const defense = 10 + mods.agilidade + number(values.armadura_bonus) + number(values.escudo_bonus) + number(values.defesa_xp);
  return { mods, pvMax, pvLost, pv, defense, dead: pv <= 0 };
}

export const skillsOf = (values: Values) => texts(values.habilidades);

/** Dano nunca passa do PV restante; cura nunca passa do PV perdido. Zero significa nada a enviar. */
export function damageAmount(requested: number, pv: number): number {
  return Math.max(0, Math.min(Math.trunc(requested) || 0, pv));
}
export function healAmount(requested: number, pvLost: number): number {
  return Math.max(0, Math.min(Math.trunc(requested) || 0, pvLost));
}

/** Gasto de PV (falha ou feitiço): PV zero mata, então o custo precisa ser menor que o PV atual. */
export function canSpendPv(cost: number, pv: number): boolean {
  return cost > 0 && cost < pv;
}

export function testModifier(value: number): number {
  return clamp(value, -6, 10);
}

export function sheetWeapons(values: Values): { weapons: ShadowlordsWeapon[]; unknown: string[] } {
  const weapons: ShadowlordsWeapon[] = [];
  const unknown: string[] = [];
  for (const name of texts(values.armas)) {
    const found = SHADOWLORDS_WEAPONS.find((weapon) => plain(weapon.name) === plain(name));
    if (!found) unknown.push(name);
    else if (!weapons.includes(found)) weapons.push(found);
  }
  return { weapons, unknown };
}

export function sheetSpells(values: Values): ShadowlordsSpell[] {
  const names = new Set(texts(values.feiticos).map(plain));
  return SHADOWLORDS_SPELLS.filter((spell) => names.has(plain(spell.name)));
}

export type AttackMode = "melee" | "ranged" | "thrown";

export function attackModes(weapon: ShadowlordsWeapon): AttackMode[] {
  if (weapon.ranged) return ["ranged"];
  if (!weapon.skills.includes("Arremesso")) return ["melee"];
  return weapon.skills.length > 1 ? ["melee", "thrown"] : ["thrown"];
}

/** Habilidades da ficha que valem +1 com esta arma neste modo (p.48-51). */
export function attackSkills(values: Values, weapon: ShadowlordsWeapon, mode: AttackMode): string[] {
  const fitting = mode === "thrown" ? ["Arremesso"] : weapon.skills.filter((skill) => mode === "ranged" || skill !== "Arremesso");
  return skillsOf(values).filter((skill) => fitting.includes(skill));
}

/** Corpo a corpo usa Força no ataque e no dano; à distância usa Agilidade sem somar ao dano (p.41). */
export function attackPlan(values: Values, weapon: ShadowlordsWeapon, mode: AttackMode, options: { skill?: string; strengthOnThrown?: boolean } = {}) {
  const { mods } = shadowlordsDerived(values);
  const attributeId = mode === "melee" ? "forca" : "agilidade";
  const strength = mode === "melee" || (mode === "thrown" && options.strengthOnThrown === true);
  return {
    attributeId,
    modifier: testModifier(mods[attributeId]),
    skilled: attackSkills(values, weapon, mode).includes(options.skill ?? ""),
    damage_dice: weapon.dice,
    damage_modifier: strength ? testModifier(mods.forca) : 0,
    canDouble: skillsOf(values).includes(DOUBLE_ATTACK),
  };
}

/** Uma falha fica em aberto (pagar PV ou aceitar) até a próxima rolagem. */
export type OpenState = { success: boolean; paid?: number; accepted?: boolean };
export function isOpenFailure(entry: OpenState): boolean {
  return !entry.success && entry.paid === undefined && !entry.accepted;
}
export function acceptOpenFailures<T extends { accepted?: boolean }>(entries: T[]): T[] {
  return entries.map((entry) => ({ ...entry, accepted: true }));
}
