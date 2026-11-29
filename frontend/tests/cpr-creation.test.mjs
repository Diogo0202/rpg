import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { applyGrants, grantProblems, grantedItems } from "../lib/creation-grants.ts";
import { cyberwarePatch, cyberwareRules, cyberwareStatus, formatHomebrewImplant, parseHomebrewImplant, weightedBudgetProblem, weightedBudgetRules } from "../lib/cyberware.ts";
import { CPR_BUDGET_SKILL_IDS, CPR_STREETRAT_STAT_ROWS, CPR_CYBERWARE, CPR_ROLE_CYBERWARE, CPR_ROLE_NAMES, CPR_SKILL_WEIGHTS, CPR_SKILLS, CPR_VEHICLES, CPR_NOMAD_VEHICLE, cprStartingInventory } from "../lib/cpr-creation-data.ts";
import { formatVehicle, parseVehicle } from "../lib/cpr-compendium.ts";
import { themeForSystem } from "../lib/map-kits.ts";
import { stepHelp } from "../lib/step-help.ts";
import { SYSTEM_STARTERS } from "../lib/system-starters.ts";
import { SYSTEM_STARTERS as MOBILE_STARTERS } from "../../mobile/src/lib/system-starters.ts";
import { creationRuleViolations } from "../../mobile/src/lib/creation-grants.ts";

const complete = SYSTEM_STARTERS.find((item) => item.id === "cyberpunk-red");
const streetrat = SYSTEM_STARTERS.find((item) => item.id === "cyberpunk-red-streetrat");
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function completeValues(changes = {}) {
  const values = { ...complete.values, nome: "Sabina", papel: "Solo", habilidade_papel: "Percepção de Combate", int: 7, ref: 7 };
  for (const id of ["armas_curtas", "armas_longas", "armas_brancas", "tatica", "atletismo", "esquiva", "percepcao", "briga", "furtividade", "concentracao", "tiro_automatico"]) values[id] = 6;
  values.implantes = ["Conector Neural", "Sandevistan", "Biomonitor"];
  values.humanidade = 46;
  return { ...values, ...changes };
}

test("Pacote Completo: 62 pontos de atributo, 86 de perícia ponderados e implantes", () => {
  const template = complete.template;
  assert.equal(template.system_key, "cyberpunk-red");
  assert.equal(new Set(template.fields.map((field) => field.id)).size, template.fields.length);
  assert.deepEqual(template.creation_rules.map((rule) => rule.type), ["group_sum", "weighted_budget", "select_grants", "cyberware_picks"]);
  assert.equal(template.fields.find((field) => field.id === "papel").identity_kind, "archetype");
  assert.equal(CPR_SKILLS.filter((skill) => skill.basic).length, 13);
  assert.deepEqual(Object.entries(CPR_SKILL_WEIGHTS).filter(([, weight]) => weight === 2).map(([id]) => id).sort(),
    ["armas_pesadas", "artes_marciais", "demolicao", "eletronica_seguranca", "paramedico", "pilotar_aereo", "tiro_automatico"]);
  const values = completeValues();
  assert.deepEqual(creationRuleViolations(template, values), []);
  assert.equal(weightedBudgetProblem(weightedBudgetRules(template)[0], { ...values, tiro_automatico: 5 }), "84 de 86 pontos gastos");
});

test("implantes: fundação, espaços, orçamento e Humanidade calculada", () => {
  const rule = cyberwareRules(complete.template)[0];
  assert.deepEqual(cyberwareStatus(rule, completeValues()).problems, []);
  assert.ok(cyberwareStatus(rule, completeValues({ implantes: ["Sandevistan"] })).problems.includes("Sandevistan pede Conector Neural"));
  const eye = cyberwareStatus(rule, completeValues({ implantes: ["Ciberolho", "MicroÓptica", "Mira Telescópica", "Visão Noturna/IV/UV"] }));
  assert.ok(eye.problems.includes("Ciberolho: 4 de 3 espaços"));
  assert.deepEqual(cyberwarePatch(complete.template, completeValues({ humanidade: 0 })), { humanidade: 46 });
  for (const role of CPR_ROLE_NAMES) for (const name of CPR_ROLE_CYBERWARE[role]) assert.ok(CPR_CYBERWARE.some((entry) => entry.name === name), `${role}: ${name}`);
});

test("implante criado na mesa ida e volta, e o formato do veículo", () => {
  const text = formatHomebrewImplant({ name: "Remendo-19", humanity_loss: 7, cost: 500, category: "membros", requires: "Ciberbraço" });
  assert.equal(text, "Remendo-19 (PH 7, 500eb, membros, requer Ciberbraço)");
  assert.equal(parseHomebrewImplant(text).requires, "Ciberbraço");
  const rule = cyberwareRules(complete.template)[0];
  assert.deepEqual(cyberwareStatus(rule, completeValues({ implantes: ["Ciberbraço", text], humanidade: 46 })).problems, []);
  for (const vehicle of CPR_VEHICLES) assert.deepEqual(parseVehicle(formatVehicle(vehicle)), vehicle);
});

test("Streetrat: cada papel preenche a ficha, traz os implantes e fecha as regras", () => {
  const template = streetrat.template;
  for (const role of CPR_ROLE_NAMES) {
    let values = { ...streetrat.values, nome: "Rato", papel: role };
    values = { ...values, ...applyGrants(template, streetrat.values, values) };
    // Without the rolled stat row the package is incomplete.
    assert.ok(creationRuleViolations(template, values).some((rule) => rule.id === "papel"), role);
    const rows = CPR_STREETRAT_STAT_ROWS[role];
    assert.equal(rows.length, 10, role);
    const row = 1 + (role.length % 10);
    const chosen = template.fields.find((field) => field.id === "linha_atributos").depends_on.cases.find((item) => item.equals === role).options[row - 1];
    const before = values;
    values = { ...values, linha_atributos: chosen };
    values = { ...values, ...applyGrants(template, before, values) };
    values = { ...values, ...cyberwarePatch(template, values, grantedItems(template, values)) };
    assert.deepEqual(["int", "ref", "des", "tec", "fri", "von", "sor", "mov", "cor", "emp"].map((id) => values[id]), rows[row - 1], role);
    assert.deepEqual(grantProblems(template, values, new Set(template.fields.map((field) => field.id)), new Map()), [], role);
    assert.deepEqual(creationRuleViolations(template, values).map((rule) => rule.id), [], role);
    assert.deepEqual(values.implantes, CPR_ROLE_CYBERWARE[role]);
    // 86 points with ×2 skills; the origin language (4, free) stays outside.
    const skills = CPR_BUDGET_SKILL_IDS.reduce((sum, id) => sum + values[id] * (CPR_SKILL_WEIGHTS[id] ?? 1), 0);
    assert.equal(skills, 86, role);
    assert.equal(values.idioma_extra, 4, role);
    // 13 basic skills plus 7 professional ones.
    assert.equal(CPR_SKILLS.filter((skill) => skill.id !== "idioma_extra" && values[skill.id] > 0).length, 20, role);
  }
});

test("ajuda, mapa, fixtures do backend e espelho do mobile", () => {
  assert.match(stepHelp("cyberpunk-red", "skills"), /86/);
  assert.equal(stepHelp("cyberpunk-red-streetrat", "identity"), stepHelp("cyberpunk-red", "identity"));
  assert.equal(themeForSystem("cyberpunk-red"), "modern");
  assert.deepEqual(JSON.parse(read("../../backend/tests/fixtures/cpr_starter.json")), complete.template);
  assert.deepEqual(JSON.parse(read("../../backend/tests/fixtures/cpr_streetrat_starter.json")), streetrat.template);
  for (const id of ["cyberpunk-red", "cyberpunk-red-streetrat"]) {
    const web = SYSTEM_STARTERS.find((item) => item.id === id).template;
    assert.deepEqual(MOBILE_STARTERS.find((item) => item.id === id).template, web);
  }
  for (const file of ["cpr-creation-data.ts", "cyberware.ts"]) {
    assert.equal(read(`../../mobile/src/lib/${file}`), read(`../lib/${file}`), file);
  }
});

test("Nômade começa com o veículo no inventário", () => {
  const vehicle = CPR_VEHICLES.find((item) => item.name === CPR_NOMAD_VEHICLE);
  for (const key of ["cyberpunk-red", "cyberpunk-red-streetrat"]) {
    const rows = cprStartingInventory(key, { papel: "Nômade" });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, CPR_NOMAD_VEHICLE);
    assert.equal(rows[0].category, "vehicle");
    assert.deepEqual(rows[0].custom_values, {
      cp_sdp: vehicle.sdp, cp_sdp_max: vehicle.sdp, cp_assentos: vehicle.seats,
      cp_vel_combate: vehicle.speed_combat, cp_vel_narrativa: vehicle.speed_narrative, cp_custo_eb: vehicle.cost,
    });
  }
  assert.deepEqual(cprStartingInventory("cyberpunk-red", { papel: "Solo" }), []);
  assert.deepEqual(cprStartingInventory("cyberpunk-red", {}), []);
  assert.deepEqual(cprStartingInventory("vampire-v5", { papel: "Nômade" }), []);
  assert.deepEqual(cprStartingInventory(null, { papel: "Nômade" }), []);
});
