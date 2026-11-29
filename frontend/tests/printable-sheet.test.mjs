import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { createSheetPdf, readSheetPdf } from "../lib/sheet-pdf.ts";
import { validateBackup } from "../lib/sheet-backup.ts";
import { printableSheetHtml } from "../lib/printable-sheet.ts";

function backup(inventory) {
  return {
    format: "rpg-nexus-sheet", format_version: 1, name: "Lia",
    template: { name: "Modelo", version: 1, fields: [] },
    values: {}, effects: [], inventory,
  };
}
const base = { quantity: 1, resource_cost: 0, protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0 };

test("ficha impressa mostra o tipo de dano das armas", () => {
  const html = printableSheetHtml(backup([
    { ...base, name: "Faca", category: "weapon", damage_bonus: 1, damage_type: "aggravated" },
    { ...base, name: "Taco", category: "weapon", damage_bonus: 2 },
  ]));
  assert.match(html, /dano \+1 \(Agravado\)/);
  assert.match(html, /dano \+2 \(Superficial\)/);
});

test("itens que não são armas não ganham tipo de dano", () => {
  const html = printableSheetHtml(backup([{ ...base, name: "Colete", category: "armor", damage_bonus: 0, protection: 2 }]));
  assert.doesNotMatch(html, /Superficial|Agravado/);
});

test("PDF export preserves the editable sheet and inventory", async () => {
  const input = backup([{ ...base, name: "Faca", category: "weapon", damage_bonus: 1, damage_type: "aggravated" }]);
  input.name = "Lía 東京";
  input.template.fields = [{ id: "nome", kind: "text", label: "Nome", required: true, options: [], expression: null }];
  input.values = { nome: input.name };
  const expected = validateBackup(input);

  const pdf = await createSheetPdf(input);
  const saved = new File([pdf], "ficha.pdf", { type: "application/pdf" });
  assert.ok((await PDFDocument.load(pdf)).getPageCount() > 0);
  assert.equal(JSON.stringify((await readSheetPdf(saved))[0]), JSON.stringify(expected));
});

test("PDF import rejects a JSON file with a .pdf extension and PDFs without Atlas data", async () => {
  await assert.rejects(() => readSheetPdf(new File(["{}"], "ficha.pdf")), /PDF válido/);
  const plain = await PDFDocument.create();
  plain.addPage();
  const pdf = new File([await plain.save()], "outro.pdf", { type: "application/pdf" });
  await assert.rejects(() => readSheetPdf(pdf), /não contém dados de ficha/);
});
