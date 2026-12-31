import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { resolveAttack, resolveCheck, resolveResistance } from "../../shared/rules/mm-rolls.ts";

const vectors = JSON.parse(readFileSync(new URL("../../shared/rules/mm-roll-vectors.json", import.meta.url), "utf8"));
const resolvers = { check: resolveCheck, attack: resolveAttack, resistance: resolveResistance };

test("graus sobem a cada 5 pontos de margem, nos dois sentidos", () => {
  for (const [d20, success, degrees] of [[19, true, 2], [15, true, 2], [14, true, 1], [10, true, 1], [9, false, 1], [5, false, 1], [4, false, 2]]) {
    const result = resolveCheck({ bonus: 0, dc: 10 }, d20);
    assert.deepEqual([result.success, result.degrees], [success, degrees], `d20 ${d20}`);
  }
  assert.equal(resolveCheck({ bonus: 1, dc: 10 }, 19).degrees, 3);
});

test("20 natural sobe um grau e transforma a falha mínima em sucesso", () => {
  const one = resolveCheck({ bonus: 0, dc: 25 }, 20);
  assert.deepEqual([one.success, one.degrees, one.natural_20], [true, 1, true]);
  const two = resolveCheck({ bonus: 0, dc: 30 }, 20);
  assert.deepEqual([two.success, two.degrees], [false, 1]);
  assert.equal(resolveCheck({ bonus: 0, dc: 1 }, 1).natural_20, false);
});

test("rotina vale 10 e a rerrolagem heroica soma 10 até o resultado 10", () => {
  const routine = resolveCheck({ bonus: 7, dc: 15, circumstance: 2, routine: true, hero_point: true }, 20);
  assert.deepEqual([routine.total, routine.natural_20, routine.hero_point], [19, false, false]);
  assert.equal(resolveCheck({ bonus: 0, dc: 10, hero_point: true }, 10).total, 20);
  assert.equal(resolveCheck({ bonus: 0, dc: 10, hero_point: true }, 11).total, 11);
  assert.equal(resolveCheck({ bonus: 0, dc: 10, hero_point: true }, 10).natural_20, false);
});

test("ataque: 1 sempre erra, 20 sempre acerta e só é crítico se alcançar a defesa", () => {
  const base = { defense: 20, rank: 8, effect: "damage" };
  assert.equal(resolveAttack({ ...base, bonus: 40 }, 1).hit, false);
  const far = resolveAttack({ ...base, bonus: -5 }, 20);
  assert.deepEqual([far.hit, far.critical], [true, false]);
  assert.deepEqual([resolveAttack({ ...base, bonus: 5 }, 20).critical, resolveAttack({ ...base, bonus: 5, critical_threat: 19 }, 19).critical], [true, true]);
  // Ameaça ampliada não dá acerto automático.
  assert.equal(resolveAttack({ ...base, bonus: -5, critical_threat: 19 }, 19).hit, false);
  assert.equal(resolveAttack({ ...base, bonus: 5 }, 10).resistance_dc, null);
  assert.equal(resolveAttack({ ...base, bonus: 5 }, 15).resistance_dc, 23);
  assert.equal(resolveAttack({ ...base, bonus: 5, effect: "affliction" }, 15).resistance_dc, 18);
  for (const [effect, dc] of [["damage", 28], ["affliction", 23], ["other", 23]]) {
    assert.equal(resolveAttack({ ...base, bonus: 5, effect }, 20).resistance_dc, dc, effect);
  }
});

test("resistência: condições de Dano por grau, penalidade e capanga", () => {
  const roll = (d20, extra = {}) => resolveResistance({ bonus: 0, rank: 5, effect: "damage", ...extra }, d20);
  assert.deepEqual([roll(19).toughness_penalty_added, roll(19).conditions], [1, []]);
  assert.deepEqual(roll(14).conditions, ["tonto"]);
  assert.deepEqual(roll(9).conditions, ["abatido"]);
  assert.deepEqual([roll(4).conditions, roll(4).toughness_penalty_added], [["incapacitado"], 0]);
  assert.equal(roll(19, { penalty: 3 }).total, 16);
  assert.equal(roll(19, { critical: true }).dc, 25);
  assert.deepEqual(roll(19, { minion: true }).conditions, ["incapacitado"]);
  const affliction = roll(19, { effect: "affliction", penalty: 3 });
  assert.deepEqual([affliction.success, affliction.penalty, affliction.dc, affliction.conditions], [true, 0, 15, []]);
});

test("abatido de novo e capanga contra crítico sofrem o pior grau", () => {
  const roll = (d20, extra) => resolveResistance({ bonus: 0, rank: 5, effect: "damage", ...extra }, d20);
  assert.deepEqual([roll(9, { staggered: true }).degrees, roll(9, { staggered: true }).conditions], [4, ["incapacitado"]]);
  assert.equal(roll(9, { staggered: true }).toughness_penalty_added, 0);
  assert.equal(roll(14, { staggered: true }).degrees, 2);
  assert.equal(roll(9, { staggered: true, effect: "affliction" }).success, false);
  assert.equal(roll(9, { staggered: true, effect: "affliction" }).degrees, 2);
  for (const [effect, degrees] of [["damage", 4], ["affliction", 3]]) {
    const minion = roll(20, { bonus: 60, minion: true, critical: true, effect });
    assert.deepEqual([minion.success, minion.degrees], [false, degrees], effect);
  }
  assert.equal(roll(20, { bonus: 60, minion: true, critical: true, effect: "other" }).success, true);
});

test("recusa valores fora das faixas do pedido", () => {
  assert.throws(() => resolveCheck({ bonus: 61, dc: 10 }, 10), /bônus/);
  assert.throws(() => resolveCheck({ bonus: 0, dc: 10 }, 21), /d20/);
  assert.throws(() => resolveAttack({ bonus: 0, defense: 10, rank: 5, effect: "damage", critical_threat: 15 }, 10), /ameaça/);
});

test("mesmos resultados dos vetores compartilhados com o servidor", () => {
  assert.ok(vectors.length >= 52);
  for (const vector of vectors) {
    const got = resolvers[vector.kind](vector.request, vector.d20);
    const picked = Object.fromEntries(Object.keys(vector.expected).map((key) => [key, got[key]]));
    assert.deepEqual(picked, vector.expected, vector.name);
  }
});

test("a crônica recebe os campos numéricos por trás de cada total rolado", async () => {
  const { MM_FIELDS, mmTraitFields } = await import("../../shared/rules/mm-creation-data.ts");
  const numbers = new Set(MM_FIELDS.filter((field) => field.kind === "number").map((field) => field.id));
  assert.deepEqual(mmTraitFields("total_forca"), ["forca", "aum_forca"]);
  assert.deepEqual(mmTraitFields("ataque_1_bonus"), ["ataque_1_bonus"]);
  for (const field of MM_FIELDS.filter((item) => item.kind === "formula" && item.id.startsWith("total_"))) {
    const traits = mmTraitFields(field.id);
    assert.ok(traits.length && traits.every((id) => numbers.has(id)), `${field.id}: ${traits}`);
  }
});
