// SIS-04 na interface: sobe uma ficha de SotDL do nível 2 ao 3 e do 3 ao 4 pelo editor web e confere o banco.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { apiClient, createWorld, environment, localUrl, portraitPath, root, startApi, waitFor, stopOnExit } from "./lib/fichas-local.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, "sot");
const webBase = `http://localhost:${process.env.FICHAS_WEB_PORT || 3101}`;
let webServer; let apiServer; let browser;

async function startWeb(apiBase) {
  const front = join(root, "frontend");
  const nextEnv = join(front, "next-env.d.ts");
  const original = readFileSync(nextEnv);
  const child = spawn(process.execPath, [join(front, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", new URL(webBase).port], {
    cwd: front, stdio: "ignore",
    env: {
      ...process.env, NEXT_PUBLIC_SUPABASE_URL: config.url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.publishable,
      NEXT_PUBLIC_API_URL: apiBase, NEXT_PUBLIC_CLARITY_ENABLED: "false", NEXT_PUBLIC_ADSENSE_ENABLED: "false",
      NEXT_TELEMETRY_DISABLED: "1", SUPABASE_SERVICE_ROLE_KEY: "",
    },
  });
  const stop = stopOnExit(() => { child.kill(); writeFileSync(nextEnv, original); });
  try { await waitFor(`${webBase}/login`, 45000); } catch (error) { stop(); throw error; }
  return { stop };
}

async function login(account) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  context.setDefaultTimeout(15000);
  await context.route("**/storage/v1/**", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    headers: { "access-control-allow-origin": webBase, "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-allow-credentials": "true" },
    body: route.request().url().includes("/sign") ? "[]" : '{"Key":"ok","Id":"ok"}',
  }));
  const page = await context.newPage();
  const inbox = async () => (await (await fetch(`${config.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${account.email}`)}`)).json()).messages ?? [];
  await page.goto(`${webBase}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("E-mail do convite").fill(account.email);
  await page.getByRole("button", { name: "Enviar link de acesso" }).click();
  await page.getByText("o link chegará em instantes").waitFor();
  let message;
  for (let attempt = 0; attempt < 40 && !message; attempt += 1) {
    message = (await inbox())[0];
    if (!message) await page.waitForTimeout(150);
  }
  assert.ok(message, "o e-mail com o link não chegou ao Mailpit");
  const mail = await (await fetch(`${config.mailpit}/api/v1/message/${message.ID}`)).json();
  const link = mail.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)[1].replaceAll("&amp;", "&");
  localUrl(link, "link do e-mail");
  const code = new URL((await fetch(link, { redirect: "manual" })).headers.get("location")).searchParams.get("code");
  await page.goto(`${webBase}/auth/callback?code=${code}`);
  await page.waitForURL(`${webBase}/app`);
  return page;
}

async function main() {
  const accounts = await world.createAccounts(["dono", "jogador"]);
  const { dono, jogador } = accounts;
  const campaign = await world.createCampaign("sotdl", "dono", { jogador: "player" });
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(apiServer.base);
  browser = await chromium.launch();
  const starter = SYSTEM_STARTERS.find((item) => item.id === "shadow-demon-lord").template;
  const [template] = await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name: "sot-modelo", version: 1, status: "approved", approved_at: new Date().toISOString(),
    schema: { ...starter, name: "sot-modelo", system_key: "shadow-demon-lord" },
  } });
  // A ficha nasce no nível 0 (o gatilho confere a ancestralidade) e é levada ao nível 2 pelo dono.
  const born = { nome: "Irmã Clara", sistema: "Shadow of the Demon Lord", ancestralidade: "Humano", ancestralidade_atributo: "Força +1", nivel: 0,
    forca: 11, agilidade: 10, intelecto: 10, vontade: 10, bonus_saude: 0, bonus_defesa: 0, bonus_percepcao: 0, deslocamento: 10, poder: 0, corrupcao: 0, talentos: [] };
  const [sheet] = await world.must(dono.token, "character_sheets", { method: "POST", body: {
    campaign_id: campaign.id, template_id: template.id, owner_id: jogador.id, name: "Irmã Clara", portrait_path: portraitPath(campaign.id, jogador.id), values: born,
  } });
  await world.must(dono.token, `character_sheets?id=eq.${sheet.id}`, { method: "PATCH", body: {
    values: { ...born, nivel: 2, trilha_novato: "Guerreira", trilha_especialista: "Elementalist", bonus_saude: 4 },
  } });
  const stored = async () => (await world.must(dono.token, `character_sheets?id=eq.${sheet.id}&select=values,version`))[0];

  const page = await login(jogador);
  await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Fichas e modelos" }).click();
  await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption(sheet.id);
  const preview = page.locator("aside.sheet-preview-card");
  const field = (label) => preview.locator("label.sheet-preview-input", { hasText: label }).locator("input, select").first();
  await field("Nível").waitFor();
  const save = () => page.getByRole("button", { name: "Salvar ficha" }).click();

  await field("Nível").fill("3");
  await save();
  await preview.getByText("Escolha 2 atributos").waitFor();
  let row = await stored();
  assert.equal(row.values.bonus_saude, 6);
  assert.equal(row.values.poder, 1);
  assert.deepEqual(row.values.talentos, ["Elemental Attunement"]);
  assert.deepEqual([row.values.forca, row.values.agilidade, row.values.intelecto, row.values.vontade], [11, 10, 10, 10]);
  console.log("ok - nível 3 soma Saúde, Poder e talento na web e não mexe nos atributos");
  // Segundo salvamento sem subir de nível: o formulário já mostra a soma e nada é desfeito nem repetido.
  await preview.locator("label.sheet-preview-input", { hasText: "História" }).locator("input, textarea").fill("Voltou da trincheira");
  await save();
  await page.waitForFunction(() => document.querySelector("aside.sheet-preview-card")?.textContent?.includes("Ficha salva"));
  for (let attempt = 0; attempt < 40 && (await stored()).values.historia !== "Voltou da trincheira"; attempt += 1) await page.waitForTimeout(150);
  row = await stored();
  assert.equal(row.values.historia, "Voltou da trincheira");
  assert.equal(row.values.bonus_saude, 6);
  assert.deepEqual(row.values.talentos, ["Elemental Attunement"]);
  console.log("ok - salvar de novo não desfaz nem repete a soma");

  await field("Nível").fill("4");
  await save();
  await preview.getByText("o benefício de ancestralidade não tem página conferida").waitFor();
  assert.equal((await stored()).values.bonus_saude, 6);
  console.log("ok - nível 4 avisa que é manual");

  const api = apiClient(apiServer.base);
  row = await stored();
  const patched = await api(jogador.token, `/api/v1/sheets/${sheet.id}`, { method: "PATCH", body: { expected_version: row.version, values: { ...row.values, nivel: 5 } } });
  assert.equal(patched.status, 200, JSON.stringify(patched.body));
  const back = await api(jogador.token, `/api/v1/sheets/${sheet.id}`, { method: "PATCH", body: { expected_version: patched.body.version, values: { ...patched.body.values, nivel: 6 } } });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  assert.equal(back.body.values.bonus_saude, 8);
  assert.deepEqual(back.body.values.talentos, ["Elemental Attunement", "Forceful Attunement"]);
  console.log("ok - a API soma o nível 6 da trilha");

  const refused = await api(jogador.token, `/api/v1/sheets/${sheet.id}`, { method: "PATCH", body: { expected_version: back.body.version, values: { ...back.body.values, nivel: 5 } } });
  assert.ok(refused.status >= 400, JSON.stringify(refused.body));
  console.log("ok - a API segue recusando a descida de nível");

  await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Fichas e modelos" }).click();
  await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption(sheet.id);
  await field("Nível").waitFor();
  await field("Nível").fill("5");
  await save();
  await preview.getByText("desfiz a soma do nível 6").waitFor();
  row = await stored();
  assert.deepEqual([row.values.bonus_saude, row.values.talentos], [6, ["Elemental Attunement"]]);
  await field("Nível").fill("6");
  await save();
  await preview.getByText("o campo pode já conter a soma").waitFor();
  row = await stored();
  assert.deepEqual([row.values.bonus_saude, row.values.talentos], [8, ["Elemental Attunement", "Forceful Attunement"]]);
  console.log("ok - descer e subir de novo na web não soma duas vezes");
}

try { await main(); }
catch (error) { console.error(error.message.split("\n").slice(0, 20).join("\n")); process.exitCode = 1; }
finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  for (const failure of await world.cleanup()) console.error(`limpeza: ${failure}`);
}
