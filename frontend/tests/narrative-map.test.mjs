import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { neighbourRegion, normalizeSnapshot, routeName, stepTension } from "../lib/narrative-map.ts";
import * as data from "../lib/data/narrative-map.ts";

const regions = [{ id: "b", name: "Beta", x: "10.00", y: "20.00" }, { id: "a", name: "Alfa", x: 1, y: 2 }];

test("a visão vazia tem listas vazias e a posição vira número, em ordem de nome", () => {
  assert.deepEqual(normalizeSnapshot(null), { map: null, regions: [], routes: [], blessings: [], encounters: [] });
  const snapshot = normalizeSnapshot({ regions });
  assert.deepEqual(snapshot.regions.map((region) => [region.name, region.x]), [["Alfa", 1], ["Beta", 10]]);
});

test("a tensão fica entre zero e o limite da campanha", () => {
  assert.equal(stepTension({ tension: 3, tension_limit: 3 }, 1), 3);
  assert.equal(stepTension({ tension: 0, tension_limit: 3 }, -1), 0);
  assert.equal(stepTension({ tension: 6, tension_limit: 8 }, 1), 7);
});

test("as setas percorrem as regiões com volta", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.equal(neighbourRegion(list, "c", "ArrowRight"), "a");
  assert.equal(neighbourRegion(list, "a", "ArrowUp"), "c");
  assert.equal(neighbourRegion(list, "a", "ArrowDown"), "b");
  assert.equal(neighbourRegion(list, "a", "Tab"), null);
  assert.equal(neighbourRegion([], null, "ArrowRight"), null);
});

test("a rota é descrita pelas duas regiões", () => {
  assert.equal(routeName({ from_region_id: "a", to_region_id: "b", label: "trilha" }, regions), "Alfa e Beta: trilha");
});

test("o jogador usa só a função filtrada e a edição exige a versão", () => {
  const calls = [];
  const chain = new Proxy({}, { get: (_, method) => (...args) => { calls.push([method, ...args]); return chain; } });
  const db = { from: (table) => { calls.push(["from", table]); return chain; }, rpc: (...args) => { calls.push(["rpc", ...args]); return chain; } };
  data.playerView(db, "c1");
  assert.deepEqual(calls, [["rpc", "narrative_map_player_view", { p_campaign: "c1" }]]);
  calls.length = 0;
  data.updateRow(db, "region", "c1", "r1", 4, { name: "n" });
  assert.ok(calls.some(([method, column, value]) => method === "eq" && column === "version" && value === 4));
});

test("o mapa nasce vazio: nenhuma migração nem tela traz conteúdo do manual", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20270115100500_narrative_map.sql", import.meta.url), "utf8");
  assert.doesNotMatch(sql, /insert\s+into/i);
  const panel = readFileSync(new URL("../components/narrative-map-panel.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(panel, /Sinalizador|Arys|Quézza/);
  assert.match(panel, /SystemCredit systemKey="shadowlords"/);
});
