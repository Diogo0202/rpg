// FIC-17 pela tela: exportar pelo cofre, restaurar em campanha nova e reler do banco.
// Next, API, login por e-mail (Mailpit) e banco locais. Mesmas variáveis de test:fichas:ui.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createWorld, environment, localUrl, root, startApi, waitFor, stopOnExit } from "./lib/fichas-local.mjs";
import { createSheetBackup, toBackupFields } from "../frontend/lib/sheet-backup.ts";
import { fieldOptions } from "../shared/rules/sheet-creation.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { evaluateOneRing } from "../shared/one-ring/creation.ts";
import { ringInput } from "../frontend/tests/one-ring-fixture.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
const shots = process.env.FICHAS_SHOTS;
const results = [];
const webBase = `http://localhost:${process.env.FICHAS_WEB_PORT || 3103}`;
let apiServer;
let webServer;
let browser;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}

async function startWeb(apiBase) {
  const front = join(root, "frontend");
  const nextEnv = join(front, "next-env.d.ts");
  const original = readFileSync(nextEnv);
  if (await fetch(`${webBase}/login`).then(() => true, () => false)) throw new Error("Porta do Next ocupada; defina FICHAS_WEB_PORT.");
  const child = spawn(process.execPath, [join(front, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", new URL(webBase).port], {
    cwd: front,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: config.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.publishable,
      NEXT_PUBLIC_API_URL: apiBase,
      NEXT_PUBLIC_CLARITY_ENABLED: "false",
      NEXT_PUBLIC_ADSENSE_ENABLED: "false",
      NEXT_TELEMETRY_DISABLED: "1",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
    stdio: "ignore",
  });
  const stop = stopOnExit(() => { child.kill(); writeFileSync(nextEnv, original); });
  try { await waitFor(`${webBase}/login`, 60000); } catch (error) { stop(); throw error; }
  return { stop };
}

/** Mesmo login de test-fichas-ui: formulário, link no Mailpit e callback do Next. */
async function login(account) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  context.setDefaultTimeout(30000);
  await context.route("**/storage/v1/**", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    headers: { "access-control-allow-origin": webBase, "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-allow-credentials": "true" },
    body: route.request().url().includes("/sign") ? "[]" : '{"Key":"ok","Id":"ok"}',
  }));
  const page = await context.newPage();
  const inbox = async () => (await (await fetch(`${config.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${account.email}`)}`)).json()).messages ?? [];
  const before = new Set((await inbox()).map((message) => message.ID));
  await page.goto(`${webBase}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("E-mail do convite").fill(account.email);
  await page.getByRole("button", { name: "Enviar link de acesso" }).click();
  await page.getByText("o link chegará em instantes").waitFor();
  let message;
  for (let attempt = 0; attempt < 80 && !message; attempt += 1) {
    message = (await inbox()).find((item) => !before.has(item.ID));
    if (!message) await page.waitForTimeout(150);
  }
  assert.ok(message, "o e-mail com o link não chegou ao Mailpit");
  const mail = await (await fetch(`${config.mailpit}/api/v1/message/${message.ID}`)).json();
  const link = mail.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)[1].replaceAll("&amp;", "&");
  localUrl(link, "link do e-mail");
  const verified = await fetch(link, { redirect: "manual" });
  const code = new URL(verified.headers.get("location")).searchParams.get("code");
  assert.ok(code, "o Auth não devolveu o código PKCE");
  await page.goto(`${webBase}/auth/callback?code=${code}`);
  await page.waitForURL(`${webBase}/app`);
  return page;
}

const notice = (page, text) => page.getByRole("status").filter({ hasText: text }).waitFor();
const copy = (page, name) => page.getByRole("region", { name: "Minhas copias" }).getByRole("listitem").filter({ has: page.locator("strong", { hasText: name }) });

async function openVault(page, campaignId) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: "Cofre local" }).click();
  await page.getByRole("heading", { name: "Cofre local de fichas" }).waitFor();
}

async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { name: file.suggestedFilename(), mimeType: "application/json", buffer: readFileSync(await file.path()) };
}

async function importFile(page, file, expected) {
  await page.getByLabel("Selecionar arquivo JSON").setInputFiles(file);
  const action = page.getByRole("button", { name: "Validar e importar para cofre local" });
  await action.click();
  await notice(page, expected);
}

/** Valores obrigatórios do starter preenchidos; vazios saem, porque o banco os recusa. */
function v5Values(starter) {
  const values = { ...starter.values, nome: "ficc-Lívia" };
  for (const field of starter.template.fields) {
    const current = values[field.id];
    const empty = current === undefined || current === "" || current === false || (Array.isArray(current) && !current.length);
    if (!field.required || ["formula", "roll"].includes(field.kind) || !empty) continue;
    values[field.id] = field.kind === "select" ? fieldOptions(starter.template, field, values)[0] : field.kind === "collection" ? ["Item"] : field.kind === "checkbox" ? true : field.kind === "number" ? field.min ?? 1 : "Texto";
  }
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ""));
}

const ITEM = "name,category,quantity,resource_cost,damage_bonus,damage_type,protection,notes,acquired,equipped,sort_order,custom_values";

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(apiServer.base);
  browser = await chromium.launch();
  const { dono, jogador } = await world.createAccounts(["dono", "jogador"]);
  const rows = (path) => world.must(dono.token, path);
  const starters = Object.fromEntries(["one-ring", "vampire-v5"].map((id) => [id, SYSTEM_STARTERS.find((item) => item.id === id)]));

  async function campaignWithModels(label) {
    const campaign = await world.createCampaign(label, "dono", { jogador: "player" });
    const models = {};
    for (const [id, { template }] of Object.entries(starters)) {
      const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: template.name, version: template.version, status: "approved", schema: template, approved_at: new Date().toISOString() } });
      models[id] = model.id;
    }
    return { ...campaign, models };
  }
  const stateOf = async (sheetId) => {
    const [sheet] = await rows(`character_sheets?id=eq.${sheetId}&select=name,values,effects`);
    return { ...sheet, inventory: await rows(`character_inventory?sheet_id=eq.${sheetId}&select=${ITEM}&order=sort_order`) };
  };
  const sheetsOf = (campaignId) => rows(`character_sheets?campaign_id=eq.${campaignId}&select=id,name,portrait_path&order=name`);

  const origin = await campaignWithModels("origem");
  const effects = [{ id: "e1", label: "Ferido", delta: -2, enabled: true, applies_to_tags: ["fisico"], exempt_tags: [], remaining_scenes: 1, source_note: null }];
  const hero = await world.must(dono.token, "rpc/create_one_ring_sheet", { method: "POST", body: { p_campaign_id: origin.id, p_template_id: origin.models["one-ring"], p_name: "ficc-Eldar", p_values: evaluateOneRing({ ...ringInput(), nome: "ficc-Eldar", anel_elmo: true, anel_escudo: "buckler", anel_itens_uteis: ["awe:Amuleto de família"] }).values } });
  // A mesa joga: esperança gasta, sombra, ferimento, experiência e perícia comprada.
  await world.must(dono.token, `character_sheets?id=eq.${hero.id}`, { method: "PATCH", body: { values: { ...hero.values, esperanca: hero.values.esperanca - 1, sombra: 2, ferido: true, experiencia: 3, awe: 4 }, effects } });
  // Ficha já evoluída: entra pela RPC de restauração, que quem mestra usa sem passar pelas regras de criação.
  const v5 = starters["vampire-v5"].template;
  const seeded = await world.must(dono.token, "rpc/restore_character_backup", { method: "POST", body: { p_campaign_id: origin.id, p_template_id: origin.models["vampire-v5"], p_backup: createSheetBackup({
    name: "ficc-Lívia", template: { name: v5.name, version: v5.version, fields: toBackupFields(v5.fields) }, values: v5Values(starters["vampire-v5"]), effects,
    inventory: [{ name: "Faca", category: "weapon", quantity: 1, resource_cost: 1, damage_bonus: 2, damage_type: "aggravated", protection: 0, notes: "n", acquired: true, equipped: true, sort_order: 0 }],
  }) } });
  const vampire = Array.isArray(seeded) ? seeded[0] : seeded;
  const originals = { "ficc-Eldar": await stateOf(hero.id), "ficc-Lívia": await stateOf(vampire.id) };
  assert.equal(originals["ficc-Eldar"].inventory.filter((item) => item.equipped && item.category === "armor").length, 2);

  const page = await login(dono);
  const files = {};
  await check("o mestre exporta pelo cofre o herói evoluído e a ficha V5", async () => {
    await openVault(page, origin.id);
    for (const name of Object.keys(originals)) {
      await page.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Copiar para cofre local" }).click();
      await notice(page, `Cópia local de “${name}” salva.`);
      files[name] = await download(page, copy(page, name).getByRole("button", { name: "Exportar JSON" }));
    }
    files.universal = await download(page, page.getByRole("button", { name: "Exportar cofre no formato universal" }));
    assert.deepEqual(JSON.parse(files.universal.buffer).documents.map((document) => document.system.id).sort(), ["one-ring", "vampire-v5"]);
  });

  for (const [format, sources] of [["backup Nexus", ["ficc-Eldar", "ficc-Lívia"]], ["formato universal", ["universal"]]]) {
    const target = await campaignWithModels(`destino-${sources.length}`);
    await check(`o mestre restaura pelo ${format} numa campanha nova e o banco confere`, async () => {
      // Só o arquivo leva a ficha: o cofre do navegador é esvaziado antes.
      await page.evaluate(() => localStorage.clear());
      await openVault(page, target.id);
      for (const source of sources) await importFile(page, files[source], source === "universal" ? "Formato universal: 2 ficha(s) aberta(s)" : "importada");
      for (const name of Object.keys(originals)) {
        if (name === "ficc-Lívia") {
          // Retrato é um recorte da própria página; o Storage não roda no banco local, só o envio é simulado.
          const photo = { name: "retrato.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } }) };
          await copy(page, name).locator('input[type="file"]').setInputFiles(photo);
          await copy(page, name).getByText("Foto escolhida: retrato.png").waitFor();
        }
        await copy(page, name).getByRole("button", { name: "Restaurar cópia na campanha" }).click();
        await page.getByRole("status").filter({ hasText: /Nova ficha restaurada|foi criada|recusada/ }).waitFor().catch(async (error) => { throw new Error(`${name}: ${await page.getByRole("status").allTextContents()} ${error.message}`); });
        await page.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ hasText: name }).waitFor();
      }
      const restored = await sheetsOf(target.id);
      assert.deepEqual(restored.map((sheet) => sheet.name), Object.keys(originals).sort());
      for (const sheet of restored) assert.deepEqual(await stateOf(sheet.id), originals[sheet.name], `${format}: ${sheet.name}`);
      assert.ok(restored.find((sheet) => sheet.name === "ficc-Lívia").portrait_path, "o retrato não foi ligado à ficha V5");
      if (shots) await page.screenshot({ path: join(shots, `cofre-restaurado-${sources.length}.png`), fullPage: true });
    });
  }

  await check("o jogador não restaura o herói evoluído e nada é gravado", async () => {
    const target = await campaignWithModels("jogador");
    const player = await login(jogador);
    await openVault(player, target.id);
    await importFile(player, files["ficc-Eldar"], "importada");
    await copy(player, "ficc-Eldar").getByRole("button", { name: "Restaurar cópia na campanha" }).click();
    await notice(player, "A restauração foi recusada");
    assert.deepEqual(await sheetsOf(target.id), []);
    if (shots) await player.screenshot({ path: join(shots, "cofre-jogador-recusado.png"), fullPage: true });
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
  const failures = await world.cleanup();
  if (failures.length) results.push([false, "limpeza", failures.join("\n      ")]);
}
for (const [ok, label, detail] of results) console.log(`${ok ? "PASSOU" : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
const failed = results.filter(([ok]) => !ok).length;
console.log(JSON.stringify({ passed: results.length - failed, failed }));
process.exitCode = failed ? 1 : 0;
