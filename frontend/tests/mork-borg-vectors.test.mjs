// Os mesmos vetores de backend/tests/test_mork_borg_vectors.py contra os módulos TypeScript.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";

const ROOT = "../../shared/rules/mork-borg/";
const VECTORS = new URL(`${ROOT}vectors/`, import.meta.url);

// Importação sob demanda: um módulo ausente derruba só os casos dele.
const load = (name) => import(`${ROOT}${name}.ts`);
const value = (result) => ({ valor: result });

const FUNCTIONS = {
  abilityFromTotal: async (d, e) => value((await load("abilities")).abilityFromTotal(e.total)),
  rollAbilities: async (d, e) => (await load("abilities")).rollAbilities(d, e.classId, e.bestOfFour),
  carryLimit: async (d, e) => (await load("checks")).carryLimit(e.personagem.abilities),
  carriedCount: async (d, e) => value((await load("checks")).carriedCount(e.personagem)),
  isOverloaded: async (d, e) => value((await load("checks")).isOverloaded(e.personagem)),
  dcFor: async (d, e) => (await load("checks")).dcFor(e.personagem, e.kind, e.options),
  rollCheck: async (d, e) => (await load("checks")).rollCheck(d, e.personagem, e.kind, e.options),
  rollAttack: async (d, e) => (await load("combat")).rollAttack(d, e.personagem, e.arma, e.options),
  rollDefense: async (d, e) => (await load("combat")).rollDefense(d, e.personagem, e.dano, e.options),
  repairArmor: async (d, e) => (await load("combat")).repairArmor(e.personagem) ?? { nulo: true },
  dropArmor: async (d, e) => (await load("combat")).dropArmor(e.personagem),
  removeArmor: async (d, e) => (await load("combat")).removeArmor(e.personagem),
  usePower: async (d, e) => (await load("resources")).usePower(d, e.personagem, e.scrollId, e.arma, e.options),
  rest: async (d, e) => (await load("resources")).rest(d, e.personagem, e.kind, e.options),
  passDay: async (d, e) => (await load("resources")).passDay(d, e.personagem, e.fed),
  startDay: async (d, e) => (await load("resources")).startDay(d, e.personagem),
  clearDaze: async (d, e) => (await load("resources")).clearDaze(e.personagem),
  advanceAbility: async (d, e) => value((await load("progression")).advanceAbility(e.value, e.die)),
  advance: async (d, e) => {
    const out = await (await load("progression")).advance(d, e.personagem);
    if (!out.loot.scrollId) return out;
    // O id do pergaminho é livre; o vetor confere o tipo e o número no catálogo.
    assert.ok(out.character.scrolls.includes(out.loot.scrollId), "pergaminho não entrou na ficha");
    const { kind, number } = (await load("scrolls")).scrollById(out.loot.scrollId);
    return { ...out, pergaminho: { kind, number } };
  },
  newCalendar: async (d, e) => (await load("miseries")).newCalendar(e.die),
  dawn: async (d, e) => (await load("miseries")).dawn(d, e.calendario),
  rollReaction: async (d) => (await load("encounter")).rollReaction(d),
  rollMorale: async (d, e) => (await load("encounter")).rollMorale(d, e.morale),
};

function inputs(base, entry) {
  const out = structuredClone(entry);
  if (out.personagem) {
    const over = out.personagem;
    out.personagem = { ...structuredClone(base), ...over, abilities: { ...base.abilities, ...over.abilities } };
  }
  return out;
}

function assertSubset(expected, actual, path = "saida") {
  if (expected === null || typeof expected !== "object") return assert.equal(actual, expected, path);
  assert.ok(actual !== null && typeof actual === "object", `${path}: ${actual}`);
  if (Array.isArray(expected)) return assert.deepEqual(actual, expected, path);
  for (const [key, inner] of Object.entries(expected)) assertSubset(inner, actual[key], `${path}.${key}`);
}

for (const file of readdirSync(VECTORS).filter((name) => name.endsWith(".json")).sort()) {
  const { base, casos } = JSON.parse(readFileSync(new URL(file, VECTORS), "utf8"));
  for (const item of casos) {
    test(`${file.replace(".json", "")}:${item.id} (p. ${item.pagina})`, async () => {
      const dice = fixedDice(item.dados ?? []);
      const entry = inputs(base, item.entrada);
      const before = structuredClone(entry);
      const run = () => FUNCTIONS[item.funcao](dice, entry);
      if (item.saida.erro) return assert.rejects(run);
      assertSubset(item.saida, await run());
      assert.deepEqual(entry, before, "a função alterou o argumento");
      if (!item.sobra) assert.equal(dice.log.length, (item.dados ?? []).length, "dados consumidos");
    });
  }
}
