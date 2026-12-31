import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { ONE_RING_RITES, RITE_DISCIPLINES, catalogKey, catalogRites, filterRites } from "../../shared/one-ring/rites.ts";
import * as data from "../lib/data/one-ring-rites.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20270115100400_one_ring_rites.sql", import.meta.url), "utf8");

test("o catálogo tem os 11 ritos, seis próprios com página e cinco originais", () => {
  assert.equal(ONE_RING_RITES.length, 11);
  const own = ONE_RING_RITES.filter((rite) => rite.origin === "drive");
  assert.equal(own.length, 6);
  for (const rite of own) assert.match(rite.reference, /^O Sino que Chama Nomes, p\. \d+$/);
  for (const rite of ONE_RING_RITES.filter((item) => item.origin === "veyra-original")) assert.match(rite.reference, /original/i);
  assert.equal(new Set(ONE_RING_RITES.map((rite) => rite.id)).size, 11);
  for (const rite of ONE_RING_RITES) assert.ok(RITE_DISCIPLINES.includes(rite.discipline));
});

test("o código não publica endereço do Drive", () => {
  const source = readFileSync(new URL("../../shared/one-ring/rites.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /https?:\/\/|drive\.google/);
});

test("o banco aceita como favorito exatamente os ritos do catálogo", () => {
  const list = /catalog_rite_id in \(([^)]*)\)/.exec(sql)[1];
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map((match) => match[1]).sort(), ONE_RING_RITES.map((rite) => rite.id).sort());
});

test("busca ignora acento, filtra disciplina e favoritos", () => {
  const rites = catalogRites();
  assert.deepEqual(filterRites(rites, { query: "bencao" }).map((rite) => rite.name), ["Bênção de Abrigo"]);
  assert.equal(filterRites(rites, { discipline: "abrigo" }).length, 2);
  const favorites = new Set([catalogKey("selo-de-bronze")]);
  assert.deepEqual(filterRites(rites, { onlyFavorites: true, favorites }).map((rite) => rite.name), ["Selo de Bronze"]);
  assert.equal(filterRites(rites, { onlyFavorites: true, favorites, discipline: "abrigo" }).length, 0);
  assert.equal(filterRites(rites, {}).length, 11);
});

test("favorito grava na coluna do tipo e a edição exige a versão", () => {
  const calls = [];
  const chain = new Proxy({}, { get: (_, method) => (...args) => { calls.push([method, ...args]); return chain; } });
  const db = { from: (table) => { calls.push(["from", table]); return chain; } };
  data.addRiteFavorite(db, "c1", "campanha:abc");
  assert.deepEqual(calls.at(-1), ["insert", { campaign_id: "c1", campaign_rite_id: "abc" }]);
  data.addRiteFavorite(db, "c1", "catalogo:selo-de-bronze");
  assert.deepEqual(calls.at(-1), ["insert", { campaign_id: "c1", catalog_rite_id: "selo-de-bronze" }]);
  assert.throws(() => data.addRiteFavorite(db, "c1", "outro:x"), /Rito desconhecido/);
  calls.length = 0;
  data.updateCampaignRite(db, "c1", "r1", 3, { name: "n" });
  assert.ok(calls.some(([method, column, value]) => method === "eq" && column === "version" && value === 3));
});
