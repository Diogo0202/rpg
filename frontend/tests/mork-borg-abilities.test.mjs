import test from "node:test";
import assert from "node:assert/strict";
import { ABILITY_IDS, ABILITY_LABELS, abilityFromTotal, rollAbilities } from "../../shared/rules/mork-borg/abilities.ts";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";

test("ordem e rótulos das habilidades", () => {
  assert.deepEqual([...ABILITY_IDS], ["agilidade", "presenca", "forca", "resistencia"]);
  assert.deepEqual(ABILITY_LABELS, { agilidade: "Agilidade", presenca: "Presença", forca: "Força", resistencia: "Resistência" });
});

test("conversão nos 14 limites do desenho", () => {
  const cases = [[1, -3], [4, -3], [5, -2], [6, -2], [7, -1], [8, -1], [9, 0], [12, 0], [13, 1], [14, 1], [15, 2], [16, 2], [17, 3], [20, 3]];
  for (const [total, value] of cases) assert.equal(abilityFromTotal(total), value, `total ${total}`);
});

test("total fora de 1 a 20 ou fracionado dá erro", () => {
  for (const total of [0, 21, -1, 4.5, NaN]) assert.throws(() => abilityFromTotal(total), /fora de 1 a 20/);
});

test("dados seguem ABILITY_IDS, uma habilidade por vez", () => {
  const dice = fixedDice([1, 1, 2, 2, 2, 3, 5, 4, 4, 6, 6, 5]);
  assert.deepEqual(rollAbilities(dice, null), { agilidade: -3, presenca: -1, forca: 1, resistencia: 3 });
  assert.deepEqual(dice.log.map(({ sides, label }) => `d${sides} ${label}`), [
    ...Array(3).fill("d6 Agilidade"), ...Array(3).fill("d6 Presença"),
    ...Array(3).fill("d6 Força"), ...Array(3).fill("d6 Resistência"),
  ]);
});

test("4d6 descarta o menor só nas duas escolhidas", () => {
  const dice = fixedDice([4, 4, 4, /* presença */ 1, 6, 6, 5, /* força */ 3, 3, 3, /* resistência */ 2, 2, 2, 1]);
  assert.deepEqual(rollAbilities(dice, null, ["resistencia", "presenca"]), { agilidade: 0, presenca: 3, forca: 0, resistencia: -2 });
  assert.equal(dice.log.length, 14);
});

test("bestOfFour com classe ou habilidade repetida dá erro antes de rolar", () => {
  const dice = fixedDice(Array(16).fill(3));
  assert.throws(() => rollAbilities(dice, "desertor", ["forca", "agilidade"]), /sem classe/);
  assert.throws(() => rollAbilities(dice, null, ["forca", "forca"]), /diferentes/);
  assert.equal(dice.log.length, 0);
});

test("extremos das classes", () => {
  // Escória: Força 3d6-2; 1,1,1 dá total 1.
  assert.equal(rollAbilities(fixedDice(Array(12).fill(1)), "escoria").forca, -3);
  // Desertor: Força 3d6+2; 6,6,6 dá total 20.
  assert.equal(rollAbilities(fixedDice(Array(12).fill(6)), "desertor").forca, 3);
});

test("ajuste de cada classe sobre um total 10", () => {
  // 10-2 = 8 (-1); 10-1 = 9 (0); 10+2 = 12 (0).
  const expected = {
    desertor: { agilidade: 0, presenca: 0, forca: 0, resistencia: 0 },
    escoria: { agilidade: 0, presenca: 0, forca: -1, resistencia: 0 },
    eremita: { agilidade: 0, presenca: 0, forca: -1, resistencia: 0 },
    realeza: { agilidade: 0, presenca: 0, forca: 0, resistencia: 0 },
    sacerdote: { agilidade: 0, presenca: 0, forca: -1, resistencia: 0 },
    herbalista: { agilidade: 0, presenca: 0, forca: -1, resistencia: 0 },
  };
  for (const [classId, abilities] of Object.entries(expected)) {
    assert.deepEqual(rollAbilities(fixedDice(Array(4).fill([3, 3, 4]).flat()), classId), abilities, classId);
  }
  // Total 11 mostra os bônus de +2 (13 = +1) e as penalidades de -1 (10 = 0).
  const eleven = () => fixedDice(Array(4).fill([4, 4, 3]).flat());
  assert.equal(rollAbilities(eleven(), "desertor").forca, 1);
  assert.equal(rollAbilities(eleven(), "eremita").presenca, 1);
  assert.equal(rollAbilities(eleven(), "sacerdote").presenca, 1);
  assert.equal(rollAbilities(eleven(), "herbalista").resistencia, 1);
});

/** Distribuição da Agilidade em todas as combinações de `count` d6, de -3 a +3. */
function distribution(count, bestOfFour) {
  const tally = [0, 0, 0, 0, 0, 0, 0];
  for (let n = 0; n < 6 ** count; n++) {
    const agility = Array.from({ length: count }, (_, i) => (Math.floor(n / 6 ** i) % 6) + 1);
    const rest = Array(bestOfFour ? 10 : 9).fill(1);
    tally[rollAbilities(fixedDice([...agility, ...rest]), null, bestOfFour).agilidade + 3]++;
  }
  return tally;
}

test("3d6: distribuição exata das 216 combinações", () => {
  assert.deepEqual(distribution(3), [4, 16, 36, 104, 36, 16, 4]);
});

test("4d6 sem o menor: distribuição exata das 1296 combinações", () => {
  assert.deepEqual(distribution(4, ["agilidade", "presenca"]), [5, 31, 100, 528, 332, 225, 75]);
});
