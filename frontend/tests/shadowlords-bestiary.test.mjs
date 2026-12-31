import assert from "node:assert/strict";
import { test } from "node:test";
import { SHADOWLORDS_BESTIARY } from "../../shared/rules/shadowlords-bestiary.ts";

const find = (name) => SHADOWLORDS_BESTIARY.find((creature) => creature.name === name);
const attacks = (creature) => creature.attacks.map((a) => `${a.count ?? 1}x ${a.name} ${a.damage}`);

test("um bloco para cada ocorrência de 'Defesa NN' nas p. 64 a 74", () => {
  // Contagem por página no texto do manual.
  const perPage = { 64: 1, 65: 10, 66: 5, 67: 2, 68: 1, 69: 4, 70: 4, 71: 4, 72: 8, 73: 2, 74: 1 };
  assert.equal(SHADOWLORDS_BESTIARY.length, 42);
  for (const [page, count] of Object.entries(perPage)) {
    assert.equal(SHADOWLORDS_BESTIARY.filter((c) => c.page === Number(page)).length, count, `p. ${page}`);
  }
  assert.equal(new Set(SHADOWLORDS_BESTIARY.map((c) => c.name)).size, 42);
});

test("valores dentro do que o manual usa", () => {
  for (const c of SHADOWLORDS_BESTIARY) {
    assert.ok(c.defense >= 11 && c.defense <= 15, c.name);
    assert.ok(c.hitPoints >= 4 && c.hitPoints <= 78, c.name);
    assert.ok(c.attacks.length > 0 && c.category, c.name);
    for (const a of c.attacks) assert.match(a.damage, /^([123]d6|Arma( \+[123])?|Especial)$/, c.name);
  }
});

test("amostra de 10 criaturas conferida no texto", () => {
  const sample = [
    ["Aberração Aracnoide", 13, 24, ["2x Garras 1d6", "1x Mordida 2d6"]],
    ["Lagarto Gigante", 14, 48, ["1x Mordida 3d6"]],
    ["Galgur", 15, 48, ["1x Arma Arma +3"]],
    ["Espírito Demoníaco", 15, 36, ["1x Toque Calcinante 3d6"]],
    ["Fera Ciclópica", 15, 24, ["1x Mordida 2d6", "2x Garras 1d6"]],
    ["Grime", 11, 6, ["1x Arma Arma"]],
    ["Reptiliano", 14, 18, ["2x Garras 1d6"]],
    ["Zozar", 15, 78, ["2x Garras 2d6", "1x Mordida 3d6", "1x Baforada de Fogo 3d6"]],
    ["Cadáver Decrépito", 11, 4, ["1x Arma Arma"]],
    ["Verme Branco", 12, 24, ["1x Mordida 2d6", "1x Esguicho Especial"]],
  ];
  for (const [name, defense, hitPoints, expected] of sample) {
    const c = find(name);
    assert.ok(c, name);
    assert.deepEqual([c.defense, c.hitPoints, attacks(c)], [defense, hitPoints, expected], name);
  }
  assert.match(find("Serpente Gigante").special, /Veneno: morte em 1d6 horas/);
});
