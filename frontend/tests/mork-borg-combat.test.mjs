import test from "node:test";
import assert from "node:assert/strict";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";
import {
  armorReduction, cancelDefenseFumble, dropArmor, healthState, maximizeDamage, omenReducesDamage, repairArmor, rollAttack, rollBroken,
  rollDefense, rollInitiative, rollOwnInitiative, sacrificeShield,
} from "../../shared/rules/mork-borg/combat.ts";

function hero(over = {}) {
  return Object.freeze({
    name: "Teste", classId: null,
    abilities: Object.freeze({ agilidade: 0, presenca: -1, forca: 2, resistencia: 0 }),
    hpMax: 8, hp: 8, omens: 0, powersLeft: 0, armorOriginal: 0, armorCurrent: 0, shield: false,
    silver: 100, foodDays: 1, infected: false, hungryDays: 0, dazed: false,
    scrolls: Object.freeze([]), specialties: Object.freeze([]), origin: null, items: Object.freeze([]),
    ...over,
  });
}
const sword = { id: "espada", name: "Espada", page: 25, damage: { count: 1, sides: 6 }, attack: "corpo", hands: 1, price: 30 };
const bow = { id: "arco", name: "Arco", page: 25, damage: { count: 1, sides: 6 }, attack: "distancia", hands: 2, price: 25 };
const scimitar = { ...sword, fixedDc: { attack: 10 } };
const d6 = { count: 1, sides: 6 };
const sides = (dice) => dice.log.map((roll) => roll.sides);

test("estado de saúde nos limites", () => {
  assert.equal(healthState(1), "vivo");
  assert.equal(healthState(0), "caido");
  assert.equal(healthState(-1), "morto");
});

test("corpo a corpo soma Força e rola o dano da arma", () => {
  const dice = fixedDice([10, 4]);
  const out = rollAttack(dice, hero(), sword);
  assert.equal(out.check.kind, "corpo");
  assert.equal(out.check.total, 12);
  assert.equal(out.check.success, true);
  assert.deepEqual([out.damage, out.targetArmorDrops, out.weaponBreaks], [4, false, false]);
  assert.deepEqual(sides(dice), [20, 6]);
});

test("à distância soma Presença; erro não rola dano", () => {
  const dice = fixedDice([12]);
  const out = rollAttack(dice, hero(), bow);
  assert.equal(out.check.kind, "distancia");
  assert.equal(out.check.total, 11);
  assert.deepEqual([out.damage, out.targetArmorDrops, out.weaponBreaks], [0, false, false]);
  assert.deepEqual(sides(dice), [20]);
});

test("Crítico dobra o dano e derruba a armadura do alvo", () => {
  const out = rollAttack(fixedDice([20, 5]), hero(), sword);
  assert.deepEqual([out.damage, out.targetArmorDrops, out.weaponBreaks], [10, true, false]);
});

test("Vexame quebra a arma", () => {
  const out = rollAttack(fixedDice([1]), hero(), sword);
  assert.deepEqual([out.damage, out.targetArmorDrops, out.weaponBreaks], [0, false, true]);
});

test("CD fixa da arma entra como base; a do mestre vence", () => {
  const fixed = rollAttack(fixedDice([8, 3]), hero(), scimitar);
  assert.equal(fixed.check.dc.total, 10);
  assert.equal(fixed.damage, 3);
  const gm = rollAttack(fixedDice([8]), hero(), scimitar, { baseDc: 14 });
  assert.equal(gm.check.dc.total, 14);
  assert.equal(gm.damage, 0);
});

test("defesa bem-sucedida não rola dano e mantém o escudo", () => {
  const dice = fixedDice([12]);
  const out = rollDefense(dice, hero({ shield: true }), d6, { breakShield: true });
  assert.equal(out.check.success, true);
  assert.equal(out.damageTaken, 0);
  assert.deepEqual(out.reduction, { armor: 0, shield: 0 });
  assert.equal(out.extraAttack, false);
  assert.equal(out.character.shield, true);
  assert.equal(out.character.hp, 8);
  assert.deepEqual(sides(dice), [20]);
});

test("CD de defesa informada por quem chama", () => {
  const out = rollDefense(fixedDice([10]), hero(), d6, { baseDc: 10 });
  assert.equal(out.check.dc.total, 10);
  assert.equal(out.check.success, true);
});

test("Crítico na defesa dá um ataque extra", () => {
  const out = rollDefense(fixedDice([20]), hero(), d6);
  assert.equal(out.extraAttack, true);
  assert.equal(out.damageTaken, 0);
});

test("falha sem armadura nem escudo toma o dano inteiro, sem mudar o original", () => {
  const before = hero();
  const dice = fixedDice([5, 4]);
  const out = rollDefense(dice, before, d6);
  assert.equal(out.damageTaken, 4);
  assert.equal(out.character.hp, 4);
  assert.notEqual(out.character, before);
  assert.equal(before.hp, 8);
  assert.deepEqual(sides(dice), [20, 6]);
});

test("armadura e escudo reduzem, na ordem d20, dano, armadura", () => {
  const dice = fixedDice([2, 6, 3]);
  const out = rollDefense(dice, hero({ armorOriginal: 2, armorCurrent: 2, shield: true }), d6);
  assert.deepEqual(out.reduction, { armor: 3, shield: 1 });
  assert.equal(out.damageTaken, 2);
  assert.equal(out.character.hp, 6);
  assert.equal(out.character.shield, true);
  assert.equal(out.character.armorCurrent, 2);
  assert.deepEqual(sides(dice), [20, 6, 4]);
});

test("redução maior que o dano não cura", () => {
  const out = rollDefense(fixedDice([2, 1, 6]), hero({ armorOriginal: 3, armorCurrent: 3, shield: true }), d6);
  assert.equal(out.damageTaken, 0);
  assert.equal(out.character.hp, 8);
});

test("PV vai a 0 e a negativo", () => {
  const down = rollDefense(fixedDice([2, 3]), hero({ hp: 3 }), d6);
  assert.equal(down.character.hp, 0);
  assert.equal(healthState(down.character.hp), "caido");
  const dead = rollDefense(fixedDice([2, 5]), hero({ hp: 3 }), d6);
  assert.equal(dead.character.hp, -2);
  assert.equal(healthState(dead.character.hp), "morto");
});

test("Vexame dobra antes da redução e baixa a armadura depois do dano", () => {
  const before = hero({ armorOriginal: 2, armorCurrent: 2 });
  const dice = fixedDice([1, 3, 4]);
  const out = rollDefense(dice, before, d6);
  assert.equal(out.damageTaken, 2); // 3×2 − 4
  assert.equal(out.character.hp, 6);
  assert.equal(out.character.armorCurrent, 1);
  assert.equal(out.character.armorOriginal, 2);
  assert.equal(before.armorCurrent, 2);
  assert.deepEqual(sides(dice), [20, 6, 4]);
});

test("quebrar o escudo ignora o dano sem rolar dano nem armadura", () => {
  const before = hero({ armorOriginal: 2, armorCurrent: 2, shield: true });
  const dice = fixedDice([2]);
  const out = rollDefense(dice, before, d6, { breakShield: true });
  assert.equal(out.damageTaken, 0);
  assert.deepEqual(out.reduction, { armor: 0, shield: 0 });
  assert.equal(out.character.shield, false);
  assert.equal(out.character.hp, 8);
  assert.equal(out.character.armorCurrent, 2);
  assert.equal(before.shield, true);
  assert.deepEqual(sides(dice), [20]);
});

test("quebrar o escudo no Vexame ainda baixa a armadura", () => {
  const out = rollDefense(fixedDice([1]), hero({ armorOriginal: 2, armorCurrent: 2, shield: true }), d6, { breakShield: true });
  assert.equal(out.damageTaken, 0);
  assert.equal(out.character.shield, false);
  assert.equal(out.character.armorCurrent, 1);
});

test("pedir para quebrar um escudo que não existe toma o dano normal", () => {
  const out = rollDefense(fixedDice([2, 4]), hero(), d6, { breakShield: true });
  assert.equal(out.damageTaken, 4);
});

test("dropArmor desce um grau até 0 e mantém o original", () => {
  const before = hero({ armorOriginal: 1, armorCurrent: 1 });
  const once = dropArmor(before);
  assert.deepEqual([once.armorCurrent, once.armorOriginal], [0, 1]);
  assert.equal(dropArmor(once).armorCurrent, 0);
  assert.equal(before.armorCurrent, 1);
});

test("reparo cobra por grau e respeita o teto", () => {
  const before = hero({ armorOriginal: 3, armorCurrent: 1, silver: 65 });
  const first = repairArmor(before);
  assert.deepEqual([first.cost, first.character.armorCurrent, first.character.silver], [25, 2, 40]);
  const second = repairArmor(first.character);
  assert.deepEqual([second.cost, second.character.armorCurrent, second.character.silver], [40, 3, 0]);
  assert.equal(repairArmor(second.character), null);
  assert.deepEqual([before.armorCurrent, before.silver], [1, 65]);
});

test("reparo recusado: ruína, prata curta ou grau original", () => {
  assert.equal(repairArmor(hero({ armorOriginal: 2, armorCurrent: 0 })), null);
  assert.equal(repairArmor(hero({ armorOriginal: 2, armorCurrent: 1, silver: 24 })), null);
  assert.equal(repairArmor(hero({ armorOriginal: 3, armorCurrent: 2, silver: 39 })), null);
  assert.equal(repairArmor(hero({ armorOriginal: 1, armorCurrent: 1 })), null);
});

test("dado da armadura por grau", () => {
  const dice = fixedDice([2, 4, 6]);
  assert.deepEqual([0, 1, 2, 3].map((tier) => armorReduction(dice, tier)), [0, 2, 4, 6]);
  assert.deepEqual(sides(dice), [2, 4, 6]);
});

test("iniciativa do grupo e individual", () => {
  assert.equal(rollInitiative(fixedDice([1])), "inimigos");
  assert.equal(rollInitiative(fixedDice([3])), "inimigos");
  assert.equal(rollInitiative(fixedDice([4])), "grupo");
  assert.equal(rollInitiative(fixedDice([6])), "grupo");
  const slow = hero({ abilities: { agilidade: -3, presenca: 0, forca: 0, resistencia: 0 } });
  assert.equal(rollOwnInitiative(fixedDice([2]), slow), -1);
});

test("tabela de Caído, com a ordem dos dados", () => {
  const cases = [
    [[1, 3, 2], { die: 1, kind: "inconsciente", turns: 3, hpBack: 2 }, [4, 4, 4]],
    [[2, 5, 4, 1], { die: 2, kind: "membro", turns: 4, hpBack: 1 }, [4, 6, 4, 4]],
    [[2, 1, 2, 3], { die: 2, kind: "membro", turns: 2, hpBack: 3 }, [4, 6, 4, 4]],
    [[2, 6, 1, 4], { die: 2, kind: "olho", turns: 1, hpBack: 4 }, [4, 6, 4, 4]],
    [[3, 2], { die: 3, kind: "hemorragia", hours: 2, firstHourDc: 16, lastHourDc: 18 }, [4, 2]],
    [[4], { die: 4, kind: "morte" }, [4]],
  ];
  for (const [values, expected, expectedSides] of cases) {
    const dice = fixedDice(values);
    assert.deepEqual(rollBroken(dice), expected);
    assert.deepEqual(sides(dice), expectedSides);
  }
});

test("escudo sacrificado depois do golpe devolve o PV e some", () => {
  const before = hero({ shield: true });
  const hit = rollDefense(fixedDice([5, 6]), before, d6);
  assert.deepEqual([hit.damageTaken, hit.character.hp], [5, 3]);
  const saved = sacrificeShield(hit);
  assert.deepEqual([saved.damageTaken, saved.character.hp, saved.character.shield], [0, 8, false]);
  assert.equal(sacrificeShield(saved), null);
  assert.equal(before.shield, true);
});

test("presságio reduz d6 do dano e nunca cura além do golpe", () => {
  const hit = rollDefense(fixedDice([5, 4]), hero({ omens: 1 }), d6);
  const spared = omenReducesDamage(fixedDice([6]), hit);
  assert.deepEqual([spared.damageTaken, spared.character.hp, spared.character.omens], [0, 8, 0]);
  assert.equal(omenReducesDamage(fixedDice([6]), spared), null);
});

test("presságio de dano máximo vale só para acerto e dobra no Crítico", () => {
  assert.equal(maximizeDamage(rollAttack(fixedDice([15, 1]), hero(), sword), sword).damage, 6);
  assert.equal(maximizeDamage(rollAttack(fixedDice([20, 1]), hero(), sword), sword).damage, 12);
  assert.equal(maximizeDamage(rollAttack(fixedDice([2]), hero(), sword), sword).damage, 0);
});

test("presságio anula o Vexame da defesa: dano simples e armadura inteira", () => {
  const before = hero({ omens: 1, armorOriginal: 2, armorCurrent: 2 });
  const hit = rollDefense(fixedDice([1, 5, 2]), before, d6);
  assert.deepEqual([hit.damageTaken, hit.character.hp, hit.character.armorCurrent], [8, 0, 1]);
  const saved = cancelDefenseFumble(hit, before, 5);
  assert.deepEqual([saved.damageTaken, saved.character.hp, saved.character.armorCurrent, saved.character.omens], [3, 5, 2, 0]);
  assert.equal(cancelDefenseFumble(saved, before, 5), null);
});
