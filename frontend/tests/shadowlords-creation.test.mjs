import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { applyGrants, creationRuleViolations, grantProblems } from "../../shared/rules/creation-grants.ts";
import { SHADOWLORDS_WEAPONS } from "../../shared/rules/shadowlords-catalog.ts";
import { SHADOWLORDS_CREDIT, SHADOWLORDS_NAMES, SHADOWLORDS_OCCUPATIONS, SHADOWLORDS_ORIGINS, SHADOWLORDS_SKILLS } from "../../shared/rules/shadowlords-creation-data.ts";
import { stepHelp } from "../../shared/rules/step-help.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";

const starter = SYSTEM_STARTERS.find((item) => item.id === "shadowlords");
const template = starter.template;
const fields = Object.fromEntries(template.fields.map((field) => [field.id, field]));
const ids = new Set(template.fields.map((field) => field.id));
const labels = new Map(template.fields.map((field) => [field.id, field.label]));
const pick = (values, changes) => {
  const after = { ...values, ...changes };
  return { ...after, ...applyGrants(template, values, after) };
};
const broken = (values) => creationRuleViolations(template, values).map((rule) => rule.id);

test("tabelas do manual: 36 habilidades, 36 nomes, 18 ocupações e 18 origens", () => {
  for (const list of [SHADOWLORDS_SKILLS, SHADOWLORDS_NAMES]) assert.equal(new Set(list).size, 36);
  assert.equal(SHADOWLORDS_OCCUPATIONS.length, 18);
  assert.equal(SHADOWLORDS_ORIGINS.length, 18);
  const weapons = new Set(SHADOWLORDS_WEAPONS.map((item) => item.name));
  for (const item of SHADOWLORDS_OCCUPATIONS) {
    for (const skill of item.skills) assert.ok(SHADOWLORDS_SKILLS.includes(skill), skill);
    for (const weapon of item.weapons) assert.ok(weapons.has(weapon), weapon);
  }
  for (const item of SHADOWLORDS_ORIGINS) {
    assert.equal(new Set(item.skills).size, 5);
    for (const skill of item.skills) assert.ok(SHADOWLORDS_SKILLS.includes(skill), skill);
  }
});

test("starter Shadowlords: limites, fórmulas, identidade e PV como trilha", () => {
  assert.equal(template.system_key, "shadowlords");
  assert.equal(ids.size, template.fields.length);
  assert.deepEqual([fields.forca.min, fields.forca.max, starter.values.forca], [9, 20, 9]);
  assert.equal(fields.mod_forca.expression, "forca // 13 + forca // 16 + mod_xp_forca + maldicao_forca");
  assert.equal(fields.defesa.expression, "10 + mod_agilidade + armadura_bonus + escudo_bonus + defesa_xp");
  assert.equal(fields.pv_atual.expression, "pv_max - pv_perdidos");
  assert.deepEqual([fields.ocupacao.identity_kind, fields.origem.identity_kind], ["archetype", "origin"]);
  assert.deepEqual(template.meta_currencies, [{ id: "pv", label: "Pontos de Vida", field: "pv_perdidos", mode: "track", max_field: "pv_max" }]);
  assert.ok(template.inventory_schema.length > 0);
  for (const step of ["identity", "attributes", "skills", "traits", "resources", "story"]) assert.ok(stepHelp("shadowlords", step), step);
  assert.equal(SHADOWLORDS_CREDIT.licenseUrl, "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt_BR");
  assert.match(SHADOWLORDS_CREDIT.notice, /Adaptação não comercial/);
});

test("Ocupação e Origem concedem arma e habilidades, e a Sabedoria define a quantidade", () => {
  let values = pick({ ...starter.values, nome: "Grun" }, { ocupacao: "Soldado(a) de Batalhas" });
  values = pick(values, { origem: "Ermos de Skandia" });
  assert.ok(grantProblems(template, values, ids, labels).length > 0);
  values = pick(values, { origem_hab_1: "Caça" });
  values = pick(values, { origem_hab_2: "Nenhuma" });
  values = pick(values, { origem_hab_3: "Nenhuma" });
  assert.deepEqual(values.armas, ["Dardo", "Lança"]);
  assert.deepEqual([...values.habilidades].sort(), ["Arremesso", "Caça", "Combate"]);
  assert.deepEqual(grantProblems(template, values, ids, labels), []);
  assert.deepEqual(broken(values), []);
  assert.deepEqual(broken({ ...values, sabedoria: 13 }), ["origem_hab_2"]);
  const second = pick({ ...values, sabedoria: 16 }, { origem_hab_2: "Luta", origem_hab_3: "Tradição" });
  assert.deepEqual(broken(second), []);
  assert.deepEqual(broken(pick(values, { origem_hab_1: "Luta", ocupacao: "Bandido(a) de Cidadelas" })), ["sem_repetir_ocupacao"]);
  assert.deepEqual(broken({ ...values, habilidades: [...values.habilidades, "Lei"] }), ["habilidades"]);
  assert.deepEqual(broken({ ...values, forca: 19 }), ["atributos_iniciais"]);
  assert.deepEqual(broken({ ...values, pv_perdidos: 1 }), ["origem"]);
  assert.deepEqual(broken({ ...values, mod_xp_forca: 1 }), ["ocupacao"]);
});

test("fixture Shadowlords validada pelo backend corresponde ao starter", () => {
  const fixture = JSON.parse(readFileSync(new URL("../../backend/tests/fixtures/shadowlords_starter.json", import.meta.url), "utf8"));
  assert.deepEqual(fixture, template);
});
