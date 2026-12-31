// COF-05 pela tela: ficha, cofre e o formato legado de Caçador do RPG Atlas passam pelo
// relatório, entram no cofre e são restaurados na campanha. Variáveis de test:fichas:ui.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb, webBaseFor } from "./lib/web-local.mjs";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { envelope, hunterSheet, legacyHunter, v5Sheet, vault } from "../frontend/tests/atlas-fixtures.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "fiat");
const shots = process.env.FICHAS_SHOTS;
const results = [];
const webBase = webBaseFor();
let apiServer;
let webServer;
let browser;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 12).join("\n      ")]); }
}

const service = () => ({ apikey: config.service, Authorization: `Bearer ${config.service}` });
const ITEM = "name,category,quantity,resource_cost,damage_bonus,damage_type,protection,notes,acquired,equipped,sort_order";
const LONG = "registro antigo ".repeat(400);

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, apiServer.base);
  browser = await chromium.launch();
  const { dono } = await world.createAccounts(["dono"]);
  const page = await login(browser, config, dono);
  const rows = (path) => world.must(dono.token, path);

  const campaign = await world.createCampaign("atlas", "dono", {});
  for (const id of ["one-ring", "vampire-v5", "hunter"]) {
    const { template } = SYSTEM_STARTERS.find((item) => item.id === id);
    await world.must(dono.token, "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: template.name, version: template.version, status: "approved", schema: template, approved_at: new Date().toISOString() } });
  }

  await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: "Cofre local" }).click();
  await page.getByRole("heading", { name: "Cofre local de fichas" }).waitFor();

  // Retrato de verdade: o das amostras é só um cabeçalho e não abre.
  const portrait = `data:image/png;base64,${(await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 200 } })).toString("base64")}`;
  const sheetWith = (make) => {
    const sheet = make();
    if ("portraitUrl" in sheet && sheet.portraitUrl) sheet.portraitUrl = portrait;
    sheet.campoSemDestino = { texto: LONG };
    return sheet;
  };
  const vaultFile = vault();
  vaultFile.records[0].sheet = sheetWith(v5Sheet);
  vaultFile.records[1].sheet = sheetWith(hunterSheet);
  vaultFile.records[2].sheet.campoSemDestino = { texto: LONG };
  const legacy = legacyHunter();
  legacy.character.sheetData = sheetWith(hunterSheet);
  const inputs = [
    { label: "ficha", document: envelope("vampiro-v5", sheetWith(v5Sheet), { name: "Ficha Atlas" }), names: ["Ficha Atlas"] },
    { label: "cofre", document: vaultFile, names: ["Lívia", "João", "Eldar"] },
    { label: "legado", document: legacy, names: ["Mara"] },
  ];
  const copy = (name) => page.getByRole("region", { name: "Minhas cópias" }).getByRole("listitem").filter({ has: page.locator("strong", { hasText: new RegExp(`^${name}$`) }) });
  const stored = () => page.evaluate((id) => JSON.parse(localStorage.getItem(`rpg-nexus:vault:v1:${id}`) ?? "[]"), dono.id);

  for (const input of inputs) {
    await check(`${input.label}: relatório, download com valor inteiro e importação no cofre`, async () => {
      await page.getByLabel("Ou cole o conteúdo JSON").fill(JSON.stringify(input.document));
      await page.getByRole("button", { name: "Validar e importar para cofre local" }).click();
      await page.getByRole("heading", { name: "Relatório de compatibilidade do RPG Atlas" }).waitFor();
      // Trilhas e Triunfos do Caçador são escolhas de quem importa.
      for (const [field, value] of [["Vitalidade (escolha obrigatória)", "superficial"], ["Força de Vontade (escolha obrigatória)", "maximum"], ["Triunfo 1 (opcional)", "Arsenal"], ["Triunfo 2 (opcional)", "Frota"]]) {
        for (const select of await page.locator(`label:has(strong:text-is("${field}")) select`).all()) await select.selectOption(value);
      }
      if (shots && input.label === "cofre") await page.screenshot({ path: join(shots, "atlas-relatorio-1440.png"), fullPage: true });
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar relatório" }).click()]);
      const report = JSON.parse(readFileSync(await download.path(), "utf8"));
      assert.deepEqual(report.records.map((record) => record.name), input.names);
      for (const record of report.records) {
        const entry = record.entries.find((item) => item.path === "sheet.campoSemDestino");
        assert.equal(entry.status, "dropped", record.name);
        assert.deepEqual(entry.value, { texto: LONG }, `${record.name}: o valor saiu cortado`);
      }
      await page.getByRole("checkbox", { name: /sem destino/ }).check();
      await page.getByRole("button", { name: /ficha\(s\) do Atlas$/ }).click();
      await page.getByRole("status").filter({ hasText: `${input.names.length} ficha(s) do Atlas importada(s)` }).waitFor();
    });
  }

  await check("as fichas do cofre são restauradas e o banco confere valores, efeitos e inventário", async () => {
    const copies = await stored();
    assert.deepEqual(copies.map((row) => row.backup.name), ["Ficha Atlas", "Lívia", "João", "Eldar", "Mara"]);
    for (const { backup } of copies) {
      const item = copy(backup.name);
      // Caçador não tem retrato no Atlas: a foto é escolhida e enquadrada na hora.
      if (["João", "Mara"].includes(backup.name)) {
        await item.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(portrait.split(",")[1], "base64") });
        await item.getByRole("button", { name: "Confirmar enquadramento" }).click();
      }
      await item.getByRole("button", { name: "Restaurar cópia na campanha" }).click();
      await page.getByRole("status").filter({ hasText: /Nova ficha restaurada|foi criada|recusada|falha/i }).waitFor();
      await page.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ has: page.locator("strong", { hasText: new RegExp(`^${backup.name}$`) }) }).waitFor().catch(async (error) => { throw new Error(`${backup.name}: ${await page.getByRole("status").allTextContents()} ${error.message}`); });
    }
    const sheets = await rows(`character_sheets?campaign_id=eq.${campaign.id}&select=id,name,values,effects,portrait_path`);
    assert.equal(sheets.length, 5);
    for (const { backup } of copies) {
      const sheet = sheets.find((item) => item.name === backup.name);
      assert.ok(sheet, backup.name);
      assert.deepEqual(sheet.values, backup.values, `${backup.name}: valores`);
      assert.deepEqual(sheet.effects, backup.effects, `${backup.name}: efeitos`);
      const inventory = await rows(`character_inventory?sheet_id=eq.${sheet.id}&select=${ITEM}&order=sort_order`);
      assert.deepEqual(inventory, backup.inventory.map((item) => Object.fromEntries(ITEM.split(",").map((key) => [key, item[key]]))), `${backup.name}: inventário`);
      // Eldar (O Um Anel) dispensa foto; as demais ficam ligadas ao arquivo no Storage.
      assert.equal(Boolean(sheet.portrait_path), backup.name !== "Eldar", `${backup.name}: retrato`);
    }
    // Conferência absoluta, para o teste não passar só por repetir o cofre.
    const by = (name) => sheets.find((item) => item.name === name);
    assert.equal(by("Ficha Atlas").values.cla, "Malkaviano");
    assert.equal(by("Ficha Atlas").values.resolucao, 3);
    assert.equal(by("João").values.saude_superficial, 2);
    assert.deepEqual(by("Mara").values.triunfos, ["Arsenal", "Frota"]);
    assert.equal(by("Lívia").effects.length, 2);
    const items = await rows(`character_inventory?sheet_id=eq.${by("Lívia").id}&select=name,equipped&order=sort_order`);
    assert.deepEqual(items, [{ name: "Faca robusta", equipped: true }, { name: "Corvo", equipped: false }]);
    if (shots) await page.screenshot({ path: join(shots, "atlas-restaurado-1440.png"), fullPage: true });
  });
}

try {
  await main();
} catch (error) {
  results.push([false, "preparação", error.stack?.split("\n").slice(0, 8).join("\n      ") ?? String(error)]);
} finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  for (const id of world.campaigns) {
    for (const account of Object.values(world.accounts)) {
      const listed = await fetch(`${config.url}/storage/v1/object/list/character-portraits`, { method: "POST", headers: { ...service(), "Content-Type": "application/json" }, body: JSON.stringify({ prefix: `${id}/${account.id}`, limit: 100 }) }).then((response) => response.json()).catch(() => []);
      const prefixes = listed.map((item) => `${id}/${account.id}/${item.name}`);
      if (prefixes.length) await fetch(`${config.url}/storage/v1/object/character-portraits`, { method: "DELETE", headers: { ...service(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes }) });
    }
  }
  const failures = await world.cleanup();
  if (failures.length) results.push([false, "limpeza", failures.join("\n      ")]);
}
for (const [ok, label, detail] of results) console.log(`${ok ? "PASSOU" : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
const failed = results.filter(([ok]) => !ok).length;
console.log(JSON.stringify({ passed: results.length - failed, failed }));
process.exitCode = failed ? 1 : 0;
