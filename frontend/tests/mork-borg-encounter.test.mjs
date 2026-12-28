import { test } from "node:test";
import assert from "node:assert/strict";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";
import { rollMorale, rollReaction } from "../../shared/rules/mork-borg/encounter.ts";

test("as 11 somas da reação (p. 31)", () => {
  const cases = [
    [1, 1, 2, "matar"],
    [1, 2, 3, "matar"],
    [2, 2, 4, "irritado"],
    [2, 3, 5, "irritado"],
    [3, 3, 6, "irritado"],
    [3, 4, 7, "indiferente"],
    [4, 4, 8, "indiferente"],
    [4, 5, 9, "quase-amigavel"],
    [5, 5, 10, "quase-amigavel"],
    [5, 6, 11, "prestativo"],
    [6, 6, 12, "prestativo"],
  ];
  for (const [first, second, total, kind] of cases) assert.deepEqual(rollReaction(fixedDice([first, second])), { total, kind });
});

test("total igual à moral não quebra nem rola o d6", () => {
  const dice = fixedDice([3, 4]);
  assert.deepEqual(rollMorale(dice, 7), { total: 7, broken: false, outcome: null });
  assert.equal(dice.log.length, 2);
});

test("total acima da moral quebra: 1 a 3 foge, 4 a 6 se rende", () => {
  for (const [die, outcome] of [[1, "foge"], [3, "foge"], [4, "rende"], [6, "rende"]]) {
    assert.deepEqual(rollMorale(fixedDice([4, 4, die]), 7), { total: 8, broken: true, outcome });
  }
});

test("moral nos extremos", () => {
  assert.deepEqual(rollMorale(fixedDice([6, 6]), 12), { total: 12, broken: false, outcome: null });
  assert.deepEqual(rollMorale(fixedDice([1, 1]), 2), { total: 2, broken: false, outcome: null });
  assert.deepEqual(rollMorale(fixedDice([1, 2, 5]), 2), { total: 3, broken: true, outcome: "rende" });
});

test("moral fora de 2 a 12 ou quebrada dá erro sem rolar", () => {
  for (const morale of [1, 13, 7.5, Number.NaN]) {
    const dice = fixedDice([1, 1]);
    assert.throws(() => rollMorale(dice, morale), /moral/);
    assert.equal(dice.log.length, 0);
  }
});
