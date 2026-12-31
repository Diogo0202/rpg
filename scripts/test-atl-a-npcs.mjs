// ATL-08: favoritos, versão pessoal, exportação e dossiês com contas reais, na API e na tela.
// Uso: set -a; . env-a; set +a; node scripts/test-atl-a-npcs.mjs (ATL_ONLY filtra, ATL_SHOTS grava telas).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { createWorld, environment } from "./lib/fichas-local.mjs";
import { login, openArea, playwright, reporter, startWeb, webBase } from "./lib/atl-a.mjs";

const config = environment();
const world = createWorld(config, "atln");
const { check, summary } = reporter();
const HOSTILE = '<img src=x onerror="window.__xss=1">';
let web;
let browser;
let accounts;
let campaign;
const npcs = {};

const service = (path) => world.must("service", path);
const rest = (role, path, options) => world.rest(accounts[role].token, path, options);
const must = (role, path, options) => world.must(accounts[role].token, path, options);

async function npc(name, description) {
  const [saved] = await must("mestre", "world_entities", { method: "POST", body: { campaign_id: campaign.id, kind: "npc", name, body: { description }, created_by: accounts.mestre.id } });
  return saved;
}

async function apiCases() {
  const notes = (role) => must(role, `npc_personal_notes?campaign_id=eq.${campaign.id}&select=entity_id,user_id,notes,favorite&order=notes`);

  await check("ATL-08 API cada pessoa favorita e anota só para si; o dono não lê a dos outros", async () => {
    for (const role of ["dono", "mestre", "jogador", "convidado"]) {
      await must(role, "npc_personal_notes", { method: "POST", body: { campaign_id: campaign.id, entity_id: npcs.api.id, favorite: true, notes: `de ${role}` } });
    }
    for (const role of ["dono", "mestre", "jogador", "convidado"]) assert.deepEqual((await notes(role)).map((item) => item.notes), [`de ${role}`], role);
    assert.deepEqual(await notes("fora"), []);
    const denied = await rest("fora", "npc_personal_notes", { method: "POST", body: { campaign_id: campaign.id, entity_id: npcs.api.id } });
    assert.equal(denied.status, 403);
    const peek = await must("dono", `npc_personal_notes?user_id=eq.${accounts.jogador.id}&select=*`);
    assert.deepEqual(peek, []);
    assert.deepEqual((await rest("dono", `npc_personal_notes?user_id=eq.${accounts.jogador.id}`, { method: "PATCH", body: { notes: "invadido" } })).body, []);
    assert.equal((await service(`npc_personal_notes?user_id=eq.${accounts.jogador.id}&select=notes`))[0].notes, "de jogador");
    assert.equal((await service(`world_entities?id=eq.${npcs.api.id}&select=name,version`))[0].version, 1, "o original mudou");
  });

  await check("ATL-08 API saída da campanha e exclusão do NPC tiram o favorito da leitura", async () => {
    await must("dono", `campaign_members?campaign_id=eq.${campaign.id}&user_id=eq.${accounts.convidado.id}`, { method: "DELETE" });
    assert.deepEqual(await must("convidado", "npc_personal_notes?select=*"), []);
    assert.equal((await service(`npc_personal_notes?user_id=eq.${accounts.convidado.id}&select=notes`)).length, 1);
    await must("dono", "campaign_members", { method: "POST", body: { campaign_id: campaign.id, user_id: accounts.convidado.id, role: "guest" } });
    assert.equal((await must("convidado", "npc_personal_notes?select=*")).length, 1);
    await must("mestre", `world_entities?id=eq.${npcs.api.id}`, { method: "DELETE" });
    assert.deepEqual(await notes("jogador"), []);
    assert.deepEqual(await service(`npc_personal_notes?entity_id=eq.${npcs.api.id}&select=*`), []);
  });

  await check("ATL-08 API dossiê é de dono e mestre; ordem parcial, repetida ou vencida é recusada", async () => {
    const id = randomUUID();
    await must("dono", "narrator_dossiers", { method: "POST", body: { id, campaign_id: campaign.id, title: "Da API" } });
    const ids = [];
    for (const title of ["A", "B", "C"]) ids.push((await must("mestre", "narrator_dossier_sections", { method: "POST", body: { dossier_id: id, campaign_id: campaign.id, title } }))[0].id);
    const version = async () => (await service(`narrator_dossiers?id=eq.${id}&select=version`))[0].version;
    const order = async () => (await service(`narrator_dossier_sections?dossier_id=eq.${id}&select=title&order=position`)).map((item) => item.title).join("");
    const reorder = async (role, sections, expected) => rest(role, "rpc/reorder_dossier_sections", { method: "POST", body: { p_dossier_id: id, p_version: expected ?? await version(), p_section_ids: sections } });
    for (const role of ["jogador", "convidado", "fora"]) {
      assert.deepEqual(await must(role, "narrator_dossiers?select=*"), [], role);
      assert.deepEqual(await must(role, "narrator_dossier_sections?select=*"), [], role);
      assert.equal((await reorder(role, [...ids].reverse())).status, 403, role);
    }
    assert.equal((await reorder("mestre", ids.slice(1))).body.code, "22023");
    assert.equal((await reorder("mestre", [ids[0], ids[0], ids[1]])).body.code, "22023");
    assert.equal((await reorder("mestre", [...ids].reverse(), 1)).status, 409);
    assert.equal(await order(), "ABC");
    const expected = await version();
    const [one, two] = await Promise.all([reorder("mestre", [ids[2], ids[0], ids[1]], expected), reorder("dono", [ids[1], ids[2], ids[0]], expected)]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409], "duas reordenações sobre a mesma versão");
    assert.equal(await order(), one.status === 200 ? "CAB" : "BCA");
    await must("dono", `narrator_dossiers?id=eq.${id}`, { method: "DELETE" });
  });
}

const panel = (page) => page.locator('section[aria-label="NPCs e dossiês"]');
const status = (page, text) => panel(page).locator('[role="status"]', { hasText: text }).waitFor();
const shot = async (page, name) => { if (process.env.ATL_SHOTS) await page.screenshot({ path: `${process.env.ATL_SHOTS}/${name}.png`, fullPage: true }); };
const sectionTitles = (page) => panel(page).locator('ol[aria-label="Seções do dossiê"] h4').allTextContents();

async function open(page) {
  await openArea(page, campaign.id, "Mundo");
  await panel(page).getByRole("heading", { name: "Meus NPCs" }).waitFor();
}

async function exported(page, group, format) {
  const download = page.waitForEvent("download");
  await panel(page).getByRole("group", { name: `Exportar ${group}` }).getByRole("button", { name: format }).click();
  return readFile(await (await download).path(), "utf8");
}

async function uiCases() {
  const player = await login(browser, config, accounts.jogador, { acceptDownloads: true });
  // Janela alta: o arrasto precisa ter origem e destino visíveis ao mesmo tempo.
  const master = await login(browser, config, accounts.mestre, { acceptDownloads: true, viewport: { width: 1440, height: 2400 } });
  const owner = await login(browser, config, accounts.dono);
  const mine = async () => (await service(`npc_personal_notes?user_id=eq.${accounts.jogador.id}&campaign_id=eq.${campaign.id}&select=*&order=created_at`));

  await check("ATL-08 tela o jogador favorita, anota a própria versão e o original não muda", async () => {
    await open(player);
    await panel(player).getByRole("button", { name: "Favorito: Barqueiro" }).click();
    await status(player, "NPC marcado como favorito.");
    await panel(player).getByRole("button", { name: "Anotar Barqueiro" }).click();
    await panel(player).getByLabel("Meu nome para o NPC").fill("O Velho");
    await panel(player).getByLabel("Minhas anotações").fill(`deve dinheiro ${HOSTILE}`);
    await panel(player).getByRole("button", { name: "Salvar minha versão" }).click();
    await status(player, "Versão pessoal salva.");
    await open(player);
    await panel(player).getByText("Na minha versão: O Velho").waitFor();
    assert.equal(await panel(player).getByRole("button", { name: "Favorito: Barqueiro" }).getAttribute("aria-pressed"), "true");
    assert.equal(await panel(player).getByRole("heading", { name: "Dossiês do narrador" }).count(), 0, "o jogador vê os dossiês");
    const [original] = await service(`world_entities?id=eq.${npcs.tela.id}&select=name,body,version`);
    assert.deepEqual([original.name, original.body.description, original.version], ["Barqueiro", "leva gente no rio", 1]);
    await open(owner);
    await panel(owner).getByRole("button", { name: "Favorito: Barqueiro" }).waitFor();
    assert.equal(await panel(owner).getByText("O Velho").count(), 0, "o dono lê a versão do jogador");
  });

  await check("ATL-08 tela conflito na versão pessoal preserva o texto", async () => {
    await open(player);
    await panel(player).getByRole("button", { name: "Anotar Barqueiro" }).click();
    await panel(player).getByLabel("Minhas anotações").fill("texto desta tela");
    await must("jogador", `npc_personal_notes?entity_id=eq.${npcs.tela.id}`, { method: "PATCH", body: { notes: "texto da outra tela" } });
    await panel(player).getByRole("button", { name: "Salvar minha versão" }).click();
    await status(player, "Nada foi sobrescrito");
    assert.equal(await panel(player).getByLabel("Minhas anotações").inputValue(), "texto desta tela", "o rascunho sumiu");
    assert.equal((await mine())[0].notes, "texto da outra tela");
    await panel(player).getByRole("button", { name: "Salvar por cima" }).click();
    await status(player, "Versão pessoal salva.");
    assert.equal((await mine())[0].notes, "texto desta tela");
    await must("jogador", `npc_personal_notes?entity_id=eq.${npcs.tela.id}`, { method: "PATCH", body: { notes: `deve dinheiro ${HOSTILE}` } });
  });

  await check("ATL-08 tela exporta em JSON, Markdown e impressão com escape; NPC excluído sai sem recarregar", async () => {
    await open(player);
    await panel(player).getByRole("button", { name: "Favorito: Sumido" }).click();
    await status(player, "NPC marcado como favorito.");
    const json = JSON.parse(await exported(player, "favoritos", "JSON"));
    assert.deepEqual(json.npcs.map((item) => item.name), ["Barqueiro", "Sumido"]);
    assert.equal(json.npcs[0].personalName, "O Velho");
    await must("mestre", `world_entities?id=eq.${npcs.sumido.id}`, { method: "DELETE" });
    const markdown = await exported(player, "favoritos", "Markdown");
    assert.ok(markdown.includes("Barqueiro") && !markdown.includes("Sumido"), "NPC excluído saiu no Markdown");
    assert.ok(!/(^|[^\\])<img/.test(markdown), "Markdown com HTML sem escape");
    await panel(player).getByRole("group", { name: "Exportar favoritos" }).getByRole("button", { name: "Imprimir" }).click();
    const frame = player.locator("iframe[data-print]");
    await frame.waitFor({ state: "attached" });
    const inside = player.frameLocator("iframe[data-print]");
    await inside.locator("h2", { hasText: "Barqueiro" }).waitFor({ state: "attached" });
    assert.equal(await inside.locator("img").count(), 0, "a impressão criou elemento a partir do texto");
    assert.ok((await inside.locator("body").textContent()).includes(HOSTILE), "o texto não saiu inteiro na impressão");
    assert.equal(await frame.getAttribute("sandbox"), "allow-same-origin allow-modals");
    assert.equal(await player.evaluate(() => window.__xss), undefined);
    assert.equal(await panel(player).getByText("Sumido").count(), 0);
    await shot(player, "atl08-jogador");
  });

  await check("ATL-08 tela o jogador tira o favorito e apaga a própria versão", async () => {
    await open(player);
    await panel(player).getByRole("button", { name: "Favorito: Barqueiro" }).click();
    await status(player, "Favorito removido.");
    assert.equal((await mine())[0].favorite, false);
    player.once("dialog", (dialog) => void dialog.accept());
    await panel(player).getByRole("button", { name: "Apagar minha versão de Barqueiro" }).click();
    await status(player, "Versão pessoal apagada.");
    assert.equal((await mine()).length, 0);
  });

  const stored = async () => service(`narrator_dossier_sections?campaign_id=eq.${campaign.id}&select=title,body&order=position`);
  await check("ATL-08 tela o mestre cria dossiê com seções e reordena por teclado e por arrasto", async () => {
    await open(master);
    await panel(master).getByLabel("Título do novo dossiê").fill("Cheia do rio");
    await panel(master).getByRole("button", { name: "Criar dossiê" }).click();
    await status(master, "Dossiê criado.");
    for (const title of ["Abertura", "Virada", "Fecho"]) {
      await panel(master).getByLabel("Título da nova seção").fill(title);
      await panel(master).getByLabel("Texto da nova seção").fill(`texto de ${title}`);
      await panel(master).getByRole("button", { name: "Incluir seção" }).click();
      await panel(master).getByRole("heading", { name: title, level: 4 }).waitFor();
    }
    const up = panel(master).getByRole("button", { name: "Subir Fecho" });
    await up.focus();
    await master.keyboard.press("Enter");
    await status(master, "Ordem salva.");
    await panel(master).locator('ol[aria-label="Seções do dossiê"] li:nth-child(2) h4', { hasText: "Fecho" }).waitFor();
    await master.waitForFunction(() => document.activeElement?.textContent === "Subir Fecho", null, { timeout: 5000 });
    await master.keyboard.press("Enter");
    await panel(master).locator('ol[aria-label="Seções do dossiê"] li:nth-child(1) h4', { hasText: "Fecho" }).waitFor();
    assert.deepEqual((await stored()).map((item) => item.title), ["Fecho", "Abertura", "Virada"]);
    const items = panel(master).locator('ol[aria-label="Seções do dossiê"] > li');
    await items.nth(2).locator("h4").dragTo(items.nth(0).locator("h4"));
    await panel(master).locator('ol[aria-label="Seções do dossiê"] li:nth-child(1) h4', { hasText: "Virada" }).waitFor();
    await open(master);
    await panel(master).getByRole("heading", { name: "Virada", level: 4 }).waitFor();
    assert.deepEqual(await sectionTitles(master), ["Virada", "Fecho", "Abertura"]);
    assert.deepEqual((await stored()).map((item) => item.title), ["Virada", "Fecho", "Abertura"]);
    await shot(master, "atl08-mestre");
  });

  await check("ATL-08 tela conflito na seção e na ordem preserva o texto; dono edita e exporta", async () => {
    await open(owner);
    await panel(owner).getByRole("button", { name: "Editar Virada" }).click();
    await panel(owner).getByLabel("Texto da seção").fill("versão do dono");
    await open(master);
    await panel(master).getByRole("button", { name: "Editar Virada" }).click();
    await panel(master).getByLabel("Texto da seção").fill("versão do mestre");
    await panel(master).getByRole("button", { name: "Salvar seção" }).click();
    await status(master, "Seção salva.");
    await panel(owner).getByRole("button", { name: "Salvar seção" }).click();
    await status(owner, "Nada foi sobrescrito");
    assert.equal(await panel(owner).getByLabel("Texto da seção").inputValue(), "versão do dono", "o rascunho sumiu");
    assert.equal((await stored())[0].body, "versão do mestre");
    await panel(owner).getByRole("button", { name: "Salvar seção por cima" }).click();
    await status(owner, "Seção salva.");
    assert.equal((await stored())[0].body, "versão do dono");
    // A tela do mestre ficou com a versão anterior do dossiê: mover agora é recusado.
    const [dossier] = await service(`narrator_dossiers?campaign_id=eq.${campaign.id}&select=id`);
    await open(master);
    await panel(master).getByRole("heading", { name: "Virada", level: 4 }).waitFor();
    await must("dono", "narrator_dossier_sections", { method: "POST", body: { dossier_id: dossier.id, campaign_id: campaign.id, title: "Extra" } });
    await panel(master).getByRole("button", { name: "Descer Virada" }).click();
    await status(master, "Nada foi sobrescrito");
    assert.deepEqual((await stored()).map((item) => item.title), ["Virada", "Fecho", "Abertura", "Extra"]);
    await panel(master).getByRole("button", { name: "Renomear dossiê" }).click();
    await panel(master).getByLabel("Título do dossiê", { exact: true }).fill("Cheia grande");
    await must("dono", `narrator_dossiers?id=eq.${dossier.id}`, { method: "PATCH", body: { title: "Nome do dono" } });
    await panel(master).getByRole("button", { name: "Salvar título" }).click();
    await status(master, "Nada foi sobrescrito");
    assert.equal(await panel(master).getByLabel("Título do dossiê", { exact: true }).inputValue(), "Cheia grande");
    await panel(master).getByRole("button", { name: "Salvar título por cima" }).click();
    await status(master, "Título salvo.");
    const markdown = await exported(master, "dossiê", "Markdown");
    assert.ok(markdown.startsWith("# Cheia grande") && markdown.indexOf("Virada") < markdown.indexOf("Fecho"));
    assert.deepEqual(JSON.parse(await exported(master, "dossiê", "JSON")).sections.map((item) => item.title), ["Virada", "Fecho", "Abertura", "Extra"]);
  });

  await check("ATL-08 tela o mestre exclui seção e dossiê; conta de fora não abre a campanha", async () => {
    await open(master);
    master.on("dialog", (dialog) => void dialog.accept());
    await panel(master).getByRole("button", { name: "Excluir Extra" }).click();
    await status(master, "Seção excluída.");
    assert.equal((await stored()).length, 3);
    await panel(master).getByRole("button", { name: "Excluir dossiê" }).click();
    await status(master, "Dossiê excluído.");
    assert.deepEqual(await service(`narrator_dossiers?campaign_id=eq.${campaign.id}&select=id`), []);
    const outsider = await login(browser, config, accounts.fora);
    await outsider.goto(`${webBase()}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    assert.equal(await outsider.getByText("Barqueiro").count(), 0);
  });
}

async function main() {
  web = await startWeb(config, "http://127.0.0.1:1");
  browser = await playwright().chromium.launch();
  accounts = await world.createAccounts(["dono", "mestre", "jogador", "convidado", "fora"]);
  campaign = await world.createCampaign("npcs");
  npcs.api = await npc("Da API", "x");
  await apiCases();
  npcs.tela = await npc("Barqueiro", "leva gente no rio");
  npcs.sumido = await npc("Sumido", "some depois");
  await uiCases();
}

let failures = [];
try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  web?.stop();
  failures = await world.cleanup();
  summary(failures);
}
