import assert from "node:assert/strict";
import test from "node:test";

import {
  acceptOpenFailures, attackModes, attackPlan, attackSkills, canSpendPv, damageAmount, healAmount, isOpenFailure,
  isShadowlordsSheet, shadowlordsDerived, sheetSpells, sheetWeapons, testModifier,
} from "../lib/shadowlords-rolls.ts";

const sheet = {
  sistema: "Shadowlords", forca: 16, agilidade: 13, saude: 12, inteligencia: 9, sabedoria: 18, personalidade: 10,
  pv_dado: 10, pv_xp: 1, pv_perdidos: 4, armadura_bonus: 2, escudo_bonus: 1, defesa_xp: 1, maldicao_inteligencia: -1,
  habilidades: ["Luta", "Arremesso", "Pontaria", "Ataque Duplo"], armas: ["Adaga", "arco curto", "Frigideira"], feiticos: ["Cura"],
};
const weapon = (name) => sheetWeapons({ armas: [name] }).weapons[0];

test("detecta o sistema pelo campo sistema", () => {
  assert.equal(isShadowlordsSheet(sheet), true);
  assert.equal(isShadowlordsSheet({ agilidade: 10, forca: 10 }), false);
  assert.equal(isShadowlordsSheet({ sistema: "Shadow of the Demon Lord" }), false);
});

test("reconhece a ficha criada pelo assistente, que não preenche o campo sistema", () => {
  const { sistema, ...wizard } = sheet;
  assert.equal(isShadowlordsSheet(wizard), true);
  assert.equal(isShadowlordsSheet({ ...wizard, sistema: "" }), true);
  assert.equal(isShadowlordsSheet({ ...wizard, sistema: "Outro sistema" }), false);
});

test("calcula modificadores, PV e Defesa pelas fórmulas do modelo", () => {
  const derived = shadowlordsDerived(sheet);
  assert.deepEqual(derived.mods, { forca: 2, agilidade: 1, saude: 0, inteligencia: -1, sabedoria: 2, personalidade: 0 });
  assert.deepEqual([derived.pvMax, derived.pvLost, derived.pv, derived.defense, derived.dead], [15, 4, 11, 15, false]);
  assert.equal(shadowlordsDerived({ ...sheet, pv_perdidos: 15 }).dead, true);
  assert.equal(shadowlordsDerived({ ...sheet, pv_perdidos: 17 }).pv, -2);
});

test("limita dano ao PV restante e cura ao PV perdido", () => {
  assert.equal(damageAmount(50, 11), 11);
  assert.equal(damageAmount(3, 11), 3);
  assert.equal(damageAmount(3, -2), 0);
  assert.equal(damageAmount(-3, 11), 0);
  assert.equal(damageAmount(Number.NaN, 11), 0);
  assert.equal(healAmount(9, 4), 4);
  assert.equal(healAmount(2, 4), 2);
  assert.equal(healAmount(2, 0), 0);
});

test("gasto de PV nunca leva a zero", () => {
  assert.equal(canSpendPv(4, 5), true);
  assert.equal(canSpendPv(5, 5), false);
  assert.equal(canSpendPv(6, 5), false);
  assert.equal(canSpendPv(0, 5), false);
});

test("cruza armas e feitiços da ficha com o catálogo", () => {
  const { weapons, unknown } = sheetWeapons(sheet);
  assert.deepEqual(weapons.map((item) => item.name), ["Adaga", "Arco Curto"]);
  assert.deepEqual(unknown, ["Frigideira"]);
  assert.deepEqual(sheetSpells(sheet).map((item) => [item.name, item.cost]), [["Cura", 2]]);
});

test("corpo a corpo soma Força no ataque e no dano", () => {
  assert.deepEqual(attackModes(weapon("Adaga")), ["melee", "thrown"]);
  const plan = attackPlan(sheet, weapon("Adaga"), "melee", { skill: "Luta" });
  assert.deepEqual([plan.attributeId, plan.modifier, plan.damage_modifier, plan.damage_dice, plan.skilled, plan.canDouble], ["forca", 2, 2, 1, true, true]);
});

test("à distância usa Agilidade sem modificador no dano", () => {
  assert.deepEqual(attackModes(weapon("Arco Curto")), ["ranged"]);
  const plan = attackPlan(sheet, weapon("Arco Curto"), "ranged", { skill: "Pontaria", strengthOnThrown: true });
  assert.deepEqual([plan.attributeId, plan.modifier, plan.damage_modifier, plan.damage_dice, plan.skilled], ["agilidade", 1, 0, 2, true]);
});

test("arremesso aceita Força no dano só por opção", () => {
  assert.equal(attackPlan(sheet, weapon("Adaga"), "thrown").damage_modifier, 0);
  assert.equal(attackPlan(sheet, weapon("Adaga"), "thrown", { strengthOnThrown: true }).damage_modifier, 2);
});

test("a habilidade precisa combinar com a arma e o modo", () => {
  assert.deepEqual(attackSkills(sheet, weapon("Adaga"), "melee"), ["Luta"]);
  assert.deepEqual(attackSkills(sheet, weapon("Adaga"), "thrown"), ["Arremesso"]);
  assert.deepEqual(attackSkills(sheet, weapon("Arco Curto"), "ranged"), ["Pontaria"]);
  assert.equal(attackPlan(sheet, weapon("Adaga"), "melee", { skill: "Pontaria" }).skilled, false);
  assert.equal(attackPlan({ ...sheet, habilidades: [] }, weapon("Adaga"), "melee", { skill: "Luta" }).skilled, false);
});

test("modificador enviado respeita os limites da API", () => {
  assert.equal(testModifier(14), 10);
  assert.equal(testModifier(-9), -6);
});

test("uma falha fica em aberto até pagar, aceitar ou rolar de novo", () => {
  assert.equal(isOpenFailure({ success: false }), true);
  assert.equal(isOpenFailure({ success: true }), false);
  assert.equal(isOpenFailure({ success: false, paid: 2 }), false);
  assert.equal(acceptOpenFailures([{ success: false }]).some(isOpenFailure), false);
});
