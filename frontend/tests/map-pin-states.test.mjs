import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { pinTitle, publicStates, rowShift, sheetStatesFromRows, splitPinStates, stateRow } from "../lib/map-pin-states.ts";
import { MM_CONDITIONS } from "../../shared/rules/mm-conditions.ts";
import { MM_SYSTEM_KEY } from "../../shared/rules/mm-types.ts";
import { STATE_FX } from "../../shared/state-fx/catalog.ts";
import { publicStateId, TERMS } from "../../shared/state-fx/match.ts";

const row = ({ id = "s1", values = {}, ...states }) => ({ id, values, states: { system_key: null, conditions: [], life_state: null, life_revealed: null, ...states } });

test("o pino mostra os três estados mais graves e conta o resto", () => {
  const states = sheetStatesFromRows([row({ conditions: ["cansado", "surdo", "sangrando", "morrendo", "assustado"] })]).s1;
  assert.equal(states[0].id, "morrendo");
  const { shown, more } = splitPinStates(states);
  assert.equal(shown.length, 3);
  assert.equal(more, 2);
  assert.deepEqual(splitPinStates(states.slice(0, 3)), { shown: states.slice(0, 3), more: 0 });
});

test("Torpor e Morte Final ainda ocultos aparecem marcados e somem na prévia dos jogadores", () => {
  const states = sheetStatesFromRows([
    row({ id: "a", system_key: "vampire-v3", life_state: "torpor", life_revealed: false, conditions: ["cego"] }),
    row({ id: "b", system_key: "vampire-v3", life_state: "torpor", life_revealed: true }),
    row({ id: "c", system_key: "vampire-v3", life_state: "final_death", life_revealed: false }),
    row({ id: "d", system_key: "vampire-v3", life_state: "active", life_revealed: false }),
  ]);
  assert.equal(pinTitle("Lia", states.a), "Lia: Torpor (oculto da mesa), Cego");
  assert.equal(pinTitle("Bram", states.b), "Bram: Torpor");
  assert.equal(states.c[0].id, "morto");
  assert.equal(states.d, undefined);
  assert.deepEqual(Object.keys(publicStates(states)), ["a", "b"]);
  assert.deepEqual(publicStates(states).a.map((state) => state.id), ["cego"]);
});

test("os valores da ficha também viram estado e linha estranha não derruba o mapa", () => {
  assert.equal(sheetStatesFromRows([row({ system_key: "vampire-v5", values: { fome: 5 } })]).s1?.[0].id, "faminto");
  assert.deepEqual(sheetStatesFromRows([null, 3, { id: 4 }, row({ values: null, conditions: "x" }), row({ id: "s2", conditions: ["__proto__", "nada", 1] })]), {});
  assert.deepEqual(sheetStatesFromRows(null), {});
});

test("a fileira segue o pino no zoom, com a margem do meet, e desce quando não cabe acima", () => {
  const view = { x: 0, y: 0, width: 8000, height: 6000 };
  const pin = { x: 4000, y: 3000, radius: 200 };
  assert.deepEqual(stateRow(pin, view, { width: 800, height: 600 }), { left: 400, top: 256, size: 20, below: false });
  // Tela mais larga que o mapa: sobra margem dos dois lados.
  assert.equal(stateRow({ ...pin, x: 0 }, view, { width: 1000, height: 600 }).left, 100);
  assert.equal(stateRow({ ...pin, y: 100 }, view, { width: 800, height: 600 }).below, true);
  assert.equal(stateRow(pin, { x: 3500, y: 2625, width: 1000, height: 750 }, { width: 800, height: 600 }).size, 40);
  assert.equal(stateRow(pin, view, { width: 320, height: 240 }).size, 16);
  assert.equal(stateRow(pin, { x: 5000, y: 0, width: 1000, height: 750 }, { width: 800, height: 600 }), null);
  assert.equal(stateRow(pin, view, { width: 0, height: 0 }), null);
});

test("a fileira inteira fica dentro da tela perto das bordas", () => {
  // O mesmo cálculo do CSS, com a largura da fileira em px no lugar da porcentagem.
  const start = (left, width, row) => {
    const [, min, max] = rowShift(left, width).match(/^translateX\(clamp\((-?[\d.]+)px, -50%, calc\((-?[\d.]+)px - 100%\)\)\)$/).map(Number);
    return left + Math.max(min, Math.min(-row / 2, max - row));
  };
  assert.equal(start(400, 800, 52), 374);
  assert.equal(start(20, 800, 52), 0);
  assert.equal(start(790, 800, 72), 728);
  assert.equal(start(10, 40, 72), 0);
});

const folder = new URL("../../supabase/migrations/", import.meta.url);
const migration = readdirSync(folder).sort().map((name) => readFileSync(new URL(name, folder), "utf8"))
  .filter((sql) => /function private\.public_state_id\(/.test(sql)).at(-1);
const pairs = (sql) => [...sql.matchAll(/^\s+\('((?:[^']|'')*)', '((?:[^']|'')*)'\),?$/gm)].map(([, a, b]) => [a, b.replaceAll("''", "'")]);

test("o banco reconhece os mesmos nomes de condição que a tela", () => {
  const body = migration.slice(migration.indexOf("function private.public_state_id("));
  const [mm, terms] = body.slice(0, body.indexOf("$$;")).split("terms(id, pattern)");
  assert.deepEqual(Object.fromEntries(pairs(terms)), { ...TERMS });
  const plain = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  assert.deepEqual(pairs(mm).sort(), MM_CONDITIONS.map((item) => [plain(item.name), item.fx]).sort());
  assert.ok(body.includes(`p_system = '${MM_SYSTEM_KEY}'`));
});

test("texto livre não vira estado público", () => {
  assert.equal(publicStateId(null, "  ENVENENADA "), "envenenado");
  assert.equal(publicStateId(null, "Envenenado pelo Strahd"), null);
  assert.equal(publicStateId(null, "Vulnerável"), null);
  assert.equal(publicStateId(MM_SYSTEM_KEY, "Vulnerável"), "vulnerable");
  for (const id of Object.keys(TERMS)) assert.ok(STATE_FX[id], id);
});
