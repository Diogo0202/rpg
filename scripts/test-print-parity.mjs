// COF-04: os campos calculados da impressão contra POST /api/v1/sheets/calculate da API real,
// nos mesmos valores, para todo modelo base que tem fórmula.
import assert from "node:assert/strict";

import { apiClient, createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { createSheetBackup, toBackupFields } from "../frontend/lib/sheet-backup.ts";
import { printableSheetHtml } from "../frontend/lib/printable-sheet.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";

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
} catch (error) {
  failed += 1;
  console.log(`FALHOU preparação\n      ${error.stack}`);
} finally {
  apiServer?.stop();
  for (const failure of await world.cleanup()) { failed += 1; console.log(`FALHOU limpeza ${failure}`); }
}
console.log(JSON.stringify({ compared, failed }));
process.exitCode = failed ? 1 : 0;
