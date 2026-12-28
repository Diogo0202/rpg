import assert from "node:assert/strict";
import test from "node:test";
import { CONDITION_FX } from "../../shared/condition-fx/catalog.ts";
import { MM_ADVANTAGES } from "../../shared/rules/mm-advantages-data.ts";
import { MM_CONDITIONS, MM_FX_PENDING } from "../../shared/rules/mm-conditions.ts";

const unique = (values) => new Set(values).size === values.length;
const byId = new Map(MM_CONDITIONS.map((condition) => [condition.id, condition]));
const BASIC = ["stunned", "compelled", "controlled", "debilitated", "disabled", "unaware", "weakened", "fatigued",
  "immobile", "hindered", "defenseless", "impaired", "dazed", "transformed", "vulnerable"];

test("vantagens seguem as tabelas das páginas 79 e 80", () => {
  const count = (group) => MM_ADVANTAGES.filter((advantage) => advantage.group === group).length;
  assert.deepEqual(["Combate", "Perícia", "Sorte", "Geral"].map(count), [33, 20, 6, 15]);
  assert.equal(MM_ADVANTAGES.length, 74);
  assert.ok(unique(MM_ADVANTAGES.map(({ name }) => name)));
  assert.equal(MM_ADVANTAGES.filter(({ ranked }) => ranked).length, 22);
  for (const { name, page } of MM_ADVANTAGES) assert.ok(page >= 78 && page <= 90, name);
});

test("só quatro vantagens têm teto fixo de graduações", () => {
  const limits = Object.fromEntries(MM_ADVANTAGES.filter(({ maxRank }) => maxRank).map(({ name, maxRank }) => [name, maxRank]));
  assert.deepEqual(limits, { "Ataque Preciso": 4, "Evasão": 2, Atraente: 2, Tontear: 2 });
  for (const { ranked, maxRank, name } of MM_ADVANTAGES) if (maxRank) assert.ok(ranked, name);
});

test("condições: 15 básicas e 13 combinadas, com ids e nomes únicos", () => {
  assert.equal(MM_CONDITIONS.length, 28);
  assert.ok(unique(MM_CONDITIONS.map(({ id }) => id)));
  assert.ok(unique(MM_CONDITIONS.map(({ name }) => name)));
  assert.ok(!byId.has("normal"));
  for (const { id, page } of MM_CONDITIONS) {
    assert.match(id, /^[a-z]+(-[a-z]+)*$/);
    assert.ok(page >= 18 && page <= 20, id);
  }
  // Fatigado é básica, mas implica Impedido (p. 18).
  for (const id of BASIC) assert.deepEqual(byId.get(id)?.includes, id === "fatigued" ? ["hindered"] : [], id);
  assert.equal(MM_CONDITIONS.filter(({ id }) => !BASIC.includes(id)).length, 13);
});

test("combinadas são formadas só por básicas", () => {
  for (const { id, includes } of MM_CONDITIONS)
    for (const part of includes) assert.ok(BASIC.includes(part), `${id}: ${part}`);
  assert.deepEqual(byId.get("incapacitated").includes, ["defenseless", "stunned", "unaware"]);
  assert.deepEqual(byId.get("restrained").includes, ["hindered", "vulnerable"]);
});

test("sobreposições apontam para condições existentes, sem ciclo", () => {
  const visit = (id, path) => {
    assert.ok(byId.has(id), id);
    assert.ok(!path.includes(id), `ciclo: ${[...path, id].join(" > ")}`);
    for (const next of [...byId.get(id).includes, ...byId.get(id).replaces]) visit(next, [...path, id]);
  };
  for (const { id } of MM_CONDITIONS) visit(id, []);
  const replaces = Object.fromEntries(MM_CONDITIONS.filter((c) => c.replaces.length).map((c) => [c.id, c.replaces]));
  assert.deepEqual(replaces, {
    stunned: ["dazed"], controlled: ["compelled"], debilitated: ["disabled", "weakened"],
    disabled: ["impaired"], immobile: ["hindered"], defenseless: ["vulnerable"],
  });
});

test("toda animação existe no catálogo ou está pendente", () => {
  const drawn = new Set(CONDITION_FX.map(({ id }) => id));
  for (const { id, fx } of MM_CONDITIONS) {
    assert.ok(fx === null || drawn.has(fx) || MM_FX_PENDING.includes(fx), id);
    // Depois de desenhada, a condição precisa sair da lista de pendentes.
    if (MM_FX_PENDING.includes(id)) assert.equal(fx, id);
  }
  assert.ok(unique(MM_FX_PENDING));
  for (const id of MM_FX_PENDING) assert.ok(byId.has(id), id);
  for (const id of ["blinded", "dazed", "deafened", "paralyzed", "prone", "restrained"])
    assert.equal(byId.get(id)?.fx, id);
});
