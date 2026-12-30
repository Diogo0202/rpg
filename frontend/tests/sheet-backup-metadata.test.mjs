import assert from "node:assert/strict";
import { test } from "node:test";
import { createSheetBackup, mechanicallyEquivalentFields, parseBackupText, toBackupFields, validateBackup, validateInventory } from "../lib/sheet-backup.ts";
import { evaluateOneRing } from "../../shared/one-ring/creation.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { fromUniversalText, toUniversal } from "../lib/universal-sheet.ts";
import { ringInput } from "./one-ring-fixture.mjs";

const field = { id: "nome", label: "Nome", kind: "text", required: true, options: [], expression: null };

test("backup round trip preserves dynamic inventory values", () => {
  const doc = createSheetBackup({ name: "Mara", template: { name: "Original", version: 1, fields: [field] }, values: { nome: "Mara" }, effects: [], inventory: [{ name: "Corda", category: "equipment", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0, custom_values: { peso: 2, tags: ["leve"], fragil: false } }] });
  assert.deepEqual(parseBackupText(JSON.stringify(doc))[0].inventory[0].custom_values, { peso: 2, tags: ["leve"], fragil: false });
  assert.throws(() => validateBackup({ ...doc, inventory: [{ ...doc.inventory[0], custom_values: { peso: { execute: "code" } } }] }), /atributo/i);
});

test("backup carries weapon damage type and defaults older items to superficial", () => {
  const weapon = { name: "Estaca", category: "weapon", quantity: 1, resource_cost: 0, damage_bonus: 2, protection: 0, notes: "", acquired: true, equipped: true, sort_order: 0 };
  const doc = createSheetBackup({ name: "Mara", template: { name: "Original", version: 1, fields: [field] }, values: { nome: "Mara" }, effects: [], inventory: [{ ...weapon, damage_type: "aggravated" }, { ...weapon, name: "Faca antiga", equipped: false }] });
  const restored = parseBackupText(JSON.stringify(doc))[0].inventory;
  assert.equal(restored[0].damage_type, "aggravated");
  assert.equal(restored[1].damage_type, "superficial");
  assert.throws(() => validateBackup({ ...doc, inventory: [{ ...weapon, damage_type: "lethal" }] }), /tipo de dano/i);
});

test("ignora somente metadados de apresentação do template aprovado", () => {
  const approved = [{ ...field, creation_step: "identity", identity_kind: "origin", character_name: true }];
  assert.equal(mechanicallyEquivalentFields(approved, [field]), true);
  assert.equal(mechanicallyEquivalentFields([{ ...field, creation_step: "story" }], [field]), true);
});

test("diferenças em required, options ou propriedades desconhecidas continuam incompatíveis", () => {
  assert.equal(mechanicallyEquivalentFields([{ ...field, required: false }], [field]), false);
  assert.equal(mechanicallyEquivalentFields([{ ...field, options: ["A"] }], [field]), false);
  assert.equal(mechanicallyEquivalentFields([{ ...field, custom_rule: "x" }], [field]), false);
  assert.equal(mechanicallyEquivalentFields([{ ...field, creation_step: "identity", custom_rule: "x" }], [field]), false);
});

test("preserva a ordem dos campos", () => {
  assert.equal(mechanicallyEquivalentFields([field, { ...field, id: "vigor" }], [{ ...field, id: "vigor" }, field]), false);
});

test("backup v1 legado mantém seis chaves por campo e continua importável", () => {
  const legacy = createSheetBackup({
    name: "Lia",
    template: { name: "Modelo", version: 1, fields: [field] },
    values: { nome: "Lia" },
    effects: [],
  });
  assert.deepEqual(Object.keys(legacy.template.fields[0]).sort(), ["expression", "id", "kind", "label", "options", "required"]);
  assert.deepEqual(parseBackupText(JSON.stringify(legacy)), [legacy]);
  assert.deepEqual(validateBackup(legacy).template.fields, [field]);
});

test("O Um Anel equipa armadura, elmo, escudo e itens úteis; os outros mantêm um por categoria", () => {
  const starter = SYSTEM_STARTERS.find((item) => item.id === "one-ring").template;
  const hero = evaluateOneRing({ ...ringInput(), anel_elmo: true, anel_escudo: "buckler", anel_itens_uteis: ["awe:Amuleto de família"] });
  const inventory = hero.inventory.map((item, index) => ({ ...item, resource_cost: 0, damage_type: "superficial", notes: "", sort_order: index }));
  assert.equal(inventory.filter((item) => item.equipped && item.category === "armor").length, 2);
  assert.ok(inventory.some((item) => item.equipped && item.category === "equipment"));
  const backup = (template) => createSheetBackup({ name: "Herói", template: { name: template.name, version: template.version, fields: toBackupFields(template.fields) }, values: Object.fromEntries(Object.entries(hero.values).filter(([id]) => template.fields.some((field) => field.id === id))), effects: [], inventory });
  assert.equal(backup(starter).inventory.length, inventory.length);
  assert.equal(validateInventory(inventory, true).length, inventory.length);
  const [again] = fromUniversalText(JSON.stringify(toUniversal(backup(starter))));
  assert.deepEqual(again.backup, backup(starter));
  assert.throws(() => validateInventory(inventory, false), /único por categoria/);
  assert.throws(() => backup({ ...starter, version: 2 }), /único por categoria/);
  assert.throws(() => backup({ ...starter, fields: starter.fields.filter((field) => field.id !== "anel_elmo") }), /único por categoria/);
  assert.throws(() => validateInventory([{ ...inventory[0], acquired: false }], true), /adquirid/);
});
