import test from "node:test";
import assert from "node:assert/strict";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";
import {
  brewDecoctions, canUsePower, clearDaze, passDay, rest, spendOmen, startDay, usePower,
} from "../../shared/rules/mork-borg/resources.ts";

const hero = (over = {}) => ({
  name: "T", classId: null,
  abilities: { agilidade: 0, presenca: 1, forca: 0, resistencia: 0 },
  hpMax: 10, hp: 5, omens: 1, powersLeft: 2,
  armorOriginal: 0, armorCurrent: 0, shield: false, silver: 0, foodDays: 2,
  infected: false, hungryDays: 0, dazed: false,
  scrolls: ["s1"], specialties: [], origin: null, items: [],
  ...over,
});
const weapon = (hands) => ({ id: "w", name: "w", page: 25, damage: { count: 1, sides: 6 }, attack: "corpo", hands, price: null });
const faces = (dice) => dice.log.map((r) => r.sides);

test("startDay: Presença + d4, mínimo 0, limpa zonzo, não altera a entrada", () => {
  const before = hero({ dazed: true });
  const dice = fixedDice([3]);
  const after = startDay(dice, before);
  assert.equal(after.powersLeft, 4);
  assert.equal(after.dazed, false);
  assert.equal(before.dazed, true);
  assert.equal(before.powersLeft, 2);
  assert.deepEqual(faces(dice), [4]);
  const low = hero({ abilities: { agilidade: 0, presenca: -3, forca: 0, resistencia: 0 } });
  assert.equal(startDay(fixedDice([1]), low).powersLeft, 0);
});

test("canUsePower: cada impedimento e a ordem entre eles", () => {
  assert.equal(canUsePower(hero(), null), null);
  assert.equal(canUsePower(hero(), weapon(1)), null);
  assert.equal(canUsePower(hero({ classId: "desertor", scrolls: [] }), weapon(2)), "analfabeto");
  assert.equal(canUsePower(hero({ scrolls: [], powersLeft: 0 }), weapon(2)), "sem-pergaminho");
  assert.equal(canUsePower(hero({ armorOriginal: 3 }), weapon(2)), "arma-de-duas-maos");
  assert.equal(canUsePower(hero({ armorOriginal: 1 }), null), null);
  assert.equal(canUsePower(hero({ armorOriginal: 2, powersLeft: 0 }), null), "armadura");
  assert.equal(canUsePower(hero({ armorOriginal: 3 }), null), "armadura");
  // avaria não devolve o uso de pergaminhos
  assert.equal(canUsePower(hero({ armorOriginal: 2, armorCurrent: 1 }), null), "armadura");
  assert.equal(canUsePower(hero({ classId: "sacerdote", armorOriginal: 2 }), null), null);
  assert.equal(canUsePower(hero({ classId: "sacerdote", armorOriginal: 3 }), null), "armadura");
  assert.equal(canUsePower(hero({ powersLeft: 0 }), null), "sem-usos");
});

test("usePower: sucesso ao igualar a CD 12 gasta um uso", () => {
  const before = hero();
  const dice = fixedDice([11]); // 11 + Presença 1 = 12
  const out = usePower(dice, before, "s1", null);
  assert.equal(out.success, true);
  assert.equal(out.blocked, null);
  assert.equal(out.check.total, 12);
  assert.equal(out.hpLost, 0);
  assert.equal(out.character.powersLeft, 1);
  assert.equal(out.character.hp, 5);
  assert.equal(before.powersLeft, 2);
  assert.deepEqual(faces(dice), [20]);
});

test("usePower: falha não gasta uso, perde d2 e fica zonzo", () => {
  const before = hero({ hp: 1 });
  const dice = fixedDice([10, 2]);
  const out = usePower(dice, before, "s1", null);
  assert.equal(out.success, false);
  assert.equal(out.hpLost, 2);
  assert.equal(out.character.hp, -1);
  assert.equal(out.character.powersLeft, 2);
  assert.equal(out.character.dazed, true);
  assert.equal(before.hp, 1);
  assert.equal(before.dazed, false);
  assert.deepEqual(faces(dice), [20, 2]);
});

test("usePower: as opções do teste chegam à CD", () => {
  const out = usePower(fixedDice([7]), hero(), "s1", null, { omenLowersDc: true }); // 8 contra CD 8
  assert.equal(out.success, true);
  assert.equal(out.check.dc.total, 8);
});

test("usePower: zonzo falha sem d20 e perde d2", () => {
  const dice = fixedDice([1]);
  const out = usePower(dice, hero({ dazed: true }), "s1", null);
  assert.equal(out.check, null);
  assert.equal(out.blocked, null);
  assert.equal(out.success, false);
  assert.equal(out.hpLost, 1);
  assert.equal(out.character.hp, 4);
  assert.equal(out.character.powersLeft, 2);
  assert.equal(out.character.dazed, true);
  assert.deepEqual(faces(dice), [2]);
});

test("usePower: impedido não rola nada", () => {
  for (const [character, scroll, expected] of [
    [hero(), "outro", "sem-pergaminho"],
    [hero({ powersLeft: 0 }), "s1", "sem-usos"],
    [hero({ classId: "desertor" }), "s1", "analfabeto"],
  ]) {
    const out = usePower(fixedDice([]), character, scroll, null);
    assert.equal(out.blocked, expected);
    assert.equal(out.check, null);
    assert.equal(out.success, false);
    assert.equal(out.hpLost, 0);
    assert.deepEqual(out.character, character);
  }
});

test("spendOmen: gasta um ou devolve null", () => {
  const before = hero({ omens: 2 });
  assert.equal(spendOmen(before).omens, 1);
  assert.equal(before.omens, 2);
  assert.equal(spendOmen(hero({ omens: 0 })), null);
});

test("rest: fôlego d4, noite d6, teto no máximo", () => {
  const breath = fixedDice([4]);
  const a = rest(breath, hero(), "folego");
  assert.deepEqual([a.healed, a.lost, a.omensRestored, a.character.hp], [4, 0, 0, 9]);
  assert.deepEqual(faces(breath), [4]);
  const night = fixedDice([6]);
  const before = hero();
  const b = rest(night, before, "noite");
  assert.deepEqual([b.healed, b.character.hp], [5, 10]);
  assert.deepEqual(faces(night), [6]);
  assert.equal(before.hp, 5);
});

test("rest: infectado ou faminto não cura nem rola", () => {
  for (const over of [{ infected: true }, { hungryDays: 1 }]) {
    const out = rest(fixedDice([]), hero(over), "noite");
    assert.deepEqual([out.healed, out.character.hp], [0, 5]);
  }
});

test("rest: morto é erro, Caído não recupera", () => {
  assert.throws(() => rest(fixedDice([6]), hero({ hp: -1 }), "noite"), /morto/);
  const out = rest(fixedDice([]), hero({ hp: 0 }), "noite");
  assert.deepEqual([out.healed, out.character.hp], [0, 0]);
});

test("rest: presságios só na noite de 6 h ou mais, e só zerados", () => {
  const dice = fixedDice([3, 2]); // cura, presságio
  const out = rest(dice, hero({ omens: 0 }), "noite", { hours: 6 });
  assert.deepEqual([out.healed, out.omensRestored, out.character.omens], [3, 2, 2]);
  assert.deepEqual(faces(dice), [6, 2]);

  const priest = fixedDice([1, 4]);
  assert.equal(rest(priest, hero({ omens: 0, classId: "sacerdote" }), "noite").omensRestored, 4);
  assert.deepEqual(faces(priest), [6, 4]);

  assert.equal(rest(fixedDice([3]), hero({ omens: 0 }), "noite", { hours: 5 }).omensRestored, 0);
  assert.equal(rest(fixedDice([3]), hero({ omens: 0 }), "folego", { hours: 8 }).omensRestored, 0);
  assert.equal(rest(fixedDice([3]), hero({ omens: 1 }), "noite").character.omens, 1);

  const sick = fixedDice([2]);
  assert.equal(rest(sick, hero({ omens: 0, infected: true }), "noite").omensRestored, 2);
  assert.deepEqual(faces(sick), [2]);
});

test("passDay: comer zera a fome e consome comida quando há", () => {
  const before = hero({ hungryDays: 4 });
  const out = passDay(fixedDice([]), before, true);
  assert.deepEqual([out.lost, out.character.hungryDays, out.character.foodDays], [0, 0, 1]);
  assert.equal(before.hungryDays, 4);
  const empty = passDay(fixedDice([]), hero({ foodDays: 0, hungryDays: 1 }), true);
  assert.deepEqual([empty.character.foodDays, empty.character.hungryDays], [0, 0]);
});

test("passDay: perde d4 só a partir do terceiro dia sem comida", () => {
  for (const [hungryDays, expected] of [[0, 1], [1, 2]]) {
    const out = passDay(fixedDice([]), hero({ hungryDays }), false);
    assert.deepEqual([out.lost, out.character.hungryDays, out.character.foodDays], [0, expected, 2]);
  }
  const dice = fixedDice([3]);
  const third = passDay(dice, hero({ hungryDays: 2 }), false);
  assert.deepEqual([third.lost, third.character.hungryDays, third.character.hp], [3, 3, 2]);
  assert.deepEqual(faces(dice), [4]);
});

test("passDay: infecção d6, depois da fome", () => {
  const fed = passDay(fixedDice([6]), hero({ infected: true }), true);
  assert.deepEqual([fed.lost, fed.character.hp], [6, -1]);
  const dice = fixedDice([4, 5]);
  const both = passDay(dice, hero({ infected: true, hungryDays: 2 }), false);
  assert.deepEqual([both.lost, both.character.hp], [9, -4]);
  assert.deepEqual(faces(dice), [4, 6]);
});

test("clearDaze: devolve cópia sem zonzo", () => {
  const before = hero({ dazed: true });
  assert.equal(clearDaze(before).dazed, false);
  assert.equal(before.dazed, true);
});

test("brewDecoctions: d8, d8, d4; repetidas valem", () => {
  const dice = fixedDice([7, 7, 4]);
  assert.deepEqual(brewDecoctions(dice), { numbers: [7, 7], doses: 4 });
  assert.deepEqual(faces(dice), [8, 8, 4]);
  assert.deepEqual(brewDecoctions(fixedDice([1, 8, 1])), { numbers: [1, 8], doses: 1 });
});
