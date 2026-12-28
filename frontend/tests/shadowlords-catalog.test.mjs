import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  SHADOWLORDS_ARMOR, SHADOWLORDS_BLESSINGS, SHADOWLORDS_CURSES, SHADOWLORDS_EQUIPMENT,
  SHADOWLORDS_INVENTORY_SCHEMA, SHADOWLORDS_SPELLS, SHADOWLORDS_WEAPONS,
} from "../../shared/rules/shadowlords-catalog.ts";
import { INVENTORY_PRESETS_BY_SYSTEM, inventoryPresets } from "../../shared/rules/inventory-presets.ts";
import { SHADOWLORDS_OCCUPATIONS, SHADOWLORDS_SKILLS } from "../../shared/rules/shadowlords-creation-data.ts";

const unique = (rows) => assert.equal(new Set(rows.map((row) => row.name)).size, rows.length);
const bySource = (rows, source) => rows.filter((row) => row.source === source).length;

test("counts match the book pages and the house documents", () => {
  assert.equal(bySource(SHADOWLORDS_WEAPONS, "manual"), 26); // p.53
  assert.equal(bySource(SHADOWLORDS_WEAPONS, "casa"), 24);
  assert.equal(bySource(SHADOWLORDS_ARMOR, "manual"), 5); // p.54
  assert.equal(bySource(SHADOWLORDS_ARMOR, "casa"), 14);
  assert.equal(bySource(SHADOWLORDS_EQUIPMENT, "manual"), 36); // p.55
  assert.equal(bySource(SHADOWLORDS_EQUIPMENT, "casa"), 19);
  assert.equal(SHADOWLORDS_SPELLS.length, 36); // p.58-59
  assert.equal(SHADOWLORDS_BLESSINGS.length, 38);
});

test("names are unique and weapons use real skills and dice", () => {
  for (const rows of [SHADOWLORDS_WEAPONS, SHADOWLORDS_ARMOR, SHADOWLORDS_EQUIPMENT, SHADOWLORDS_SPELLS, SHADOWLORDS_BLESSINGS]) unique(rows);
  unique([...SHADOWLORDS_WEAPONS, ...SHADOWLORDS_ARMOR, ...SHADOWLORDS_EQUIPMENT]);
  for (const weapon of SHADOWLORDS_WEAPONS) {
    assert.ok([1, 2, 3, ...(weapon.source === "casa" ? [4] : [])].includes(weapon.dice), weapon.name);
    assert.ok(weapon.skills.length > 0, weapon.name);
    for (const skill of weapon.skills) assert.ok(SHADOWLORDS_SKILLS.includes(skill), `${weapon.name}: ${skill}`);
  }
});

test("every occupation weapon is in the catalog", () => {
  const names = new Set(SHADOWLORDS_WEAPONS.map((weapon) => weapon.name));
  for (const occupation of SHADOWLORDS_OCCUPATIONS)
    for (const weapon of occupation.weapons) assert.ok(names.has(weapon), `${occupation.name}: ${weapon}`);
});

test("curse bands cover the 36 d66 results once and match the backend fixture", async () => {
  for (let tens = 1; tens <= 6; tens += 1)
    for (let ones = 1; ones <= 6; ones += 1) {
      const roll = tens * 10 + ones;
      assert.equal(SHADOWLORDS_CURSES.filter((band) => band.min <= roll && roll <= band.max).length, 1, String(roll));
    }
  const fixture = await readFile(new URL("../../backend/tests/fixtures/shadowlords_curses.json", import.meta.url), "utf8");
  assert.deepEqual(JSON.parse(fixture), SHADOWLORDS_CURSES);
  const backend = await readFile(new URL("../../backend/app/domain/shadowlords.py", import.meta.url), "utf8");
  for (const band of SHADOWLORDS_CURSES) assert.ok(backend.includes(`(${band.min}, "${band.effect}")`), String(band.min));
});

test("presets respect the inventory schema and the item limits", () => {
  assert.deepEqual(inventoryPresets("one-ring"), []);
  assert.deepEqual(inventoryPresets("constructor"), []);
  assert.deepEqual(inventoryPresets(undefined), []);
  const fields = new Map(SHADOWLORDS_INVENTORY_SCHEMA.map((field) => [field.id, field]));
  const presets = INVENTORY_PRESETS_BY_SYSTEM.shadowlords;
  assert.equal(presets.length, SHADOWLORDS_WEAPONS.length + SHADOWLORDS_ARMOR.length + SHADOWLORDS_EQUIPMENT.length);
  for (const item of presets) {
    assert.ok(item.name.length <= 160 && item.notes.length <= 4000, item.name);
    assert.ok(Number.isInteger(item.protection) && item.protection >= 0 && item.protection <= 10, item.name);
    for (const [id, value] of Object.entries(item.custom_values)) {
      const field = fields.get(id);
      assert.ok(field, `${item.name}: ${id}`);
      if (field.kind === "number") assert.ok(value >= field.min && value <= field.max, `${item.name}: ${id}`);
      else if (field.kind === "select") assert.ok(field.options.includes(value), `${item.name}: ${id}`);
      else assert.ok(typeof value === "string" && value.length <= field.max_length, `${item.name}: ${id}`);
    }
  }
});
