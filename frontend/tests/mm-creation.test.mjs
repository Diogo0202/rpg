import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { stepHelp } from "../../shared/rules/step-help.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";

const mm = SYSTEM_STARTERS.find((item) => item.id === "mutantes-malfeitores");
const template = mm.template;
const fields = Object.fromEntries(template.fields.map((field) => [field.id, field]));
const abilities = ["forca", "vigor", "agilidade", "destreza", "luta", "intelecto", "prontidao", "presenca"];
const skills = ["acrobacia", "atletismo", "enganacao", "furtividade", "intimidacao", "intuicao", "investigacao", "percepcao",
  "persuasao", "prestidigitacao", "tecnologia", "tratamento", "veiculos", "corpo_1", "corpo_2", "corpo_3",
  "distancia_1", "distancia_2", "distancia_3", "distancia_4", "especialidade_1", "especialidade_2", "especialidade_3", "especialidade_4"];
const rule = (id) => template.creation_rules.find((item) => item.id === id);
const checks = (id) => Object.fromEntries(rule(id).checks.map((check) => [check.id, check]));
/** "4*forca + -30*np_inicial" como mapa de parcela para peso. */
const weights = (check) => Object.fromEntries(check.terms.map((term) => [term.field ?? term.collection, term.weight]));

test("starter tem os campos do contrato, sem repetir id e abaixo do teto de 200", () => {
  assert.equal(template.system_key, "mutantes-malfeitores");
  assert.equal(fields.sistema.kind, "text");
  assert.equal(mm.values.sistema, "Mutantes & Malfeitores");
  assert.equal(new Set(template.fields.map((field) => field.id)).size, template.fields.length);
  assert.equal(template.fields.length, 166);
  for (const id of abilities) {
    assert.deepEqual([fields[id].min, fields[id].max, fields[id].creation_step], [-5, 20, "attributes"]);
    assert.equal(fields[`total_${id}`].expression, `${id} + aum_${id}`);
  }
  for (const id of skills) assert.ok(fields[`per_${id}`] && fields[`outros_per_${id}`] && fields[`total_per_${id}`], id);
  assert.equal(fields.total_per_corpo_2.expression, "total_luta + per_corpo_2 + outros_per_corpo_2");
  assert.equal(fields.total_per_atletismo.expression, "total_forca + per_atletismo + outros_per_atletismo");
  assert.equal(fields.total_esquiva.expression, "total_agilidade + esquiva + outros_esquiva");
  assert.equal(fields.total_resistencia.expression, "total_vigor + outros_resistencia");
  assert.deepEqual([fields.np_inicial.min, fields.np_inicial.max, mm.values.np_inicial], [1, 20, 10]);
  assert.deepEqual([fields.nivel_poder.min, fields.nivel_poder.max, mm.values.nivel_poder], [1, 30, 10]);
  assert.deepEqual([fields.dano_penalidade.min, fields.dano_penalidade.max], [0, 50]);
  for (const id of ["vantagens", "poderes"]) assert.equal(fields[id].max_length, 300);
  for (const id of ["nome", "motivacao", "complicacoes"]) assert.equal(fields[id].required, true);
  assert.deepEqual([fields.experiencia.label, template.experience_field], ["Pontos de poder ganhos", "experiencia"]);
  assert.deepEqual(template.meta_currencies, [{ id: "pontos_heroicos", label: "Pontos heroicos", field: "pontos_heroicos", mode: "pool" }]);
});

test("todo número tem limites e valor inicial; fórmulas cabem em 120 caracteres", () => {
  for (const field of template.fields) {
    if (field.kind === "number") {
      assert.ok(Number.isInteger(field.min) && Number.isInteger(field.max), field.id);
      assert.ok(mm.values[field.id] >= field.min && mm.values[field.id] <= field.max, field.id);
    }
    if (field.kind === "formula") assert.ok(field.expression.length <= 120, field.id);
  }
});

test("as parciais de perícia citam cada graduação uma vez", () => {
  const partials = template.fields.filter((field) => /^pp_pericias_/.test(field.id));
  const cited = partials.flatMap((field) => field.expression.split(" + "));
  assert.deepEqual(cited.sort(), skills.map((id) => `per_${id}`).sort());
  assert.equal(fields.pp_pericias.expression, `(${partials.map((field) => field.id).join(" + ")}) / 2`);
});

test("cada campo cai no passo certo", () => {
  const steps = { nivel_poder: "identity", total_luta: "attributes", nome_especialidade_1: "skills", pp_pericias: "skills",
    vantagens: "traits", poderes: "traits", equipamento: "traits", esquiva: "resources", ataque_1_bonus: "resources",
    condicoes: "resources", pontos_heroicos: "resources", motivacao: "story", complicacoes: "story", sistema: "other" };
  for (const [id, step] of Object.entries(steps)) assert.equal(fields[id].creation_step, step, id);
});

test("regras citam campos existentes e fields é o conjunto citado", () => {
  assert.deepEqual(template.creation_rules.map((item) => item.id), ["pp_orcamento", "np_pericias", "np_defesas", "np_ataques"]);
  for (const item of template.creation_rules) {
    assert.equal(item.type, "linear_limits");
    assert.ok(item.checks.length >= 1 && item.checks.length <= 60);
    assert.equal(new Set(item.checks.map((check) => check.id)).size, item.checks.length);
    const cited = new Set();
    for (const check of item.checks) {
      assert.ok(check.terms.length <= 100);
      for (const term of check.terms) {
        const target = fields[term.field ?? term.collection];
        assert.equal(target?.kind, term.field ? "number" : "collection", `${item.id}.${check.id}: ${term.field ?? term.collection}`);
        if (term.field) cited.add(term.field);
      }
    }
    assert.deepEqual([...item.fields].sort(), [...cited].sort());
  }
});

test("orçamento e limites de Nível de Poder têm os pesos e constantes do livro", () => {
  const total = checks("pp_orcamento").total;
  assert.deepEqual([total.relation, total.constant], ["equal", 0]);
  assert.deepEqual(weights(total), Object.fromEntries([
    ...abilities.map((id) => [id, 4]), ...skills.map((id) => [`per_${id}`, 1]),
    ...["esquiva", "aparar", "fortitude", "vontade", "vantagens", "poderes"].map((id) => [id, 2]), ["np_inicial", -30],
  ]));
  assert.deepEqual([checks("pp_orcamento").np.relation, weights(checks("pp_orcamento").np)], ["equal", { nivel_poder: 1, np_inicial: -1 }]);

  assert.deepEqual(rule("np_pericias").checks.map((check) => check.id), skills);
  const stealth = checks("np_pericias").furtividade;
  assert.deepEqual([stealth.relation, stealth.constant], ["max", 10]);
  assert.deepEqual(weights(stealth), { agilidade: 1, aum_agilidade: 1, per_furtividade: 1, outros_per_furtividade: 1, nivel_poder: -1 });

  const toughness = { vigor: 1, aum_vigor: 1, outros_resistencia: 1 };
  assert.deepEqual(weights(checks("np_defesas").esquiva_resistencia),
    { agilidade: 1, aum_agilidade: 1, esquiva: 1, outros_esquiva: 1, ...toughness, nivel_poder: -2 });
  assert.deepEqual(weights(checks("np_defesas").aparar_resistencia),
    { luta: 1, aum_luta: 1, aparar: 1, outros_aparar: 1, ...toughness, nivel_poder: -2 });
  assert.deepEqual(weights(checks("np_defesas").fortitude_vontade), { vigor: 1, aum_vigor: 1, fortitude: 1, outros_fortitude: 1,
    prontidao: 1, aum_prontidao: 1, vontade: 1, outros_vontade: 1, nivel_poder: -2 });
  assert.deepEqual(weights(checks("np_ataques").ataque_3), { ataque_3_bonus: 1, ataque_3_efeito: 1, nivel_poder: -2 });
  assert.deepEqual(weights(checks("np_ataques").efeito_2), { efeito_2_graduacao: 1, nivel_poder: -1 });
  for (const id of ["np_defesas", "np_ataques"]) for (const check of rule(id).checks) assert.deepEqual([check.relation, check.constant], ["max", 0]);
});

test("ajuda por passo", () => {
  for (const step of ["identity", "attributes", "skills", "traits", "resources", "story"]) assert.ok(stepHelp("mutantes-malfeitores", step), step);
  assert.equal(stepHelp("mutantes-malfeitores", "other"), undefined);
  assert.match(stepHelp("mutantes-malfeitores", "skills"), /nível de poder \+ 10/);
});

test("fixture M&M validada pelo backend corresponde ao starter", () => {
  const fixture = JSON.parse(readFileSync(new URL("../../backend/tests/fixtures/mm_starter.json", import.meta.url), "utf8"));
  assert.deepEqual(fixture, template);
});
