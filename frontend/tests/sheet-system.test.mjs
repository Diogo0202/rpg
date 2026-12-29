import assert from "node:assert/strict";
import test from "node:test";
import { isShadowlordsValues, starterDefaults, withStarterDefaults } from "../../shared/rules/sheet-system.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";

test("os nove starters preenchem `sistema` em ficha nova sem valores iniciais", () => {
  assert.equal(SYSTEM_STARTERS.length, 9);
  for (const starter of SYSTEM_STARTERS) {
    // O modelo salvo na campanha guarda só os campos; o rascunho começa vazio.
    const saved = JSON.parse(JSON.stringify(starter.template));
    assert.equal(withStarterDefaults(saved, { nome: "Ana" }).sistema, starter.label, starter.id);
    assert.equal(withStarterDefaults(saved, { sistema: "" }).sistema, starter.label, starter.id);
  }
});

test("não troca o texto escrito nem cria campo em modelo que não o declara", () => {
  const { template } = SYSTEM_STARTERS[0];
  assert.equal(withStarterDefaults(template, { sistema: "Casa" }).sistema, "Casa");
  assert.deepEqual(withStarterDefaults({ system_key: template.system_key, fields: [] }, {}), {});
  assert.deepEqual(withStarterDefaults({ system_key: "custom", fields: template.fields }, {}), {});
});

test("ficha Shadowlords antiga sem `sistema` é reconhecida por pv_dado", () => {
  assert.equal(isShadowlordsValues({ pv_dado: 7 }), true);
  assert.equal(isShadowlordsValues({ pv_dado: 7, sistema: "Outro" }), false);
  assert.equal(isShadowlordsValues({ forca: 1 }), false);
});

test("os números opcionais lidos por fórmula chegam preenchidos; os obrigatórios ficam por escolher", () => {
  for (const starter of SYSTEM_STARTERS) {
    const { fields } = starter.template;
    const defaults = starterDefaults(starter.template);
    const formulas = fields.filter((field) => field.kind === "formula");
    for (const field of fields.filter((item) => item.kind === "number")) {
      const read = formulas.some((formula) => new RegExp(`\\b${field.id}\\b`).test(formula.expression));
      assert.equal(field.id in defaults, read && !field.required, `${starter.id}.${field.id}`);
    }
  }
  const shadowlords = SYSTEM_STARTERS.find((starter) => starter.id === "shadowlords");
  assert.equal(starterDefaults(shadowlords.template).armadura_bonus, 0);
  assert.equal(starterDefaults(shadowlords.template).pv_dado, undefined);
});
