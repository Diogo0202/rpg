import assert from "node:assert/strict";
import test from "node:test";

import { MM_EFFECTS, MM_MODIFIERS } from "../../shared/rules/mm-power-data.ts";

const extras = MM_MODIFIERS.filter((modifier) => modifier.kind === "extra");
const flaws = MM_MODIFIERS.filter((modifier) => modifier.kind === "flaw");

test("contagens conferidas nas tabelas do livro", () => {
  // Tabela de efeitos sem Forma Alternativa; extras sem Efeito Alternativo; falhas sem Removível. Dois extras vêm da p. 127 (Variável).
  assert.deepEqual([MM_EFFECTS.length, extras.length, flaws.length], [60, 40, 21]);
});

test("nomes únicos por lista e por tipo", () => {
  for (const list of [MM_EFFECTS, extras, flaws]) assert.equal(new Set(list.map((item) => item.name)).size, list.length);
  for (const name of ["Efeito Alternativo", "Removível"]) assert.equal(MM_MODIFIERS.some((modifier) => modifier.name === name), false);
});

test("custos inteiros, páginas dentro da seção e um só modo de cobrança", () => {
  for (const effect of MM_EFFECTS) {
    // Base 0 é 1 PP por 2 graduações, o preço de perícia; só vale onde se aumenta uma característica.
    const minimum = ["Absorção de Energia", "Característica Aumentada"].includes(effect.name) ? 0 : 1;
    assert.ok(effect.costs.length && effect.costs.every((cost) => Number.isInteger(cost) && cost >= minimum), effect.name);
  }
  for (const modifier of MM_MODIFIERS) {
    assert.notEqual(Boolean(modifier.perRank), Boolean(modifier.flat), modifier.name);
    const values = modifier.perRank ?? modifier.flat;
    // Zero só existe nos extras que o livro marca como +0 ou 0 fixo.
    const minimum = modifier.kind === "extra" ? 0 : 1;
    assert.ok(values.length && values.every((value) => Number.isInteger(value) && value >= minimum), modifier.name);
    if (modifier.ranked) assert.ok(modifier.flat, modifier.name);
  }
  for (const item of [...MM_EFFECTS, ...MM_MODIFIERS]) assert.ok(item.page >= 93 && item.page <= 150, item.name);
});

test("custos de efeitos", () => {
  const expected = {
    "Aflição": [1], "Ambiente": [1, 2], "Armadilha": [3], "Aura de Energia": [4], "Camuflagem": [2],
    "Característica Aumentada": [1, 2, 0], "Comunicação": [4], "Controle da Sorte": [3], "Controle Mental": [4],
    "Cura": [2], "Dano": [1], "Duplicação": [3], "Ilusão": [1, 2, 3, 4, 5], "Imitar": [8], "Imortalidade": [2],
    "Intangibilidade": [5], "Invisibilidade": [4, 8], "Morfar": [5], "Movimento": [2], "Nulificar": [1],
    "Proteção": [1], "Raio": [2], "Rajada Mental": [4], "Sufocamento": [4], "Supervelocidade": [3],
    "Teleporte": [2], "Transformação": [2, 3, 4, 5], "Variável": [7], "Voo": [2],
  };
  for (const [name, costs] of Object.entries(expected)) assert.deepEqual(MM_EFFECTS.find((effect) => effect.name === name)?.costs, costs, name);
});

test("custos de extras e falhas", () => {
  const cost = (list, name) => {
    const found = list.find((modifier) => modifier.name === name);
    assert.ok(found, name);
    return found.perRank ? ["perRank", found.perRank] : [found.ranked ? "ranked" : "flat", found.flat];
  };
  assert.deepEqual(cost(extras, "Acurado"), ["ranked", [1]]);
  assert.deepEqual(cost(extras, "Área"), ["perRank", [1]]);
  assert.deepEqual(cost(extras, "Reação"), ["perRank", [1, 3]]);
  assert.deepEqual(cost(extras, "Sutil"), ["flat", [1, 2]]);
  assert.deepEqual(cost(extras, "Dimensional"), ["flat", [1, 2, 3]]);
  assert.deepEqual(cost(extras, "Sustentado"), ["perRank", [0]]);
  assert.deepEqual(cost(flaws, "Ativação"), ["flat", [1, 2]]);
  assert.deepEqual(cost(flaws, "Ação Aumentada"), ["perRank", [1, 2, 3]]);
  assert.deepEqual(cost(flaws, "Limitado"), ["perRank", [1]]);
  assert.deepEqual(cost(flaws, "Impreciso"), ["ranked", [1]]);
});

test("tetos de graduação fixados pelo livro", () => {
  const capped = Object.fromEntries(MM_EFFECTS.filter((effect) => effect.maxRank).map((effect) => [effect.name, effect.maxRank]));
  assert.deepEqual(capped, { "Intangibilidade": 4, "Invisibilidade": 1 });
});
