import test from "node:test";
import assert from "node:assert/strict";
import { abilityOf, carriedCount, carryLimit, dcFor, isOverloaded, rollCheck } from "../../shared/rules/mork-borg/checks.ts";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";

const hero = (over = {}) => ({
  name: "Teste", classId: null,
  abilities: { agilidade: 0, presenca: 0, forca: 0, resistencia: 0 },
  hpMax: 5, hp: 5, omens: 1, powersLeft: 0, armorOriginal: 0, armorCurrent: 0, shield: false,
  silver: 0, foodDays: 0, infected: false, hungryDays: 0, dazed: false,
  scrolls: [], specialties: [], origin: null, items: [], ...over,
});
const stuff = (quantity) => [{ id: "tocha", name: "Tocha", quantity }];
const dc = (character, kind, options) => dcFor(character, kind, options).total;

test("habilidade de cada teste", () => {
  assert.deepEqual(
    ["agilidade", "presenca", "forca", "resistencia", "corpo", "distancia", "defesa", "poder"].map(abilityOf),
    ["agilidade", "presenca", "forca", "resistencia", "forca", "presenca", "agilidade", "presenca"],
  );
});

test("limite de carga: Força + 8 e o dobro", () => {
  assert.deepEqual(carryLimit({ agilidade: 0, presenca: 0, forca: -3, resistencia: 0 }), { normal: 5, max: 10 });
  assert.deepEqual(carryLimit({ agilidade: 0, presenca: 0, forca: 3, resistencia: 0 }), { normal: 11, max: 22 });
});

test("contagem: unidades e pergaminhos; munição, armadura e escudo não", () => {
  const character = hero({
    items: [...stuff(3), { id: "flechas", name: "Flechas", quantity: 1, uses: 20 }],
    scrolls: ["a", "b"], armorOriginal: 2, armorCurrent: 2, shield: true,
  });
  assert.equal(carriedCount(character), 6);
});

test("acima da carga só depois do limite, e só Força e Agilidade", () => {
  assert.equal(isOverloaded(hero({ items: stuff(8) })), false);
  const heavy = hero({ items: stuff(9) });
  assert.equal(isOverloaded(heavy), true);
  for (const kind of ["agilidade", "forca", "corpo", "defesa"]) assert.equal(dc(heavy, kind), 14, kind);
  for (const kind of ["presenca", "distancia", "poder", "resistencia"]) assert.equal(dc(heavy, kind), 12, kind);
});

test("armadura por grau (p. 24)", () => {
  const worn = (tier) => hero({ armorOriginal: tier, armorCurrent: tier });
  assert.deepEqual([0, 1, 2, 3].map((tier) => dc(worn(tier), "agilidade")), [12, 12, 14, 16]);
  assert.deepEqual([0, 1, 2, 3].map((tier) => dc(worn(tier), "defesa")), [12, 12, 14, 14]);
  assert.equal(dc(worn(3), "forca"), 12);
});

test("armadura avariada ou arruinada mantém a penalidade (p. 29)", () => {
  assert.equal(dc(hero({ armorOriginal: 2, armorCurrent: 1 }), "defesa"), 14);
  assert.equal(dc(hero({ armorOriginal: 3, armorCurrent: 0 }), "agilidade"), 16);
});

test("Escória, armadura média, acima da carga: defesa CD 14", () => {
  const character = hero({ classId: "escoria", armorOriginal: 2, armorCurrent: 2, items: stuff(9) });
  assert.deepEqual(dcFor(character, "defesa"), {
    total: 14,
    parts: [
      { label: "Base", value: 12 }, { label: "Carga", value: 2 },
      { label: "Armadura", value: 2 }, { label: "Classe", value: -2 },
    ],
  });
  assert.equal(dc(character, "distancia"), 10);
  assert.equal(dc(character, "poder"), 10);
  assert.equal(dc(character, "presenca"), 10);
  assert.equal(dc(character, "forca"), 14);
  assert.equal(dc(character, "resistencia"), 12);
});

test("Desertor com armadura pesada: agilidade 18, defesa 14", () => {
  const character = hero({ classId: "desertor", armorOriginal: 3, armorCurrent: 3 });
  assert.equal(dc(character, "agilidade"), 18);
  assert.equal(dc(character, "defesa"), 14);
  assert.equal(dcFor(character, "defesa").parts.some((part) => part.label === "Classe"), false);
});

test("CD base trocada, presságio e extras entram na soma", () => {
  const extra = [{ label: "Escuro", value: 2 }, { label: "Nada", value: 0 }];
  assert.deepEqual(dcFor(hero(), "corpo", { baseDc: 10, omenLowersDc: true, extra }), {
    total: 8,
    parts: [{ label: "Base", value: 10 }, { label: "Presságio", value: -4 }, { label: "Escuro", value: 2 }],
  });
  assert.equal(extra.length, 2);
});

test("teste: igualar a CD passa, um abaixo falha", () => {
  const character = hero({ abilities: { agilidade: 0, presenca: 0, forca: 2, resistencia: 0 } });
  const snapshot = structuredClone(character);
  const dice = fixedDice([10, 9]);
  const hit = rollCheck(dice, character, "corpo");
  assert.deepEqual(
    [hit.natural, hit.modifier, hit.total, hit.dc.total, hit.success, hit.crit, hit.fumble],
    [10, 2, 12, 12, true, false, false],
  );
  assert.equal(rollCheck(dice, character, "corpo").success, false);
  assert.deepEqual(dice.log.map((roll) => roll.sides), [20, 20]);
  assert.deepEqual(character, snapshot);
});

test("20 natural passa abaixo da CD; 1 natural falha acima dela", () => {
  const weak = hero({ abilities: { agilidade: -3, presenca: 6, forca: 0, resistencia: 0 } });
  const crit = rollCheck(fixedDice([20]), weak, "defesa", { baseDc: 18 });
  assert.deepEqual([crit.total, crit.success, crit.crit], [17, true, true]);
  const fumble = rollCheck(fixedDice([1]), weak, "poder", { baseDc: 6 });
  assert.deepEqual([fumble.total, fumble.success, fumble.fumble], [7, false, true]);
});
