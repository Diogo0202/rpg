import { test } from "node:test";
import assert from "node:assert/strict";
import { CARRY_TABLE, GEAR_TABLE_A, GEAR_TABLE_B, rollStartingGear } from "../../shared/rules/mork-borg/starting-gear.ts";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";

const abilities = (presenca = 0) => Object.freeze({ agilidade: 0, presenca, forca: 0, resistencia: 0 });
const roll = (values, presenca = 0, illiterate = false) => {
  const dice = fixedDice(values);
  const result = rollStartingGear(dice, abilities(presenca), { illiterate });
  return { ...result, sides: dice.log.map((r) => r.sides) };
};
/** Itens sem o odre. Base fixa: d6=1 (nada), A=1 (corda), B=12 (tenda). */
const extra = (result) => result.items.slice(1);
const brief = (item) => [item.id, item.quantity, item.uses];

test("odre, d4 de comida e ordem d4, d6, d12, d12", () => {
  const result = roll([3, 1, 1, 12]);
  assert.equal(result.foodDays, 3);
  assert.deepEqual(brief(result.items[0]), ["odre", 1, 4]);
  assert.deepEqual(result.sides, [4, 6, 12, 12]);
  assert.deepEqual(result.items.map((i) => i.id), ["odre", "corda", "tenda"]);
  assert.deepEqual([result.scrolls, result.shield], [[], false]);
});

test("cada linha da d6", () => {
  const expected = [null, null, "mochila", "saco", "pequeno-vagao", "burro"];
  expected.forEach((id, index) => {
    const result = roll([1, index + 1, 1, 12]);
    assert.deepEqual(extra(result).map((i) => i.id), id ? [id, "corda", "tenda"] : ["corda", "tenda"]);
  });
  assert.deepEqual(CARRY_TABLE.map((r) => r.canPickAbove === true), [false, false, false, false, true, true]);
});

test("cada linha da d12 A, com Presença +2", () => {
  // [face, dados extras, lados extras, item [id, quantidade, usos] ou null, pergaminhos]
  const rows = [
    [1, [], [], ["corda", 1, undefined], []],
    [2, [], [], ["tocha", 6, undefined], []],
    [3, [], [], ["lamparina-a-oleo", 1, 8], []],
    [4, [], [], ["tira-de-magnesio", 1, undefined], []],
    [5, [7], [10], null, ["sujo-7"]],
    [6, [], [], ["agulha-afiada", 1, undefined], []],
    [7, [], [], ["caixa-de-remedios", 1, 6], []],
    [8, [], [], ["lima-e-gazuas", 1, undefined], []],
    [9, [], [], ["armadilha-de-urso", 1, undefined], []],
    [10, [], [], ["bomba", 1, undefined], []],
    [11, [3], [4], ["veneno-vermelho", 1, 3], []],
    [12, [], [], ["crucifixo-de-prata", 1, undefined], []],
  ];
  assert.equal(GEAR_TABLE_A.length, 12);
  for (const [face, values, sides, item, scrolls] of rows) {
    const result = roll([1, 1, face, ...values, 12], 2);
    assert.deepEqual(extra(result).map(brief), [...(item ? [item] : []), ["tenda", 1, undefined]], `A ${face}`);
    assert.deepEqual(result.sides, [4, 6, 12, ...sides, 12], `A ${face}`);
    assert.deepEqual(result.scrolls, scrolls);
  }
});

test("cada linha da d12 B", () => {
  const rows = [
    [1, [4], [4], ["elixir-de-vida", 1, 4], [], false],
    [2, [9], [10], null, ["sagrado-9"], false],
    [3, [], [], ["cao-pequeno", 1, undefined], [], false],
    [4, [3], [4], ["macaco", 3, undefined], [], false],
    [5, [], [], ["perfume-exotico", 1, undefined], [], false],
    [6, [], [], ["caixa-de-ferramentas", 1, undefined], [], false],
    [7, [], [], ["corrente-pesada", 1, undefined], [], false],
    [8, [], [], ["gancho-de-escalar", 1, undefined], [], false],
    [9, [], [], null, [], true],
    [10, [], [], ["pe-de-cabra", 1, undefined], [], false],
    [11, [], [], ["banha", 1, 5], [], false],
    [12, [], [], ["tenda", 1, undefined], [], false],
  ];
  assert.equal(GEAR_TABLE_B.length, 12);
  for (const [face, values, sides, item, scrolls, shield] of rows) {
    const result = roll([1, 1, 1, face, ...values]);
    assert.deepEqual(extra(result).map(brief), [["corda", 1, undefined], ...(item ? [item] : [])], `B ${face}`);
    assert.deepEqual(result.sides, [4, 6, 12, 12, ...sides], `B ${face}`);
    assert.deepEqual([result.scrolls, result.shield], [scrolls, shield], `B ${face}`);
  }
});

test("números da p. 19 e p. 25", () => {
  assert.equal(GEAR_TABLE_A[8].gear.check.dc, 14);
  assert.equal(GEAR_TABLE_A[10].gear.check.dc, 12);
  assert.equal(GEAR_TABLE_B[4].gear.price, 25);
  assert.equal(extra(roll([1, 1, 1, 10]))[1].weapon.damage.sides, 4);
  assert.match(GEAR_TABLE_B[6].name, /3 m/);
});

test("Presença + N nunca abaixo de 0", () => {
  assert.equal(extra(roll([1, 1, 2, 12], -3))[0].quantity, 1);
  assert.equal(extra(roll([1, 1, 2, 12], -6))[0].quantity, 0);
  assert.equal(extra(roll([1, 1, 7, 12], -5))[0].uses, 0);
});

test("analfabeto rerrola pergaminho na mesma tabela", () => {
  const result = roll([2, 1, 5, 5, 6, 2, 2, 9], 0, true);
  assert.deepEqual(extra(result).map((i) => i.id), ["agulha-afiada"]);
  assert.deepEqual([result.scrolls, result.shield], [[], true]);
  assert.deepEqual(result.sides, [4, 6, 12, 12, 12, 12, 12, 12]);
});

test("os dois pergaminhos, com dados logo após cada linha", () => {
  const result = roll([4, 3, 5, 10, 2, 1]);
  assert.deepEqual(result.scrolls, ["sujo-10", "sagrado-1"]);
  assert.deepEqual(result.sides, [4, 6, 12, 10, 12, 10]);
});

test("o resultado não compartilha objetos com as tabelas", () => {
  const first = roll([1, 1, 1, 10]);
  first.items[0].quantity = 9;
  first.items[2].weapon.damage.sides = 20;
  const second = roll([1, 1, 1, 10]);
  assert.equal(second.items[0].quantity, 1);
  assert.equal(second.items[2].weapon.damage.sides, 4);
});
