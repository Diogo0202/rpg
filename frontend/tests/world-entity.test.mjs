import assert from "node:assert/strict";
import { test } from "node:test";
import { NARRATOR_ONLY_DETAILS } from "../lib/generated-content.ts";
import { buildWorldPatch, emptyWorldForm, worldFormOf } from "../lib/world-entity.ts";

const generated = {
  id: "e-1", version: 3, kind: "npc", name: "Vigia do Cais",
  body: {
    description: "Resumo antigo.", role: "antagonist", source: "Gerador original RPG-Atlas",
    origin: { application_id: "a-1", source_kind: "generator" },
    generated: { kind: "enemy", name: "Vigia do Cais", summary: "Resumo antigo.", details: { role: "guardião" }, seed: 8, system: null },
  },
};

test("editar sem escolher não grava ameaça, criatura, sistema nem gancho", () => {
  const form = worldFormOf(generated);
  assert.equal(form.threat, "");
  assert.equal(form.creature, "");
  const { patch, error } = buildWorldPatch(generated, form);
  assert.equal(error, null);
  assert.deepEqual(patch, { name: "Vigia do Cais", kind: "npc", body: generated.body });
});

test("nome e descrição atualizam o conteúdo gerado e preservam a origem", () => {
  const { patch } = buildWorldPatch(generated, { ...worldFormOf(generated), name: " Vigia Velho ", description: "Novo resumo.", threat: "major" });
  assert.equal(patch.name, "Vigia Velho");
  assert.equal(patch.body.threat, "major");
  assert.equal("creature" in patch.body, false);
  assert.deepEqual(patch.body.origin, generated.body.origin);
  assert.deepEqual(patch.body.generated, { ...generated.body.generated, name: "Vigia Velho", summary: "Novo resumo." });
  assert.equal(patch.body.source, "Gerador original RPG-Atlas");
});

test("editar não deixa detalhe do narrador no corpo", () => {
  const leaked = { ...generated, body: { ...generated.body, generated: { ...generated.body.generated,
    details: { role: "guardião", secret: "s", story_hook: "g", weakness: "f", encounter_hook: "e", hook: "h", combat_block: {} } } } };
  const { patch } = buildWorldPatch(leaked, { ...worldFormOf(leaked), description: "Novo." });
  assert.deepEqual(patch.body.generated.details, { role: "guardião" });
  for (const key of NARRATOR_ONLY_DETAILS) assert.equal(key in patch.body, false, key);
});

test("campos de sistema seguem os limites do gerador", () => {
  const form = worldFormOf(generated);
  const added = buildWorldPatch(generated, { ...form, rows: [{ key: "Nível", value: "3" }] });
  assert.deepEqual(added.patch.body.generated.system, { name: "Personalizado", fields: { Nível: 3 } });
  assert.match(buildWorldPatch(generated, { ...form, rows: [{ key: "a{b}", value: "1" }] }).error, /letras/);
  const stored = { ...generated, body: { ...generated.body, generated: { ...generated.body.generated, system: { name: "Casa", fields: { codigo: "007" } } } } };
  assert.deepEqual(buildWorldPatch(stored, worldFormOf(stored)).patch.body.generated.system, { name: "Casa", fields: { codigo: "007" } }, "linhas intactas não mudam o tipo");
  assert.deepEqual(buildWorldPatch(stored, { ...worldFormOf(stored), rows: [] }).patch.body.generated.system, { name: "Casa", fields: {} });
});

test("registro escrito à mão não ganha conteúdo gerado, e escolha retirada sai do corpo", () => {
  const manual = { id: "e-2", version: 1, kind: "location", name: "Cais", body: { threat: "minor", creature: "mage" } };
  const { patch } = buildWorldPatch(manual, { ...worldFormOf(manual), threat: "" });
  assert.deepEqual(patch.body, { creature: "mage" });
  const created = buildWorldPatch(null, { ...emptyWorldForm(), name: "Bar", hook: "Porta dos fundos" });
  assert.deepEqual(created.patch, { name: "Bar", kind: "npc", body: { hook: "Porta dos fundos" } });
});

test("valores aninhados vindos da API continuam como estavam ao editar outra linha", () => {
  const fields = { mapa: { x: 1, y: [2, 3] }, marcas: ["a", "b"], codigo: "007", vazio: "", longo: ["x".repeat(400), "y".repeat(400)], nivel: 1 };
  const stored = { ...generated, body: { ...generated.body, generated: { ...generated.body.generated, system: { name: "Casa", fields } } } };
  const form = worldFormOf(stored);
  const rows = form.rows.map((row) => row.key === "nivel" ? { ...row, value: "2" } : row);
  const edited = buildWorldPatch(stored, { ...form, rows });
  assert.equal(edited.error, null);
  assert.deepEqual(edited.patch.body.generated.system.fields, { ...fields, nivel: 2 });
  const added = buildWorldPatch(stored, { ...form, rows: [...form.rows, { key: "nova", value: "true" }] });
  assert.deepEqual(added.patch.body.generated.system.fields, { ...fields, nova: true });
  const removed = buildWorldPatch(stored, { ...form, rows: form.rows.filter((row) => row.key !== "nivel") });
  const { nivel: _nivel, ...rest } = fields;
  assert.deepEqual(removed.patch.body.generated.system.fields, rest);
  assert.match(buildWorldPatch(stored, { ...form, rows: [...form.rows, { key: "mapa", value: "1" }] }).error, /repetido/);
  assert.match(buildWorldPatch(stored, { ...form, rows: [...form.rows, { key: "a{b}", value: "1" }] }).error, /Campo 7: use só letras/);
});
