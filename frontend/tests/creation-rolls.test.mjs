import assert from "node:assert/strict";
import test from "node:test";

import { CREATION_ROLLS_BY_SYSTEM, creationRolls, cryptoRandom } from "../../shared/rules/creation-rolls.ts";
import { applyGrants } from "../../shared/rules/creation-grants.ts";
import { reconcileDependentValues, validateField } from "../../shared/rules/sheet-creation.ts";
import { SHADOWLORDS_NAMES, SHADOWLORDS_OCCUPATIONS, SHADOWLORDS_ORIGINS } from "../../shared/rules/shadowlords-creation-data.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";

const template = SYSTEM_STARTERS.find((item) => item.id === "shadowlords").template;
const all = CREATION_ROLLS_BY_SYSTEM.shadowlords;
const byId = (id) => all.find((item) => item.id === id);
/** `random` que devolve, em ordem, as faces pedidas e repete a lista. */
const faces = (...list) => { let next = 0; return () => (list[next++ % list.length] - 1) / 6; };

test("cada rolagem aponta para campos do modelo na etapa certa", () => {
  assert.deepEqual(all.map((item) => [item.id, item.step]), [
    ["nome", "identity"], ["atributos", "attributes"], ["ocupacao", "skills"], ["origem", "skills"], ["moedas", "traits"], ["pv", "resources"],
  ]);
  for (const item of all) for (const id of item.fields) assert.equal(template.fields.find((field) => field.id === id)?.creation_step, item.step, id);
});

test("sistemas sem rolagem e etapas sem campo não mostram botão", () => {
  assert.deepEqual(creationRolls("shadow-demon-lord", "attributes"), []);
  assert.deepEqual(creationRolls(undefined, "attributes"), []);
  assert.deepEqual(creationRolls("shadowlords", "story"), []);
  assert.deepEqual(creationRolls("shadowlords", "skills").map((item) => item.id), ["ocupacao", "origem"]);
});

test("atributos: 3d6 em cada um, até 8 vira 9, e o detalhe mostra os dados", () => {
  const { values, detail } = byId("atributos").roll(faces(2, 3, 1, 6, 6, 6, 3, 3, 3));
  assert.deepEqual(values, { forca: 9, agilidade: 18, saude: 9, inteligencia: 9, sabedoria: 18, personalidade: 9 });
  assert.match(detail, /^Força 2\+3\+1 = 6, vira 9; Agilidade 6\+6\+6 = 18;/);
});

test("PV e moedas respeitam os limites", () => {
  assert.equal(byId("pv").roll(faces(1)).values.pv_dado, 7);
  assert.equal(byId("pv").roll(faces(6)).values.pv_dado, 12);
  assert.equal(byId("moedas").roll(faces(1)).values.moedas, 3);
  assert.equal(byId("moedas").roll(faces(6)).values.moedas, 18);
});

test("d66 percorre nomes um a um e ocupação e origem em pares", () => {
  const tables = [["nome", "nome", SHADOWLORDS_NAMES], ["ocupacao", "ocupacao", SHADOWLORDS_OCCUPATIONS.map((item) => item.name)], ["origem", "origem", SHADOWLORDS_ORIGINS.map((item) => item.name)]];
  for (const [id, field, list] of tables) {
    const seen = new Map();
    for (let tens = 1; tens <= 6; tens += 1) for (let units = 1; units <= 6; units += 1) {
      const value = byId(id).roll(faces(tens, units)).values[field];
      seen.set(value, (seen.get(value) ?? 0) + 1);
    }
    assert.deepEqual([...seen.keys()], [...list]);
    assert.deepEqual(new Set(seen.values()), new Set([36 / list.length]));
  }
});

test("resultados são válidos no modelo e trocar Origem limpa as habilidades dela", () => {
  for (const face of [1, 6]) for (const item of all) {
    for (const [id, value] of Object.entries(item.roll(faces(face)).values)) {
      const field = template.fields.find((candidate) => candidate.id === id);
      assert.deepEqual(validateField(field, value), { valid: true }, id);
    }
  }
  const occupation = byId("ocupacao").roll(faces(1)).values;
  const granted = applyGrants(template, {}, occupation);
  assert.deepEqual(granted.habilidades, [...SHADOWLORDS_OCCUPATIONS[0].skills]);
  assert.deepEqual(granted.armas, SHADOWLORDS_OCCUPATIONS[0].weapons);
  const before = { origem: SHADOWLORDS_ORIGINS[0].name, origem_hab_1: SHADOWLORDS_ORIGINS[0].skills[0] };
  const after = reconcileDependentValues(template, { ...before, ...byId("origem").roll(faces(6)).values }).values;
  assert.equal(after.origem, SHADOWLORDS_ORIGINS[17].name);
  assert.equal(after.origem_hab_1, SHADOWLORDS_ORIGINS[17].skills.includes(before.origem_hab_1) ? before.origem_hab_1 : undefined);
});

test("cryptoRandom fica em [0, 1)", () => {
  for (let index = 0; index < 200; index += 1) {
    const value = cryptoRandom();
    assert.ok(value >= 0 && value < 1);
  }
});
