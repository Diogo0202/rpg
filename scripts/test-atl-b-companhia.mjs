// SIS-06: O Um Anel v3 e Companhia na web contra o banco local, com contas reais e conflito de versão.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { apiClient, createWorld, environment, root, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb } from "./lib/atl-b-web.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, "com");
const webBase = `http://localhost:${process.env.FICHAS_WEB_PORT || 3101}`;
const results = [];
let webServer; let apiServer; let browser;

// A API recusa com 429 acima de 10 pedidos simultâneos. O teste repete, para não ler erro como resposta
// nem aceitar o 429 como se fosse a recusa de permissão.
const patient = (call) => async (...args) => {
  for (let attempt = 0; ; attempt += 1) {
    const response = await call(...args);
    if (response.status !== 429 || attempt === 20) return response;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
};

async function check(label, run) {
  try { await run(); results.push(true); console.log(`ok - ${label}`); }
  catch (error) { results.push(false); console.log(`FALHOU - ${label}\n      ${error.message.split("\n").slice(0, 10).join("\n      ")}`); }
}
const until = async (run, message) => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await run()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.fail(message);
};

/** Preenche o construtor v3 com as mesmas escolhas do teste de tela com dados fixos. */
export async function fillHero(page, name) {
  const pick = (label, value) => page.getByLabel(label, { exact: true }).selectOption(value);
  const group = (title) => page.getByText(title).locator("..");
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("Idade", { exact: true }).fill("125");
  await pick("Cultura heroica", "Elfos de Lindon");
  await pick("Conjunto cultural", "1");
  await pick("Perícia favorecida da cultura", "song");
  await group("Características notáveis").getByLabel("Ágil", { exact: true }).check();
  await group("Características notáveis").getByLabel("Alegre", { exact: true }).check();
  await pick("Chamado", "Erudito");
  const { RING_CATALOG } = await import("../shared/one-ring/creation.ts");
  for (const id of RING_CATALOG.callings.find((item) => item.name === "Erudito").favoured.slice(0, 2)) {
    await group("Perícias favorecidas do Chamado").getByLabel(RING_CATALOG.skills.find((item) => item.id === id).label, { exact: true }).check();
  }
  await pick("Proficiência cultural (2)", "arcos");
  await pick("Outra proficiência (1)", "espadas");
  await page.getByLabel("Arco · carga 2", { exact: true }).check();
  await pick("Virtude inicial", "resilience");
  await pick("Recompensa inicial", "keen");
  await pick("Item que recebe a Recompensa", "bow");
  await page.getByText("Escolhas válidas.").waitFor();
}

async function openCampaign(page, campaignId) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
}
const openArea = async (page, campaignId, area) => { await openCampaign(page, campaignId); await page.locator("nav button", { hasText: area }).click(); };
const openSheets = async (page, campaignId) => { await openCampaign(page, campaignId); await page.getByRole("button", { name: "Fichas e modelos" }).click(); };

async function main() {
  const accounts = await world.createAccounts(["dono", "mestre", "jogador", "jogador2", "convidado", "fora"]);
  const { dono, mestre, jogador, jogador2, convidado, fora } = accounts;
  const campaign = await world.createCampaign("anel", "dono", { mestre: "master", jogador: "player", jogador2: "player", convidado: "guest" });
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, webBase, apiServer.base);
  browser = await chromium.launch();
  const api = patient(apiClient(apiServer.base));
  const fixture = JSON.parse(readFileSync(join(root, "backend", "tests", "fixtures", "one_ring_v3_starter.json"), "utf8"));
  await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name: fixture.template.name, version: 3, status: "approved", approved_at: new Date().toISOString(), schema: fixture.template,
  } });
  const sheets = () => world.must(dono.token, `character_sheets?campaign_id=eq.${campaign.id}&select=*&order=name`);
  const company = async () => (await api(dono.token, `/api/v1/campaigns/${campaign.id}/one-ring/company`)).body;
  const command = (account, kind, expected_version, payload) => api(account.token, `/api/v1/campaigns/${campaign.id}/one-ring/company/commands`,
    { method: "POST", body: { operation_id: crypto.randomUUID(), expected_version, kind, payload } });

  const pages = {};
  for (const account of ["mestre", "jogador", "jogador2", "convidado", "fora"]) pages[account] = await login(browser, config, webBase, accounts[account]);

  await check("web: os dois jogadores criam o herói v3 pelo construtor, com inventário inicial", async () => {
    for (const [role, name] of [["jogador", "Lindir"], ["jogador2", "Haleth"]]) {
      const page = pages[role];
      await openCampaign(page, campaign.id);
      await page.getByRole("button", { name: /O Um Anel 2ª edição v3/ }).click();
      await fillHero(page, name);
      await page.getByRole("button", { name: "Criar ficha e inventário" }).click();
      await page.getByText("Ficha salva e selecionada para a sessão.").waitFor()
        .catch(async (error) => { console.log(role, (await page.locator("body").innerText()).slice(-900)); throw error; });
    }
    const rows = await sheets();
    assert.deepEqual(rows.map((row) => [row.name, row.owner_id]), [["Haleth", jogador2.id], ["Lindir", jogador.id]]);
    const inventory = await world.must(dono.token, `character_inventory?campaign_id=eq.${campaign.id}&select=id,sheet_id`);
    assert.ok(rows.every((row) => inventory.some((item) => item.sheet_id === row.id)), "ficha sem inventário");
  });

  const [haleth, lindir] = await sheets();
  const page = pages.jogador;
  const preview = page.locator("aside.sheet-preview-card");
  const note = () => preview.locator("label.sheet-preview-input", { hasText: /^Notas/ }).locator("textarea, input");
  const openOwn = async () => {
    await openSheets(page, campaign.id);
    await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption(lindir.id);
    await note().waitFor();
  };
  const save = () => page.getByRole("button", { name: "Salvar ficha" }).click();
  const stored = async (id) => (await world.must(dono.token, `character_sheets?id=eq.${id}&select=*`))[0];

  await check("web: o jogador edita a própria ficha e a gravação sobe a versão", async () => {
    await openOwn();
    await note().fill("Partiu de Lindon");
    await save();
    await until(async () => (await stored(lindir.id)).values.notas === "Partiu de Lindon", "a nota não foi gravada");
    assert.equal((await stored(lindir.id)).version, lindir.version + 1);
  });
  await check("web: conflito de versão recusa a gravação antiga e mantém o texto na tela", async () => {
    await openOwn();
    const before = await stored(lindir.id);
    await note().fill("Texto do jogador");
    await world.must(dono.token, `character_sheets?id=eq.${lindir.id}`, { method: "PATCH", body: { values: { ...before.values, notas: "Texto do dono" }, version: before.version + 1 } });
    await save();
    await preview.locator(".sheet-feedback").filter({ hasText: /mudou|versão|conflit/i }).first().waitFor();
    assert.equal((await stored(lindir.id)).values.notas, "Texto do dono");
    assert.equal(await note().inputValue(), "Texto do jogador");
  });
  await check("o jogador não altera a ficha do outro jogador, nem pelo banco nem pela API", async () => {
    const direct = await world.rest(jogador.token, `character_sheets?id=eq.${haleth.id}`, { method: "PATCH", body: { name: "Invadida" } });
    assert.ok(direct.status >= 400 || direct.body.length === 0, JSON.stringify(direct.body));
    const viaApi = await api(jogador.token, `/api/v1/sheets/${haleth.id}`, { method: "PATCH", body: { expected_version: haleth.version, name: "Invadida" } });
    assert.ok(viaApi.status >= 400, JSON.stringify(viaApi.body));
    assert.equal((await stored(haleth.id)).name, "Haleth");
  });

  const narrator = pages.mestre;
  const panel = (who) => who.locator('section[aria-labelledby="one-ring-company-title"]');
  await check("web: o mestre forma a Companhia e inclui as duas fichas", async () => {
    await openArea(narrator, campaign.id, "Companhia");
    await narrator.getByLabel("Nome da Companhia").fill("Companhia do Norte");
    await narrator.getByRole("button", { name: "Criar Companhia" }).click();
    await narrator.getByRole("heading", { name: "Companhia do Norte" }).waitFor();
    for (const name of ["Lindir", "Haleth"]) {
      await panel(narrator).getByLabel("Ficha aprovada").selectOption({ label: name });
      await panel(narrator).getByRole("button", { name: "Adicionar ficha" }).click();
      await panel(narrator).getByLabel(`Foco de ${name}`).waitFor();
    }
    assert.equal((await company()).members.length, 2);
  });
  await check("web: cada jogador só escolhe o Foco da própria ficha e não vê controles do narrador", async () => {
    await openArea(page, campaign.id, "Companhia");
    const own = panel(page).getByLabel("Foco de Lindir");
    await own.waitFor();
    assert.equal(await own.isDisabled(), false);
    assert.equal(await panel(page).getByLabel("Foco de Haleth").isDisabled(), true);
    assert.equal(await panel(page).getByRole("button", { name: /Gastar|Restaurar|Remover|Adicionar ficha|Encerrar/ }).count(), 0);
    await own.selectOption({ label: "Haleth" });
    await until(async () => (await company()).focuses.length === 1, "o Foco não chegou ao banco");
    assert.equal((await company()).focuses[0].source_sheet_id, lindir.id);
    const version = (await company()).company.version;
    const foreign = await command(jogador, "set_focus", version, { source_sheet_id: haleth.id, target_sheet_id: lindir.id });
    assert.ok(foreign.status >= 400, JSON.stringify(foreign.body));
    assert.ok((await command(jogador, "spend", version, { amount: 1, reason: "sem permissão" })).status >= 400);
    assert.equal((await company()).focuses.length, 1);
  });
  await check("web: o convidado lê sem alterar e a conta de fora não vê nada", async () => {
    const guest = pages.convidado;
    await openArea(guest, campaign.id, "Companhia");
    await panel(guest).getByLabel("Foco de Lindir").waitFor();
    for (const select of await panel(guest).getByRole("combobox", { name: /^Foco de/ }).all()) assert.equal(await select.isDisabled(), true);
    assert.equal(await panel(guest).getByRole("button", { name: /Gastar|Restaurar|Remover|Adicionar ficha|Encerrar/ }).count(), 0);
    const version = (await company()).company.version;
    assert.ok((await command(convidado, "set_focus", version, { source_sheet_id: lindir.id, target_sheet_id: null })).status >= 400);
    const outside = await api(fora.token, `/api/v1/campaigns/${campaign.id}/one-ring/company`);
    assert.ok(outside.status >= 400 || !outside.body.company, JSON.stringify(outside.body));
    assert.ok((await command(fora, "spend", version, { amount: 1, reason: "fora" })).status >= 400);
    const table = await world.rest(fora.token, `one_ring_companies?campaign_id=eq.${campaign.id}&select=id`);
    assert.ok(table.status >= 400 || table.body.length === 0, JSON.stringify(table.body));
    assert.equal((await company()).company.version, version);
  });
  await check("web: gasto feito offline sobre versão antiga vira conflito e pode ser reaplicado", async () => {
    await openArea(narrator, campaign.id, "Companhia");
    await panel(narrator).getByLabel("Motivo").waitFor();
    const start = (await company()).company;
    await narrator.context().setOffline(true);
    await panel(narrator).getByLabel("Motivo").fill("Gasto do mestre");
    await panel(narrator).getByRole("button", { name: "Gastar" }).click();
    await narrator.getByText("1 operação(ões) pendentes").waitFor();
    const other = await command(dono, "spend", start.version, { amount: 1, reason: "Gasto do dono" });
    assert.equal(other.status, 200, JSON.stringify(other.body));
    await narrator.context().setOffline(false);
    const conflict = narrator.getByRole("alert").filter({ hasText: "alteração em conflito" });
    await conflict.waitFor();
    assert.equal((await company()).company.society_current, start.society_current - 1);
    await conflict.getByRole("button", { name: "Reaplicar" }).click();
    await conflict.waitFor({ state: "detached" });
    const sync = narrator.getByRole("button", { name: "Sincronizar" });
    if (await sync.count()) await sync.click();
    await until(async () => (await company()).company.society_current === start.society_current - 2, "o gasto reaplicado não chegou");
  });
}

try { await main(); }
catch (error) { console.error(error.message.split("\n").slice(0, 20).join("\n")); results.push(false); }
finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  for (const failure of await world.cleanup()) console.error(`limpeza: ${failure}`);
  console.log(`${results.filter(Boolean).length}/${results.length}`);
  process.exitCode = results.every(Boolean) ? 0 : 1;
}
