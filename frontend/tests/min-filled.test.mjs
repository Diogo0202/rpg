import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { creationRuleViolations, grantProblems, ruleFieldIds, ruleMessage } from "../../shared/rules/creation-grants.ts";
import { V5_CONVICTION_RULE } from "../../shared/rules/v5-creation-data.ts";
import { creationGroups } from "../../shared/rules/sheet-creation.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { createSheetBackup, validateBackup } from "../lib/sheet-backup.ts";

const fixture = JSON.parse(fs.readFileSync(new URL("../../backend/tests/fixtures/min_filled.json", import.meta.url), "utf8"));
const starter = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5");
const template = { ...starter.template, creation_rules: fixture.rules };

test("o fixture do backend traz a regra de Convicção", () => {
  assert.deepEqual(fixture.rules[0], V5_CONVICTION_RULE);
});

test("min_filled dá o mesmo veredito do Python", () => {
  for (const item of fixture.cases) {
    assert.deepEqual(creationRuleViolations(template, item.values).map((rule) => rule.id), item.violated, item.name);
  }
});

test("o aviso do assistente sai só na etapa da história, e some com uma Convicção", () => {
  const onlyRule = { ...starter.template, creation_rules: [V5_CONVICTION_RULE] };
  for (const group of creationGroups(starter.template)) {
    const ids = new Set(group.fields.map((field) => field.id));
    assert.deepEqual(grantProblems(onlyRule, starter.values, ids, new Map()), group.step === "story" ? ["Convicções: preencha ao menos 1."] : [], group.step);
    assert.deepEqual(grantProblems(onlyRule, { ...starter.values, conviccao_2: "Nunca mentir" }, ids, new Map()), [], group.step);
  }
});

test("a mensagem aparece na etapa da história", () => {
  const story = creationGroups(starter.template).find((group) => group.step === "story");
  const ids = story.fields.map((field) => field.id);
  assert.deepEqual(ruleFieldIds(V5_CONVICTION_RULE), ["conviccao_1", "conviccao_2", "conviccao_3"]);
  assert.ok(ruleFieldIds(V5_CONVICTION_RULE).every((id) => ids.includes(id)), ids.join());
  assert.equal(ruleMessage(V5_CONVICTION_RULE), "Convicções: preencha ao menos 1.");
});

test("a ficha V5 sem Convicção continua exportando na web", () => {
  const fields = starter.template.fields.map((field) => ({ id: field.id, label: field.label, kind: field.kind, required: field.required, options: field.options, expression: field.expression, ...(field.depends_on ? { depends_on: field.depends_on } : {}) }));
  const values = Object.fromEntries(Object.entries(starter.values).filter(([id]) => !/^(conviccao|pedra_toque)_/.test(id)));
  const backup = createSheetBackup({ name: "Lia", template: { name: starter.template.name, version: starter.template.version, fields }, values: { ...values, nome: "Lia" }, effects: [], inventory: [] });
  assert.equal(validateBackup(backup).values.nome, "Lia");
});
