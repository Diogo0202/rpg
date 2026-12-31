import assert from "node:assert/strict";
import { test } from "node:test";

import atlas from "../data/atlas-equipment.json" with { type: "json" };
import { companionFromNotes, companionFromProfile, validateCompanion } from "../../shared/rules/companion.ts";
import { moveId } from "../lib/use-drag-order.ts";
import { printableCompanionHtml } from "../lib/printable-companion.ts";
import { createSheetBackup, parseBackupText } from "../lib/sheet-backup.ts";
import { fromUniversalText, toUniversal } from "../lib/universal-sheet.ts";

const wolf = { species: "Canino", strength: 3, dexterity: 3, stamina: 3, health: 5, damage_taken: 2, speed: "Trilha", attack: "Mordida +1", traits: ["Matilha"] };

test("o contrato do perfil recusa o que o banco recusa", () => {
  assert.deepEqual(validateCompanion(wolf), wolf);
  assert.deepEqual(validateCompanion({ species: "Carroça" }), { species: "Carroça" });
  for (const bad of [{}, null, [], { cor: "x" }, { strength: "3" }, { strength: 1.5 }, { health: 101 }, { strength: -1 }, { health: 3, damage_taken: 4 }, { damage_taken: 1 },
    { species: "x".repeat(121) }, { attack: "x".repeat(301) }, { traits: [1] }, { traits: [""] }, { traits: Array(21).fill("a") }]) {
    assert.throws(() => validateCompanion(bad), JSON.stringify(bad));
  }
});

test("tamanho dos textos conta ponto de código, como o char_length do banco", () => {
  const wolves = "🐺";
  assert.doesNotThrow(() => validateCompanion({ species: wolves.repeat(120), speed: wolves.repeat(160), attack: wolves.repeat(300), traits: [wolves.repeat(160)] }));
  for (const bad of [{ species: wolves.repeat(121) }, { speed: wolves.repeat(161) }, { attack: wolves.repeat(301) }, { traits: [wolves.repeat(161)] }]) assert.throws(() => validateCompanion(bad));
});

test("perfil acima dos 8.192 bytes do jsonb é recusado", () => {
  const traits = Array(20).fill("界".repeat(160));
  assert.throws(() => validateCompanion({ species: "x", traits }), /8\.192/);
  // Texto do jsonb: {"species": "x", "traits": ["…", "…"]}. O limite vale com os espaços.
  const sized = (bytes) => {
    const profile = { species: "x", traits: Array(17).fill("界".repeat(157)) };
    const length = () => Buffer.byteLength(JSON.stringify(profile)) + 2 * 2 - 1 + profile.traits.length - 1;
    profile.traits.push("a".repeat(bytes - length() - 4));
    assert.equal(length(), bytes);
    return profile;
  };
  assert.doesNotThrow(() => validateCompanion(sized(8192)));
  assert.throws(() => validateCompanion(sized(8193)), /8\.192/);
});

test("todo perfil do arsenal vira perfil tipado, com o preço à parte", () => {
  const animals = atlas.filter((item) => item.animal_profile);
  assert.equal(animals.length, 9);
  for (const item of animals) {
    const typed = companionFromProfile(item.animal_profile);
    assert.ok(typed, item.id);
    const { price_label: price, ...expected } = item.animal_profile;
    assert.deepEqual(typed.companion, expected, item.id);
    assert.equal(typed.priceLabel, price ?? "", item.id);
  }
});

test("conversão das notas antigas preserva todo o restante do texto", () => {
  const profile = atlas.find((item) => item.id === "lobo-cinzento").animal_profile;
  const { price_label: price, ...expected } = profile;
  const pretty = `Lobo {de} guerra.\n${JSON.stringify(profile, null, 2)}\nFonte: Atlas\n\n  fim  `;
  assert.deepEqual(companionFromNotes(pretty), { companion: expected, notes: `Lobo {de} guerra.\nPreço de referência: ${price}\nFonte: Atlas\n\n  fim  ` });
  const imported = `Batedor.\nPerfil animal: ${JSON.stringify(expected)}\nId no Atlas: 1`;
  assert.deepEqual(companionFromNotes(imported), { companion: expected, notes: "Batedor.\nId no Atlas: 1" });
  assert.deepEqual(companionFromNotes(JSON.stringify(expected)), { companion: expected, notes: "" });
  assert.deepEqual(companionFromNotes(`antes\n${JSON.stringify(expected)}`), { companion: expected, notes: "antes" });
});

test("conversão recusa JSON desconhecido, ambíguo ou misturado à frase", () => {
  const known = JSON.stringify({ species: "Ave", health: 3 });
  for (const notes of [
    "sem perfil", '{"species":"Ave","cor":"azul"}', '{"health":3}', "{species: Ave}", `Meu corvo ${known}`, `${known} e mais texto`,
    `${known}\n${known}`, '{"species":"Ave","health":"3"}',
  ]) assert.equal(companionFromNotes(notes), null, notes);
});

test("impressão do companheiro escapa o texto, mantém a CSP e marca o dano", () => {
  const html = printableCompanionHtml({ name: "<img src=x>", category: "animal", owner: "A&B", notes: "</p><script>1</script>", companion: { ...wolf, attack: "\"mordida\"" } });
  assert.doesNotMatch(html, /<img|<script>/);
  assert.match(html, /default-src 'none'; script-src 'none'/);
  assert.match(html, /A&amp;B/);
  assert.match(html, /&quot;mordida&quot;/);
  assert.equal(html.match(/☒/g).length, 2);
  assert.equal(html.match(/☐/g).length, 3);
  assert.doesNotMatch(printableCompanionHtml({ name: "Carroça", category: "vehicle", owner: "Lia", notes: "", companion: { species: "Carroça" } }), /Vitalidade/);
});

const item = { name: "Lobo", category: "animal", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0 };
const sheet = (inventory) => ({
  name: "Lia", template: { name: "Modelo", version: 1, fields: [{ id: "nome", label: "Nome", kind: "text", required: false, options: [], expression: null }] },
  values: {}, effects: [], inventory,
});

test("backup e formato universal preservam o perfil; cópia antiga sem a chave continua válida", () => {
  const backup = createSheetBackup(sheet([{ ...item, companion: wolf }, { ...item, name: "Corda", category: "equipment" }]));
  const [first, second] = parseBackupText(JSON.stringify(backup))[0].inventory;
  assert.deepEqual(first.companion, wolf);
  assert.equal("companion" in second, false);
  assert.equal("companion" in createSheetBackup(sheet([item])).inventory[0], false);
  assert.equal("companion" in createSheetBackup(sheet([{ ...item, companion: null }])).inventory[0], false);
  const [universal] = fromUniversalText(JSON.stringify(toUniversal(backup)));
  const restored = universal.kind === "sheet" ? universal.backup.inventory[0] : { ...universal.document.inventory[0], ...universal.document.inventory[0].data };
  assert.deepEqual(restored.companion, wolf);
  assert.throws(() => createSheetBackup(sheet([{ ...item, category: "weapon", companion: wolf }])), /só animal/);
  assert.throws(() => createSheetBackup(sheet([{ ...item, companion: { cor: "x" } }])), /não existe/);
  const document = toUniversal(backup);
  document.inventory[0].data.companion = { health: 500 };
  assert.throws(() => fromUniversalText(JSON.stringify(document)), /inteiro de 0 a 100/);
  // Sistema desconhecido fica guardado sem conversão, mas o perfil continua validado.
  document.system.id = "outro-sistema";
  assert.throws(() => fromUniversalText(JSON.stringify(document)), /inteiro de 0 a 100/);
});

test("mover um item devolve a mesma lista quando nada muda", () => {
  const ids = ["a", "b", "c"];
  assert.deepEqual(moveId(ids, "c", 0), ["c", "a", "b"]);
  assert.deepEqual(moveId(ids, "a", 1), ["b", "a", "c"]);
  assert.equal(moveId(ids, "a", -1), ids);
  assert.equal(moveId(ids, "c", 3), ids);
  assert.equal(moveId(ids, "x", 0), ids);
});
