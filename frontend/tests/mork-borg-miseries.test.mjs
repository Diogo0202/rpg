import { test } from "node:test";
import assert from "node:assert/strict";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";
import { MISERY_LIMIT, dawn, newCalendar, undoLastMisery } from "../../shared/rules/mork-borg/miseries.ts";

test("calendário novo, um para cada dado do livro", () => {
  for (const die of [100, 20, 10, 6, 2]) assert.deepEqual(newCalendar(die), { die, day: 0, active: [], ended: false });
  assert.equal(MISERY_LIMIT, 7);
});

test("sem 1 no dado, só o dia avança e o argumento não muda", () => {
  const before = newCalendar(20);
  const dice = fixedDice([2]);
  const result = dawn(dice, before);
  assert.deepEqual(result, { calendar: { die: 20, day: 1, active: [], ended: false }, roll: 2, misery: null });
  assert.equal(dice.log.length, 1);
  assert.deepEqual(before, { die: 20, day: 0, active: [], ended: false });
});

test("1 ativa a Miséria do d66: salmo e depois versículo", () => {
  const dice = fixedDice([1, 3, 5]);
  const result = dawn(dice, newCalendar(100));
  assert.equal(result.misery, "3:5");
  assert.deepEqual(result.calendar.active, ["3:5"]);
  assert.deepEqual(dice.log.map((entry) => entry.sides), [100, 6, 6]);
});

test("Miséria repetida é rerrolada até sair uma nova (p. 16)", () => {
  const before = { die: 6, day: 4, active: ["3:5", "1:1"], ended: false };
  const dice = fixedDice([1, 3, 5, 1, 1, 5, 3]);
  const result = dawn(dice, before);
  assert.equal(result.misery, "5:3");
  assert.deepEqual(result.calendar.active, ["3:5", "1:1", "5:3"]);
  assert.equal(dice.log.length, 7);
  assert.deepEqual(before.active, ["3:5", "1:1"]);
});

test("sequência completa até o fim do mundo", () => {
  let calendar = newCalendar(2);
  for (const psalm of [1, 2, 3, 4, 5, 6]) calendar = dawn(fixedDice([1, psalm, psalm]), calendar).calendar;
  assert.equal(calendar.ended, false);
  calendar = dawn(fixedDice([2]), calendar).calendar;
  // Só o dado do calendário: a sétima não usa d66.
  const last = fixedDice([1]);
  const result = dawn(last, calendar);
  assert.equal(result.misery, "7:7");
  assert.equal(last.log.length, 1);
  assert.deepEqual(result.calendar, {
    die: 2,
    day: 8,
    active: ["1:1", "2:2", "3:3", "4:4", "5:5", "6:6", "7:7"],
    ended: true,
  });
  assert.throws(() => dawn(fixedDice([1]), result.calendar), /calendário terminou/);
});

test("desfazer a sétima reabre o calendário sem mexer no dia", () => {
  const ended = { die: 10, day: 30, active: ["1:1", "2:2", "3:3", "4:4", "5:5", "6:6", "7:7"], ended: true };
  assert.deepEqual(undoLastMisery(ended), { die: 10, day: 30, active: ["1:1", "2:2", "3:3", "4:4", "5:5", "6:6"], ended: false });
  assert.equal(ended.active.length, 7);
  assert.equal(ended.ended, true);
  assert.deepEqual(undoLastMisery(newCalendar(10)), newCalendar(10));
});
