import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SYSTEM_STARTERS } from "../../../../shared/rules/system-starters.ts";
import { V5_CONVICTION_RULE } from "../../../../shared/rules/v5-creation-data.ts";
import { creationRuleViolations } from "../../../../shared/rules/creation-grants.ts";
import { exportSheet, prepareSheetValues, templateFor } from "./sheets";
import { parseBackupText } from "../sheet-backup.ts";

const starter = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5")!;
const rules = starter.template.creation_rules;
const values = Object.fromEntries(Object.entries(starter.values).filter(([id]) => !/^(conviccao|pedra_toque)_/.test(id)));
const sheet = { name: "Lia", system_key: starter.id, template_name: starter.template.name, template_version: starter.template.version, values: { ...values, nome: "Lia" }, effects: [] };

describe("ficha V5 gravada antes da regra de Convicção", () => {
  // The rule joins the starter here so the proof holds before and after the starter itself carries it.
  beforeAll(() => { starter.template.creation_rules = [...(rules ?? []).filter((rule) => rule.id !== V5_CONVICTION_RULE.id), V5_CONVICTION_RULE]; });
  afterAll(() => { starter.template.creation_rules = rules; });

  it("abre, salva e exporta, e só a criação cobra a Convicção", () => {
    const template = templateFor(sheet);
    expect(creationRuleViolations(template, sheet.values).map((rule) => rule.id)).toContain(V5_CONVICTION_RULE.id);
    const saved = prepareSheetValues(template, sheet.values, sheet.name);
    expect(saved.errors).toEqual({});
    const document = exportSheet({ ...sheet, values: saved.values }, []);
    expect(parseBackupText(JSON.stringify(document))).toHaveLength(1);
  });
});
