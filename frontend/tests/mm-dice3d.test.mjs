import assert from "node:assert/strict";
import { test } from "node:test";
import { mmDice } from "../../shared/dice3d/mutantes-malfeitores.ts";
import { equation, mmResult } from "../../shared/dice3d/result.ts";
import { landedValue, simulateThrow } from "../../shared/dice3d/simulate.ts";
import { DEFAULT_DICE_STYLE, diceStyleFor } from "../../shared/dice3d/styles.ts";
import { resolveAttack, resolveCheck, resolveResistance } from "../../shared/rules/mm-rolls.ts";
import { MM_SYSTEM_KEY } from "../../shared/rules/mm-types.ts";

test("a bandeja joga o d20 sorteado, antes do +10 heroico", () => {
  const result = resolveCheck({ bonus: 8, dc: 20, hero_point: true }, 4);
  assert.deepEqual(mmDice(result), [{ kind: "d20", value: 4, role: "main" }]);
  assert.equal(landedValue(simulateThrow(mmDice(result), 7).tracks[0]), 4);
});

test("rotina não joga dado, em teste e em ataque", () => {
  assert.deepEqual(mmDice(resolveCheck({ bonus: 5, dc: 10, routine: true }, 17)), []);
  assert.deepEqual(mmDice(resolveAttack({ bonus: 5, defense: 15, rank: 6, effect: "damage", routine: true }, 17)), []);
  assert.equal(equation(mmResult(resolveCheck({ bonus: 5, dc: 10, routine: true }, 17))), "10 + 5 = 15");
});

test("a soma do teste mostra ponto heroico, bônus e circunstância", () => {
  const shown = mmResult(resolveCheck({ bonus: 8, dc: 20, circumstance: -2, hero_point: true }, 4));
  assert.deepEqual(shown.parts, [
    { label: "d20", value: 4 }, { label: "Ponto heroico", value: 10 }, { label: "Bônus", value: 8 }, { label: "Circunstância", value: -2 },
  ]);
  assert.equal(shown.total, 20);
  assert.deepEqual(shown.against, { label: "CD", value: 20 });
  assert.equal(shown.tone, "success");
});

test("ataque crítico traz a defesa do alvo e a CD do salvamento já com o +5", () => {
  const shown = mmResult(resolveAttack({ bonus: 10, defense: 22, rank: 8, effect: "damage" }, 20));
  assert.equal(shown.tone, "critical");
  assert.deepEqual(shown.against, { label: "Defesa", value: 22 });
  assert.equal(shown.note, "Salvamento do alvo: CD 28");
  assert.equal(mmResult(resolveAttack({ bonus: 30, defense: 10, rank: 8, effect: "damage" }, 1)).tone, "failure");
});

test("resistência desconta a penalidade de dano na soma", () => {
  const shown = mmResult(resolveResistance({ bonus: 6, rank: 10, effect: "damage", penalty: 2 }, 7));
  assert.equal(equation(shown), "7 + 6 − 2 = 11");
  assert.deepEqual(shown.against, { label: "CD", value: 25 });
  assert.equal(shown.tone, "failure");
});

test("o sistema tem conjunto de dados próprio", () => {
  assert.notEqual(diceStyleFor(MM_SYSTEM_KEY), DEFAULT_DICE_STYLE);
  assert.equal(diceStyleFor(MM_SYSTEM_KEY).id, MM_SYSTEM_KEY);
});
