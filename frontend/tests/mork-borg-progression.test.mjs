import test from "node:test";
import assert from "node:assert/strict";

import { classById, specialtyById } from "../../shared/rules/mork-borg/classes.ts";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";
import { advance, advanceAbility, rerollScumSpecialties } from "../../shared/rules/mork-borg/progression.ts";
import { scrollById } from "../../shared/rules/mork-borg/scrolls.ts";

const hero = (extra = {}) => ({
  name: "Teste", classId: null,
  abilities: { agilidade: -3, presenca: 1, forca: 6, resistencia: 2 },
  hpMax: 8, hp: 3, omens: 1, powersLeft: 0, armorOriginal: 0, armorCurrent: 0, shield: false,
  silver: 10, foodDays: 1, infected: false, hungryDays: 0, dazed: false,
  scrolls: [], specialties: [], origin: null, items: [],
  ...extra,
});
// 6d10 = 6 (abaixo do PV 8), achado, dados do achado, quatro habilidades.
const low = [1, 1, 1, 1, 1, 1];
const skills = [1, 1, 6, 1];

test("advanceAbility: 10 valores por 6 dados (p. 33)", () => {
  const table = {
    "-3": [-3, -2, -2, -2, -2, -2],
    "-2": [-3, -1, -1, -1, -1, -1],
    "-1": [-2, 0, 0, 0, 0, 0],
    0: [-1, 1, 1, 1, 1, 1],
    1: [0, 2, 2, 2, 2, 2],
    2: [1, 3, 3, 3, 3, 3],
    3: [2, 2, 4, 4, 4, 4],
    4: [3, 3, 3, 5, 5, 5],
    5: [4, 4, 4, 4, 6, 6],
    6: [5, 5, 5, 5, 5, 6],
  };
  assert.equal(Object.keys(table).length, 10);
  for (const [value, row] of Object.entries(table)) {
    row.forEach((expected, index) => {
      assert.equal(advanceAbility(Number(value), index + 1), expected, `${value} com ${index + 1}`);
    });
  }
});

test("PV máximo sobe em d6 quando 6d10 iguala ou supera; o atual fica", () => {
  // Soma 8 = hpMax 8.
  const equal = advance(fixedDice([3, 1, 1, 1, 1, 1, 5, 1, ...skills]), hero());
  assert.deepEqual(equal.hp, { rolled: 8, increased: 5 });
  assert.equal(equal.character.hpMax, 13);
  assert.equal(equal.character.hp, 3);

  // Soma 7 < 8: nenhum d6 de PV.
  const dice = fixedDice([2, 1, 1, 1, 1, 1, 1, ...skills]);
  const below = advance(dice, hero());
  assert.deepEqual(below.hp, { rolled: 7, increased: 0 });
  assert.equal(below.character.hpMax, 8);
  assert.deepEqual(dice.log.map((r) => r.sides), [10, 10, 10, 10, 10, 10, 6, 6, 6, 6, 6]);
});

test("habilidades na ordem agilidade, presença, força, resistência; sem alterar o original", () => {
  const original = hero();
  const result = advance(fixedDice([...low, 1, ...skills]), original);
  assert.deepEqual(result.abilities, {
    agilidade: { die: 1, before: -3, after: -3 },
    presenca: { die: 1, before: 1, after: 0 },
    forca: { die: 6, before: 6, after: 6 },
    resistencia: { die: 1, before: 2, after: 1 },
  });
  assert.deepEqual(result.character.abilities, { agilidade: -3, presenca: 0, forca: 6, resistencia: 1 });
  assert.deepEqual(original, hero());
});

test("achados 1 a 3 não rendem nada", () => {
  for (const die of [1, 2, 3]) {
    const result = advance(fixedDice([...low, die, ...skills]), hero());
    assert.deepEqual(result.loot, { die, kind: "nada", silver: 0, scrollId: null });
    assert.equal(result.character.silver, 10);
    assert.deepEqual(result.character.scrolls, []);
  }
});

test("achado 4 rende 3d10 de prata", () => {
  const result = advance(fixedDice([...low, 4, 10, 7, 2, ...skills]), hero());
  assert.deepEqual(result.loot, { die: 4, kind: "prata", silver: 19, scrollId: null });
  assert.equal(result.character.silver, 29);
});

test("achados 5 e 6 dão pergaminho sujo e sagrado, também ao analfabeto", () => {
  for (const [die, kind] of [[5, "sujo"], [6, "sagrado"]]) {
    const original = hero({ classId: "desertor", scrolls: ["antigo"] });
    const result = advance(fixedDice([...low, die, 10, ...skills]), original);
    assert.equal(result.loot.kind, kind);
    assert.equal(result.loot.silver, 0);
    const scroll = scrollById(result.loot.scrollId);
    assert.equal(scroll.kind, kind);
    assert.equal(scroll.number, 10);
    assert.deepEqual(result.character.scrolls, ["antigo", result.loot.scrollId]);
    assert.deepEqual(original.scrolls, ["antigo"]);
  }
});

const special = (number) => classById("escoria").specialties.find((s) => s.number === number).id;
const numbers = (character) => character.specialties.map((id) => specialtyById(id).number);
const scum = (...list) => hero({ classId: "escoria", specialties: list.map(special) });

test("Escória, primeira melhoria: outra especialidade, repetindo o d6 igual (p. 48)", () => {
  const original = scum(2);
  const dice = fixedDice([2, 2, 5]);
  const result = rerollScumSpecialties(dice, original, "primeira");
  assert.deepEqual(numbers(result), [2, 5]);
  assert.equal(dice.log.length, 3);
  assert.deepEqual(numbers(original), [2]);
});

test("Escória, depois: troca uma ou as duas, sem repetir as que tinha", () => {
  const original = scum(2, 5);
  assert.deepEqual(numbers(rerollScumSpecialties(fixedDice([5, 2, 6]), original, { replace: [special(5)] })), [2, 6]);
  const both = rerollScumSpecialties(fixedDice([1, 1, 3]), original, { replace: [special(2), special(5)] });
  assert.deepEqual(numbers(both), [1, 3]);
  assert.deepEqual(numbers(original), [2, 5]);
});

test("Escória: erros claros", () => {
  const dice = fixedDice([]);
  assert.throws(() => rerollScumSpecialties(dice, hero({ classId: "eremita" }), "primeira"), /só a Escória/);
  assert.throws(() => rerollScumSpecialties(dice, hero(), "primeira"), /só a Escória/);
  assert.throws(() => rerollScumSpecialties(dice, scum(1, 2), "primeira"), /já deu/);
  assert.throws(() => rerollScumSpecialties(dice, scum(1, 2), { replace: [] }), /uma ou duas/);
  assert.throws(() => rerollScumSpecialties(dice, scum(1, 2), { replace: [special(1), special(1)] }), /uma ou duas/);
  assert.throws(() => rerollScumSpecialties(dice, scum(1, 2), { replace: [special(3)] }), /não tem/);
});
