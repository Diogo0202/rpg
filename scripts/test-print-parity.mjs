// COF-04: os campos calculados da impressão contra POST /api/v1/sheets/calculate da API real,
// nos mesmos valores, para todo modelo base que tem fórmula.
import assert from "node:assert/strict";

import { apiClient, createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { createSheetBackup, toBackupFields } from "../frontend/lib/sheet-backup.ts";
import { printableSheetHtml } from "../frontend/lib/printable-sheet.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { resolveFormulas } from "../shared/rules/formula.ts";

const ROUNDS = 12;
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
let apiServer;
let failed = 0;
let compared = 0;

/** Sorteio com semente fixa: a mesma execução gera os mesmos valores. */
let seed = 20261230;
const random = (min, max) => { seed = (seed * 1103515245 + 12345) % 2147483648; return min + Math.floor((seed / 2147483648) * (max - min + 1)); };

function printed(html, id) {
  const match = html.match(new RegExp(`data-field="${id}"><dt>[^<]*(?: <small>calculado</small>)?</dt><dd>([^<]*)</dd>`));
  assert.ok(match, `campo ${id} ausente da impressão`);
  return match[1];
}

try {
  apiServer = await startApi(config);
  const api = apiClient(apiServer.base);
  const { dono } = await world.createAccounts(["dono"]);
  const starters = SYSTEM_STARTERS.filter((starter) => starter.template.fields.some((field) => field.kind === "formula"));
  assert.ok(starters.length >= 7, "esperava ao menos sete modelos com fórmula");

  for (const starter of starters) {
    const { template } = starter;
    const formulas = template.fields.filter((field) => field.kind === "formula");
    try {
      for (let round = 0; round < ROUNDS; round += 1) {
        const values = Object.fromEntries(template.fields.filter((field) => field.kind === "number")
          .map((field) => [field.id, random(field.min ?? 0, Math.min(field.max ?? 20, 40))]));
        const response = await api(dono.token, "/api/v1/sheets/calculate", { method: "POST", body: { template, values } });
        assert.equal(response.status, 200, `a API recusou: ${JSON.stringify(response.body).slice(0, 300)}`);
        // A cópia do cofre exige os obrigatórios; texto e escolha vêm de um preenchimento qualquer.
        const filled = Object.fromEntries(template.fields.filter((field) => field.required && !["formula", "roll", "number"].includes(field.kind))
          .map((field) => [field.id, field.kind === "select" ? field.options[0] ?? "" : field.kind === "checkbox" ? true : field.kind === "collection" ? ["x"] : "x"]));
        const backup = { ...createSheetBackup({ name: "p", template: { name: template.name, version: template.version, fields: toBackupFields(template.fields.map((field) => ({ ...field, required: false }))) }, values: { ...filled, ...values }, effects: [] }) };
        const html = printableSheetHtml(backup, { id: starter.id });
        for (const field of formulas) {
          const expected = response.body.values[field.id];
          assert.equal(printed(html, field.id), String(expected), `${field.id} (${field.expression}) com ${JSON.stringify(values)}`);
          compared += 1;
        }
      }
      console.log(`PASSOU ${starter.id}: ${formulas.length} fórmula(s) em ${ROUNDS} preenchimentos`);
    } catch (error) {
      failed += 1;
      console.log(`FALHOU ${starter.id}\n      ${error.message.split("\n").slice(0, 8).join("\n      ")}`);
    }
  }

  // Literais que o Python aceita e divisão de ponto flutuante: o avaliador compartilhado contra o da API.
  const expressions = [".5 + total", "1e2 + total", "1E+2 * total", "5. + total", "2.5e-1 * total", ".5e1 - total", "1e0 // .1",
    "total // unit", "total % unit", "-total // unit", "-total % unit", "total // -unit", "total % -unit", "1 // 0.1", "1 % 0.1", "7 // -2", "-7 % 3", "0 % -unit"];
  // Um campo por expressão: cinco pedidos cobrem tudo sem esbarrar no limite de requisições.
  const fields = [{ id: "total", label: "Total", kind: "number" }, { id: "unit", label: "Unidade", kind: "number" },
    ...expressions.map((expression, index) => ({ id: `conta_${index}`, label: `Conta ${index}`, kind: "formula", expression }))];
  for (const [total, unit] of [[1, 0.1], [7, 0.25], [10, 0.3], [0.9, 3], [5.5, -0.7]]) {
    const calculated = await api(dono.token, "/api/v1/sheets/calculate", { method: "POST", body: { template: { name: "Formas", version: 1, fields }, values: { total, unit } } });
    assert.equal(calculated.status, 200, JSON.stringify(calculated.body));
    const local = resolveFormulas(fields, { total, unit });
    for (const [index, expression] of expressions.entries()) {
      const result = local[`conta_${index}`];
      // O JSON não distingue -0 de 0.
      const got = result.ok ? result.value + 0 : result.error;
      const expected = calculated.body.values[`conta_${index}`] + 0;
      if (got === expected) compared += 1;
      else { failed += 1; console.log(`FALHOU “${expression}” com total=${total} unit=${unit}: ${got}, Python ${expected}`); }
    }
  }
} catch (error) {
  failed += 1;
  console.log(`FALHOU preparação\n      ${error.stack}`);
} finally {
  apiServer?.stop();
  for (const failure of await world.cleanup()) { failed += 1; console.log(`FALHOU limpeza ${failure}`); }
}
console.log(JSON.stringify({ compared, failed }));
process.exitCode = failed ? 1 : 0;
