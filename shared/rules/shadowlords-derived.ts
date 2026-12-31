import { SHADOWLORDS_ATTRIBUTES } from "./shadowlords-creation-data.ts";

const number = (value: unknown, fallback = 0) => typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** As mesmas fórmulas do modelo: mod, PV máximo, PV atual e Defesa (p.20-23). */
export function shadowlordsDerived(values: Record<string, unknown>) {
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
