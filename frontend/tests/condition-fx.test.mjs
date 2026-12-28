import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import sharp from "sharp";
import { CONDITION_FX } from "../../shared/condition-fx/catalog.ts";

const root = new URL("../../", import.meta.url);
// Ids do pacote anterior de condições, para nenhum arquivo colidir na junção.
const EXISTING = ["bleeding", "poisoned", "stunned", "slowed", "rage", "burning"];

test("catálogo tem os 20 Estados, com ids únicos e novos", () => {
  const ids = CONDITION_FX.map((fx) => fx.id);
  assert.equal(ids.length, 20);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(CONDITION_FX.map((fx) => fx.label)).size, ids.length);
  assert.deepEqual(ids.filter((id) => EXISTING.includes(id)), []);
  for (const fx of CONDITION_FX) assert.ok(fx.still >= 0 && fx.still < fx.frames, fx.id);
});

test("cada folha existe igual na web e no celular, com o tamanho do catálogo e até 45 KiB", async () => {
  for (const fx of CONDITION_FX) {
    const [web, mobile] = await Promise.all(["frontend", "mobile"].map((app) => readFile(new URL(`${app}/public${fx.src}`, root))));
    assert.ok(web.equals(mobile), fx.id);
    assert.ok(web.length <= 45 * 1024, fx.id);
    const { width, height, hasAlpha } = await sharp(web).metadata();
    assert.deepEqual([width, height, hasAlpha], [fx.frameW * fx.frames, fx.frameH, true], fx.id);
  }
  for (const app of ["frontend", "mobile"]) {
    const files = await readdir(new URL(`${app}/public/condition-fx/`, root));
    assert.equal(files.length, CONDITION_FX.length, app);
  }
});
