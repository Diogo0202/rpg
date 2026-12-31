import assert from "node:assert/strict";
import { test } from "node:test";

import { createEmptyDocument, houseStructures, validateMapDocument } from "../lib/map-document.ts";
import { copySelection, duplicateSelection, pasteClip } from "../lib/map-editing.ts";
import { rectanglePoints } from "../lib/map-geometry.ts";

const SHEET = "11111111-1111-4111-8111-111111111111";
const ENTITY = "22222222-2222-4222-8222-222222222222";

function source() {
  const document = createEmptyDocument("one-ring");
  const house = houseStructures(rectanglePoints([1000, 1000], [3000, 3000]), "stone", "wood_planks", 70);
  document.structures.push(...house, { id: "d1", type: "door", wall_id: house[1].id, at: .25, width: 300, style: "wooden", state: "closed" });
  document.pins.push(
    { id: "p-heroi", kind: "character", label: "Herói", x: 1500, y: 1500, gm_only: false, sheet_id: SHEET, portrait_path: "a/b/c.webp" },
    { id: "p-chefe", kind: "npc", label: "Chefe", x: 2500, y: 2200, gm_only: true, entity_id: ENTITY, notes: "segredo" },
    { id: "p-fora", kind: "item", label: "Fora", x: 8000, y: 6000, gm_only: false },
  );
  return { document, ids: new Set([house[0].id, "p-heroi", "p-chefe"]) };
}
const all = { sheets: new Set([SHEET]), entities: new Set([ENTITY]) };
const none = { sheets: new Set(), entities: new Set() };
const pinsOf = (result) => result.document.pins.filter((pin) => result.ids.includes(pin.id));

test("duplicar leva os pins selecionados, com ids novos e a mesma posição relativa", () => {
  const { document, ids } = source();
  const result = duplicateSelection(document, ids, 300);
  const pins = pinsOf(result);
  assert.deepEqual(pins.map((pin) => [pin.label, pin.x, pin.y, pin.sheet_id, pin.entity_id]),
    [["Herói", 1800, 1800, SHEET, undefined], ["Chefe", 2800, 2500, undefined, ENTITY]]);
  assert.ok(pins.every((pin) => !["p-heroi", "p-chefe"].includes(pin.id)));
  assert.equal(result.document.pins.length, 5);
  assert.equal(result.document.structures.length, 6, "piso, muro e porta copiados");
  assert.equal(result.unlinked, 0);
  assert.equal(validateMapDocument(result.document), "");
});

test("colar em outra campanha não leva ficha, entidade nem retrato", () => {
  const { document, ids } = source();
  const clip = copySelection(document, ids, "mapa-a");
  const target = createEmptyDocument("one-ring");
  const result = pasteClip(target, clip, none, 0);
  assert.equal(result.unlinked, 2);
  assert.deepEqual(pinsOf(result).map((pin) => [pin.kind, pin.label, pin.sheet_id, pin.entity_id, pin.portrait_path, pin.x]),
    [["npc", "Herói", undefined, undefined, undefined, 1500], ["npc", "Chefe", undefined, undefined, undefined, 2500]]);
  const text = JSON.stringify(result.document);
  assert.ok(!text.includes(SHEET) && !text.includes(ENTITY) && !text.includes("webp"));
  assert.equal(validateMapDocument(result.document), "");
});

test("colar na mesma campanha mantém os vínculos que ela lê", () => {
  const { document, ids } = source();
  const result = pasteClip(createEmptyDocument(null), copySelection(document, ids, "mapa-a"), all, 0);
  assert.equal(result.unlinked, 0);
  assert.deepEqual(pinsOf(result).map((pin) => pin.kind), ["character", "npc"]);
});

test("na borda o conjunto inteiro encolhe o passo, sem deformar", () => {
  const { document } = source();
  const clip = copySelection(document, new Set(["p-fora", "p-heroi"]), "m");
  const [first, second] = pinsOf(pasteClip(document, clip, all, 5000));
  assert.deepEqual([second.x - first.x, second.y - first.y], [6500, 4500]);
  assert.ok(second.x <= 10000 && second.y <= document.height);
});

test("porta copiada sem o muro não vai para outro mapa, e o limite de pins é respeitado", () => {
  const { document } = source();
  const clip = copySelection(document, new Set(["d1", "p-heroi"]), "m");
  assert.equal(pasteClip(createEmptyDocument(null), clip, all, 0).document.structures.length, 0);
  const full = createEmptyDocument(null);
  full.pins = Array.from({ length: 300 }, (_, i) => ({ id: `x${i}`, kind: "item", label: "x", x: 1, y: 1, gm_only: false }));
  const refused = pasteClip(full, clip, all, 0);
  assert.match(refused.problem, /300 pins/);
  assert.equal(refused.document, full);
});
