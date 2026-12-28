import assert from "node:assert/strict";
import { test } from "node:test";
import { linearCheckStatus, linearCheckTotal, linearLimitProblems, linearLimitRules } from "../../shared/rules/linear-limits.ts";
import { creationRuleViolations, grantProblems, ruleMessage } from "../../shared/rules/creation-grants.ts";
import { violationsForStep } from "../components/sheet-wizard/wizard-model.ts";

const budget = { id: "total", label: "Orçamento", relation: "equal", constant: 0, terms: [
  { weight: 4, field: "forca" }, { weight: 1, field: "per" }, { weight: 2, collection: "poderes" }, { weight: -30, field: "np" },
] };
const cap = { id: "pericia", label: "Perícia", relation: "max", constant: 10, terms: [
  { weight: 1, field: "forca" }, { weight: 1, field: "per" }, { weight: -1, field: "np" },
] };
const rule = { type: "linear_limits", id: "limites", label: "Limites", fields: ["forca", "per", "np"], checks: [budget, cap] };
const template = { name: "t", version: 1, fields: [], creation_rules: [rule] };
const labels = new Map([["forca", "Força"], ["per", "Atletismo"], ["np", "NP"], ["poderes", "Poderes"]]);
// 4*2 + 2 + 2*10 - 30*1 = 0; cap: 2 + 2 - 1 = 3
const valid = { forca: 2, per: 2, np: 1, poderes: ["Voo 5 (10)"] };
const problemsOn = (values, ids) => grantProblems(template, values, new Set(ids), labels);
const violated = (values) => creationRuleViolations(template, values).map((item) => item.id);

test("finds the rules and accepts a sheet that closes", () => {
  assert.deepEqual(linearLimitRules(template), [rule]);
  assert.deepEqual(linearCheckStatus(budget, valid), { total: 0, constant: 0, ok: true, excess: 0, problems: [] });
  assert.deepEqual(linearLimitProblems(rule, valid, labels), []);
  assert.deepEqual(violated(valid), []);
});

test("equal refuses both sides, max only above", () => {
  assert.deepEqual(linearLimitProblems(rule, { ...valid, per: 4 }, labels), ["Orçamento: passou 2 do limite."]);
  assert.deepEqual(linearLimitProblems(rule, { ...valid, per: 1 }, labels), ["Orçamento: falta 1."]);
  assert.equal(linearCheckStatus(cap, { forca: 5, per: 6, np: 1 }).ok, true);
  assert.deepEqual(linearCheckStatus(cap, { forca: 5, per: 7, np: 1 }), { total: 11, constant: 10, ok: false, excess: 1, problems: [] });
  assert.deepEqual(violated({ ...valid, per: 4 }), ["limites"]);
});

test("missing values are 0", () => {
  assert.deepEqual(linearCheckTotal(budget, {}), { total: 0, problems: [] });
  assert.deepEqual(linearCheckTotal(budget, { forca: null, poderes: null }), { total: 0, problems: [] });
});

test("non integers, bad lists and items without cost break the rule even when the sum closes", () => {
  for (const values of [
    { ...valid, forca: "2" }, { ...valid, forca: 2.5 }, { ...valid, forca: true },
    { ...valid, poderes: "Voo (10)" }, { ...valid, poderes: [10] }, { ...valid, poderes: ["Voo 5 (10)", "Sem custo"] },
  ]) {
    assert.equal(linearCheckStatus(budget, values).ok, false, JSON.stringify(values));
    assert.deepEqual(violated(values), ["limites"]);
  }
  assert.match(linearLimitProblems(rule, { ...valid, poderes: ["Voo 5 (10)", "Escudo"] }, labels)[0], /^Orçamento: Poderes: "Escudo" está sem custo/);
});

test("a partial step enforces caps but waits for every term of an exact total", () => {
  const over = { forca: 12, per: 0, np: 1 };
  assert.deepEqual(problemsOn(over, ["forca"]), ["Perícia: passou 1 do limite."]);
  assert.deepEqual(problemsOn({ forca: 2 }, ["forca"]), []);
  assert.deepEqual(problemsOn({ ...valid, per: 4 }, ["forca", "per", "np"]), []);
  assert.deepEqual(problemsOn({ ...valid, per: 4 }, ["forca", "per", "np", "poderes"]), ["Orçamento: passou 2 do limite."]);
  assert.deepEqual(problemsOn(over, ["outro"]), []);
});

test("an item without cost blocks the step that holds the collection, once", () => {
  const values = { ...valid, poderes: ["Escudo"] };
  assert.deepEqual(problemsOn(values, ["forca"]), []);
  const found = problemsOn(values, ["poderes"]);
  assert.equal(found.length, 1);
  assert.match(found[0], /^Limites: Poderes: "Escudo" está sem custo/);
});

test("server violations of the rule only reach the review", () => {
  const violations = [{ rule_id: "limites", fields: ["forca"] }, { rule_id: "outra", fields: ["forca"] }];
  assert.deepEqual(violationsForStep(template, violations, new Set(["forca"]), false), [violations[1]]);
  assert.deepEqual(violationsForStep(template, violations, new Set(), true), violations);
  assert.match(ruleMessage(rule), /^Limites: /);
  assert.doesNotMatch(ruleMessage(rule), /poder da lista/);
});

test("número apagado no formulário conta como zero", () => {
  const check = { id: "teto", label: "Teto", relation: "max", constant: 3, terms: [{ field: "forca", weight: 2 }] };
  assert.deepEqual(linearCheckTotal(check, { forca: "" }), { total: 0, problems: [] });
  assert.equal(linearCheckTotal(check, { forca: "3" }).problems.length, 1);
});
