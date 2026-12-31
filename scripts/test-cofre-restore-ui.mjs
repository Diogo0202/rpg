// FIC-17 pela tela: exportar pelo cofre, restaurar em campanha nova e reler do banco.
// Next, API, login por e-mail (Mailpit) e banco locais. Mesmas variáveis de test:fichas:ui.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb, webBaseFor } from "./lib/web-local.mjs";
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
const webBase = webBaseFor();
let apiServer;
let webServer;
let browser;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}

const notice = (page, text) => page.getByRole("status").filter({ hasText: text }).waitFor();
const copy = (page, name) => page.getByRole("region", { name: "Minhas cópias" }).getByRole("listitem").filter({ has: page.locator("strong", { hasText: name }) });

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

const BUCKET = "character-portraits";
/** Baixa o objeto do Storage real com a sessão de uma conta. */
const downloadAs = (account, path) => fetch(`${config.url}/storage/v1/object/authenticated/${BUCKET}/${path}`, { headers: { apikey: config.publishable, Authorization: `Bearer ${account.token}` } });
/** Objetos de uma pasta, vistos pelo service_role para nada ficar escondido pela RLS. */
async function objectsIn(prefix) {
  const response = await fetch(`${config.url}/storage/v1/object/list/${BUCKET}`, { method: "POST", headers: { apikey: config.service, Authorization: `Bearer ${config.service}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefix }) });
  assert.equal(response.status, 200);
  return (await response.json()).map((object) => object.name);
}

const ITEM = "name,category,quantity,resource_cost,damage_bonus,damage_type,protection,notes,acquired,equipped,sort_order,custom_values";

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, apiServer.base);
  browser = await chromium.launch();
  const { dono, jogador, fora } = await world.createAccounts(["dono", "jogador", "fora"]);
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

  await check("um defeito no meio do arquivo desfaz a ficha inteira no Postgres", async () => {
    const target = await campaignWithModels("rollback");
    const item = (name, extra = {}) => ({ name, category: "equipment", quantity: 1, resource_cost: 0, damage_bonus: 0, damage_type: "superficial", protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0, ...extra });
    const base = createSheetBackup({ name: "ficc-rollback", template: { name: v5.name, version: v5.version, fields: toBackupFields(v5.fields) }, values: v5Values(starters["vampire-v5"]), effects,
      inventory: [item("Primeiro"), item("Do meio", { sort_order: 1 }), item("Último", { sort_order: 2 })] });
    const restore = (backup) => world.rest(dono.token, "rpc/restore_character_backup", { method: "POST", body: { p_campaign_id: target.id, p_template_id: target.models["vampire-v5"], p_backup: backup } });
    const count = async () => [(await rows(`character_sheets?campaign_id=eq.${target.id}&select=id`)).length, (await rows(`character_inventory?campaign_id=eq.${target.id}&select=id`)).length];
    const middle = (patch) => ({ ...base, inventory: base.inventory.map((entry, index) => index === 1 ? { ...entry, ...patch } : entry) });
    const limited = v5.fields.find((field) => field.kind === "number" && Number.isFinite(field.max) && field.id in base.values);
    const broken = {
      "item com quantidade zero": middle({ quantity: 0 }),
      "item com nome vazio": middle({ name: "" }),
      "item com dano acima do limite": middle({ damage_bonus: 11 }),
      "item sem aquisição e equipado": middle({ category: "weapon", acquired: false, equipped: true }),
      "item com tipo de dano desconhecido": middle({ damage_type: "letal" }),
      "efeito com delta fora do limite": { ...base, effects: [base.effects[0], { ...base.effects[0], id: "e2", delta: 11 }] },
      "valor de campo acima do máximo": { ...base, values: { ...base.values, [limited.id]: limited.max + 1 } },
    };
    assert.deepEqual(await count(), [0, 0]);
    for (const [label, backup] of Object.entries(broken)) {
      const result = await restore(backup);
      assert.ok(result.status >= 400 && result.status < 500, `${label}: ${result.status}`);
      assert.deepEqual(await count(), [0, 0], `${label}: sobrou ficha ou item`);
    }
    // O mesmo arquivo sem defeito entra: a recusa acima veio do defeito.
    const good = await restore(base);
    assert.equal(good.status, 200, JSON.stringify(good.body));
    assert.deepEqual(await count(), [1, 3]);
  });

  const page = await login(browser, config, dono);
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
          // Retrato é um recorte da própria página e vai ao Storage real.
          const photo = { name: "retrato.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } }) };
          await copy(page, name).locator('input[type="file"]').setInputFiles(photo);
          await copy(page, name).getByRole("button", { name: "Confirmar enquadramento" }).click();
          await copy(page, name).getByText("Foto escolhida: retrato.png").waitFor();
        }
        await copy(page, name).getByRole("button", { name: "Restaurar cópia na campanha" }).click();
        await page.getByRole("status").filter({ hasText: /Nova ficha restaurada|foi criada|recusada/ }).waitFor().catch(async (error) => { throw new Error(`${name}: ${await page.getByRole("status").allTextContents()} ${error.message}`); });
        await page.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ hasText: name }).waitFor();
      }
      const restored = await sheetsOf(target.id);
      assert.deepEqual(restored.map((sheet) => sheet.name), Object.keys(originals).sort());
      for (const sheet of restored) assert.deepEqual(await stateOf(sheet.id), originals[sheet.name], `${format}: ${sheet.name}`);
      const portrait = restored.find((sheet) => sheet.name === "ficc-Lívia").portrait_path;
      assert.ok(portrait?.startsWith(`${target.id}/${dono.id}/`), "o retrato não foi ligado à ficha V5");
      const member = await downloadAs(jogador, portrait);
      assert.equal(member.status, 200, "membro da mesa não conseguiu baixar a foto");
      assert.equal(member.headers.get("content-type"), "image/webp");
      assert.equal(Buffer.from(await member.arrayBuffer()).subarray(8, 12).toString(), "WEBP");
      const outsider = await downloadAs(fora, portrait);
      assert.ok(outsider.status >= 400, `conta de fora baixou a foto: ${outsider.status}`);
      if (shots) await page.screenshot({ path: join(shots, `cofre-restaurado-${sources.length}.png`), fullPage: true });
    });
  }

  await check("o jogador não restaura o herói evoluído e nada é gravado", async () => {
    const target = await campaignWithModels("jogador");
    const player = await login(browser, config, jogador);
    await openVault(player, target.id);
    await importFile(player, files["ficc-Eldar"], "importada");
    // Com foto, o arquivo sobe antes da RPC; a recusa do banco precisa apagá-lo.
    await copy(player, "ficc-Eldar").locator('input[type="file"]').setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: await player.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } }) });
    await copy(player, "ficc-Eldar").getByRole("button", { name: "Confirmar enquadramento" }).click();
    const uploaded = player.waitForResponse((response) => response.request().method() === "POST" && response.url().includes(`/storage/v1/object/${BUCKET}/${target.id}/`));
    await copy(player, "ficc-Eldar").getByRole("button", { name: "Restaurar cópia na campanha" }).click();
    assert.equal((await uploaded).status(), 200, "a foto não chegou ao Storage");
    await notice(player, "A restauração foi recusada");
    assert.deepEqual(await sheetsOf(target.id), []);
    assert.deepEqual(await objectsIn(`${target.id}/${jogador.id}`), [], "o arquivo enviado ficou no Storage");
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
  // O Storage não é apagado em cascata: tira os retratos enviados, mesmo com teste reprovado.
  for (const id of world.campaigns) {
    for (const account of Object.values(world.accounts)) {
      const names = await objectsIn(`${id}/${account.id}`).catch(() => []);
      if (!names.length) continue;
      const removed = await fetch(`${config.url}/storage/v1/object/${BUCKET}`, { method: "DELETE", headers: { apikey: config.service, Authorization: `Bearer ${config.service}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names.map((name) => `${id}/${account.id}/${name}`) }) });
      if (!removed.ok) results.push([false, "limpeza do Storage", `${removed.status} ${await removed.text()}`]);
    }
  }
  const failures = await world.cleanup();
  if (failures.length) results.push([false, "limpeza", failures.join("\n      ")]);
}
for (const [ok, label, detail] of results) console.log(`${ok ? "PASSOU" : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
const failed = results.filter(([ok]) => !ok).length;
console.log(JSON.stringify({ passed: results.length - failed, failed }));
process.exitCode = failed ? 1 : 0;
