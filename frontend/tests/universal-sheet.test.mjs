import assert from "node:assert/strict";
import test from "node:test";

import { dndHandWarnings, fromUniversalText, toUniversal, toUniversalVault } from "../lib/universal-sheet.ts";
import { createSheetBackup, toBackupFields } from "../lib/sheet-backup.ts";
import { fieldOptions } from "../../shared/rules/sheet-creation.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";

/** Ficha montada a partir do starter real, com os obrigatórios preenchidos. */
function sheetOf(starter, fields = toBackupFields(starter.template.fields)) {
  const values = { ...starter.values };
  for (const field of starter.template.fields) {
    const current = values[field.id];
    const empty = current === undefined || current === "" || current === false || (Array.isArray(current) && !current.length);
    if (!field.required || ["formula", "roll"].includes(field.kind) || !empty) continue;
    values[field.id] = field.kind === "select" ? fieldOptions(starter.template, field, values)[0] : field.kind === "collection" ? ["Item"] : field.kind === "checkbox" ? true : field.kind === "number" ? field.min ?? 1 : "Texto";
  }
  return createSheetBackup({
    name: `Ficha ${starter.id}`, template: { name: starter.template.name, version: starter.template.version, fields }, values,
    effects: [{ id: "e1", label: "Ferido", delta: -2, enabled: false, applies_to_tags: ["fisico"], exempt_tags: ["social"], remaining_scenes: 1, source_note: "nota" }],
    inventory: [
      { name: "Estaca", category: "weapon", quantity: 2, resource_cost: 1, damage_bonus: 2, damage_type: "aggravated", protection: 0, notes: "n", acquired: true, equipped: true, sort_order: 0, custom_values: { peso: 1 } },
      { name: "Colete", category: "armor", quantity: 1, resource_cost: 2, damage_bonus: 0, damage_type: "superficial", protection: 2, notes: "", acquired: true, equipped: true, sort_order: 1 },
    ],
  });
}
const read = (value) => fromUniversalText(JSON.stringify(value));
const item = (extra = {}) => ({ name: "Adaga", category: "weapon", quantity: 1, notes: "", acquired: true, equipped: true, sort_order: 0, data: { hands_used: 1 }, ...extra });
const dnd = (extra = {}, block = {}) => ({
  format: "rpg-nexus-universal", format_version: 1, name: "Brenna", system: { id: "dnd5e", block_version: 1 },
  inventory: [item()], effects: [], block: { edition: "srd-5.2.1", abilities: { str: 16 }, futuro: [{ x: null }], ...block }, ...extra,
});

test("os nove sistemas fazem ida e volta sem perda", () => {
  assert.equal(SYSTEM_STARTERS.length, 9);
  for (const starter of SYSTEM_STARTERS) {
    const backup = sheetOf(starter);
    const document = toUniversal(backup);
    assert.equal(document.system.id, starter.template.system_key, starter.id);
    assert.equal(document.block.template.rules_profile_version, starter.template.rules_profile_version ?? undefined);
    assert.equal(document.inventory[0].data.damage_bonus, 2);
    const [result] = read(document);
    assert.equal(result.kind, "sheet", starter.id);
    assert.deepEqual(result.backup, backup, starter.id);
    assert.deepEqual(toUniversal(result.backup, result.system), document, starter.id);
  }
});

test("modelo sem system_key vira nexus-custom; origem conhecida é mantida na volta", () => {
  const field = { id: "nome", label: "Nome", kind: "text", required: true, options: [], expression: null };
  const custom = createSheetBackup({ name: "Livre", template: { name: "Meu", version: 2, fields: [field] }, values: { nome: "Livre" }, effects: [] });
  const document = toUniversal(custom);
  assert.equal(document.system.id, "nexus-custom");
  assert.deepEqual(document.inventory, []);
  const [result] = read(document);
  assert.deepEqual(result.backup, custom);
  const hunter = { ...document, system: { id: "hunter", block_version: 1 } };
  const [kept] = read(hunter);
  assert.deepEqual(toUniversal(kept.backup, kept.system), hunter);
  const old = sheetOf(SYSTEM_STARTERS.find((s) => s.id === "hunter"));
  const stripped = { ...old, template: { ...old.template, fields: old.template.fields.map(({ min, max, max_items, max_length, min_items, item_options, paired_with, private: hidden, ...rest }) => rest) } };
  assert.equal(toUniversal(createSheetBackup(stripped)).system.id, "hunter");
});

test("cofre misto: nove sistemas, personalizado, D&D e sistema desconhecido", () => {
  const unknown = { ...dnd(), system: { id: "outro-jogo", block_version: 3 }, name: "Estranho" };
  const documents = [...SYSTEM_STARTERS.map((s) => toUniversal(sheetOf(s))), dnd(), unknown];
  const vault = toUniversalVault(documents);
  const results = read(vault);
  assert.deepEqual(results.map((r) => r.kind), [...Array(9).fill("sheet"), "preserved", "preserved"]);
  assert.deepEqual(toUniversalVault(results.map((r) => r.kind === "sheet" ? toUniversal(r.backup, r.system) : r.document)), vault);
  assert.throws(() => toUniversalVault(Array(51).fill(dnd())), /50/);
  assert.throws(() => read({ ...vault, format_version: 2 }), /versão 2/i);
});

test("desconhecidos são guardados intactos, com o motivo", () => {
  const cases = [
    [{ ...dnd(), system: { id: "outro-jogo", block_version: 1 } }, /outro-jogo/],
    [{ ...dnd(), system: { id: "hunter", block_version: 2 } }, /versão 2.*versão 1|2.*1/],
    [{ ...dnd(), system: { id: "dnd5e", block_version: 7 } }, /7/],
    [dnd({}, { edition: "srd-5.1" }), /srd-5\.1/],
    [dnd(), /modelo de D&D/],
  ];
  for (const [document, reason] of cases) {
    const [result] = read(document);
    assert.equal(result.kind, "preserved");
    assert.match(result.reason, reason);
    assert.deepEqual(result.document, document);
  }
});

test("D&D: duas armas e quatro mãos sem aviso; três mãos ocupadas avisa sem desequipar", () => {
  const two = [item(), item({ name: "Espada", sort_order: 1 })];
  assert.deepEqual(read(dnd({ inventory: two }))[0].warnings, []);
  const three = [...two, item({ name: "Escudo", category: "armor", sort_order: 2, data: { hands_used: 1, armor_kind: "shield" } })];
  const [over] = read(dnd({ inventory: three }));
  assert.equal(over.warnings.length, 1);
  assert.match(over.warnings[0], /3 mãos.*2/);
  assert.deepEqual(over.document.inventory, three);
  assert.deepEqual(read(dnd({ inventory: three }, { hands: 4 }))[0].warnings, []);
  const plate = (name, kind, order) => item({ name, category: "armor", sort_order: order, data: { hands_used: 0, armor_kind: kind } });
  assert.match(dndHandWarnings(dnd({ inventory: [plate("A", "heavy", 0), plate("B", "light", 1)] })).join(), /armadura corporal/);
  assert.match(dndHandWarnings(dnd({ inventory: [plate("A", undefined, 0)] })).join(), /armor_kind/);
  assert.match(dndHandWarnings(dnd({ inventory: [item({ data: {} })] })).join(), /Adaga.*hands_used/);
  assert.match(dndHandWarnings(dnd({ inventory: three }, { hands: "4" })).join(), /hands/);
  assert.deepEqual(dndHandWarnings(dnd({ inventory: [item({ equipped: false, data: {} })] })), []);
  assert.deepEqual(read(dnd({ inventory: [item({ category: "equipment", name: "Tocha" })] }))[0].warnings, []);
});

test("arquivos hostis ou fora do formato são recusados", () => {
  const good = JSON.stringify(dnd());
  for (const key of ["__proto__", "constructor", "prototype"]) assert.throws(() => fromUniversalText(good.replace('"futuro"', `"${key}":{"a":1},"futuro"`)), /proibida/, key);
  let deep = 1;
  for (let i = 0; i < 30; i += 1) deep = [deep];
  assert.throws(() => read(dnd({}, { deep })), /profundidade/);
  assert.throws(() => read(dnd({}, { big: "x".repeat(1_100_000) })), /1 MB/);
  assert.throws(() => fromUniversalText(" ".repeat(50 * 1_048_576 + 1)), /50 MB/);
  assert.throws(() => fromUniversalText(good.replace('"str":16', '"str":1e999')), /número/i);
  assert.throws(() => fromUniversalText(good.replace('"str":16', '"str":12345678901234567890')), /número/i);
  assert.throws(() => read(dnd({ owner_id: "x" })), /owner_id/);
  // Cabe no backup e passa de 1 MB só com o envelope: exportar geraria um arquivo que a importação recusa.
  const withNotes = (length) => createSheetBackup({ name: "Grande", template: { name: "Meu", version: 1, fields: [{ id: "nome", label: "Nome", kind: "text", required: false, options: [], expression: null }] }, values: {}, effects: [],
    inventory: Array.from({ length: 500 }, (_, index) => ({ name: `Item ${index}`, category: "equipment", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "x".repeat(length), acquired: true, equipped: false, sort_order: index })) });
  const big = withNotes(100 + Math.floor((1_048_576 - JSON.stringify(withNotes(100)).length) / 500));
  assert.throws(() => toUniversal(big), /1 MB/);
  assert.throws(() => read(dnd({ inventory: [item({ price: 1 })] })), /price/);
  assert.throws(() => read(dnd({ inventory: [item({ acquired: false })] })), /adquirid/);
  assert.throws(() => read(dnd({ inventory: [item({ data: { nested: { a: 1 } } })] })), /atributo/);
  assert.throws(() => read(dnd({ effects: [{ id: "a" }] })), /Efeito/);
  assert.throws(() => read(dnd({ system: { id: "D&D", block_version: 1 } })), /system\.id/);
  assert.throws(() => read(dnd({ format_version: 9 })), /versão 9/i);
  assert.throws(() => read(dnd({ block: [] })), /block/);
  assert.equal(fromUniversalText("{}"), null);
  assert.equal(fromUniversalText("nada"), null);
});

test("bloco do Nexus usa o validador do backup e não perde valor em silêncio", () => {
  const document = toUniversal(sheetOf(SYSTEM_STARTERS.find((s) => s.id === "vampire-v5")));
  const change = (edit) => { const copy = structuredClone(document); edit(copy); return () => read(copy); };
  assert.throws(change((d) => { d.block.values.forca = "dois"; }), /Força/);
  assert.throws(change((d) => { d.block.values.disciplina_inicial = "Par inexistente"; }), /disciplina_inicial/);
  assert.throws(change((d) => { d.block.extra = 1; }), /extra/);
  assert.throws(change((d) => { d.inventory[0].data.name = "Outro"; }), /name/);
  assert.throws(change((d) => { d.inventory[0].data.resource_cost = 99; }), /resource_cost/);
});

test("data.companion escalar em sistema desconhecido segue o contrato da versão 1", () => {
  for (const companion of ["familiar", false, 3, ["a", "b"]]) {
    const document = { ...dnd(), system: { id: "outro-jogo", block_version: 1 }, inventory: [{ name: "Gato", category: "animal", quantity: 1, notes: "", acquired: true, equipped: false, sort_order: 0, data: { companion } }] };
    const [result] = read(document);
    assert.equal(result.kind, "preserved");
    assert.deepEqual(result.document.inventory[0].data, { companion });
    // Nos sistemas do Nexus a chave continua sendo o perfil tipado.
    assert.throws(() => read({ ...toUniversal(createSheetBackup({ name: "n", template: { name: "M", version: 1, fields: [{ id: "nome", label: "Nome", kind: "text", required: false, options: [], expression: null }] }, values: {}, effects: [] })), inventory: [{ ...document.inventory[0], data: { companion, resource_cost: 0, damage_bonus: 0, protection: 0 } }] }), /perfil/);
  }
  assert.throws(() => read({ ...dnd(), inventory: [{ name: "Gato", category: "animal", quantity: 1, notes: "", acquired: true, equipped: false, sort_order: 0, data: { companion: null } }] }), /atributo/);
});
