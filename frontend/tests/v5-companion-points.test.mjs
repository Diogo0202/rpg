import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { creationRuleViolations, grantProblems } from "../../shared/rules/creation-grants.ts";
import { V5_ADVANTAGE_RULES, withV5CompanionPoints } from "../../shared/rules/v5-creation-data.ts";
import { creationGroups } from "../../shared/rules/sheet-creation.ts";
import { stepHelp } from "../../shared/rules/step-help.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";

const fixture = JSON.parse(fs.readFileSync(new URL("../../backend/tests/fixtures/v5_companion_points.json", import.meta.url), "utf8"));
const number = (id) => ({ id, label: id, kind: "number", required: false, options: [], expression: null });
const list = (id) => ({ ...number(id), kind: "collection" });
const template = (rules) => ({ name: "V5", version: 1, system_key: "vampire-v5", creation_rules: rules,
  fields: [{ ...number("cla"), kind: "select", options: ["Brujah", "Sangue-Ralo"] }, number("geracao"), number("recursos"), list("vantagens"), list("defeitos")] });
const violated = (rules, values) => creationRuleViolations(template(rules), values).map((rule) => rule.id);

test("o fixture do backend traz as regras do Companion", () => {
  assert.deepEqual(fixture.rules, JSON.parse(JSON.stringify(withV5CompanionPoints(V5_ADVANTAGE_RULES))));
});

test("ancilla e Sangue-Ralo (Companion, p. 66)", () => {
  for (const item of fixture.cases) {
    assert.deepEqual(violated(fixture.rules, item.values), item.violated, item.name);
    const fields = new Set(["vantagens", "defeitos"]);
    assert.equal(grantProblems(template(fixture.rules), item.values, fields, new Map()).length > 0, item.violated.length > 0, `${item.name}: assistente`);
  }
});

test("modelo sem as chaves novas continua em 7 e 2", () => {
  const ancilla = fixture.cases.find((item) => item.name === "ancilla 11ª ainda com 7 e 2");
  assert.deepEqual(violated(V5_ADVANTAGE_RULES, ancilla.values), []);
});

test("a criação mostra quem concede o XP inicial, na etapa de Recursos", () => {
  const starter = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5");
  const steps = creationGroups(starter.template).map((group) => group.step);
  assert.ok(steps.includes("resources") && steps.includes("story"), steps.join());
  assert.match(stepHelp("vampire-v5", "resources"), /15 XP.*35.*narrador concede/);
  assert.match(stepHelp("vampire-v5", "story"), /uma a três Convicções/);
});

test("o modelo base V5 cobra ancilla, Sangue-Ralo e Convicção", () => {
  const rules = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5").template.creation_rules;
  for (const expected of fixture.rules) assert.deepEqual(JSON.parse(JSON.stringify(rules.find((rule) => rule.id === expected.id))), expected);
  assert.ok(rules.some((rule) => rule.type === "min_filled" && rule.id === "v5_conviccoes"));
});
