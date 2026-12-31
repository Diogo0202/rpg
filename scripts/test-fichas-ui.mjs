// Fichas modulares na interface: Next real, login por link de e-mail (Mailpit), API e banco locais.
// Uso: mesmas variáveis de test:fichas:api. FICHAS_WEB_URL reaproveita um Next já em execução.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import {
  apiClient, createSheet, createTemplate, createWorld, environment, localUrl, portraitPath, root, startApi, templateSchema, waitFor, stopOnExit
} from "./lib/fichas-local.mjs";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { evaluateOneRing } from "../shared/one-ring/creation.ts";
import { ringInput } from "../frontend/tests/one-ring-fixture.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "fica");
const results = [];
const shots = process.env.FICHAS_SHOTS;
// localhost: o redirecionamento do callback usa o host do Next, e os cookies precisam bater.
const webBase = process.env.FICHAS_WEB_URL ? localUrl(process.env.FICHAS_WEB_URL, "FICHAS_WEB_URL") : `http://localhost:${process.env.FICHAS_WEB_PORT || 3101}`;
let apiServer;
let webServer;
let browser;

async function check(label, run) {
  if (process.env.FICHAS_ONLY && !label.includes(process.env.FICHAS_ONLY)) return;
  const started = Date.now();
  try { await run(); results.push([true, label, `${((Date.now() - started) / 1000).toFixed(1)}s`]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 8).join("\n      ")]); }
}

async function startWeb(apiBase) {
  if (process.env.FICHAS_WEB_URL) return { stop: () => {} };
  const front = join(root, "frontend");
  // O next dev reescreve este arquivo versionado; devolvemos o conteúdo ao sair.
  const nextEnv = join(front, "next-env.d.ts");
  const original = readFileSync(nextEnv);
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
  try { await waitFor(`${webBase}/login`, 45000); } catch (error) { stop(); throw error; }
  return { stop };
}

/** Login do produto: formulário, e-mail no Mailpit, link do Auth e callback do Next. */
async function login(account) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  context.setDefaultTimeout(8000);
  // O Storage não roda no banco local desta frente: só o envio do retrato é simulado.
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
  for (let attempt = 0; attempt < 40 && !message; attempt += 1) {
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
  // O endereço do Next de teste não está na lista de retorno do Auth local; o código é levado a ele.
  await page.goto(`${webBase}/auth/callback?code=${code}`);
  await page.waitForURL(`${webBase}/app`);
  return page;
}

async function openSheets(page, campaignId) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: "Templates sem sistema fixo" }).click();
  await page.getByRole("button", { name: "Fichas e modelos" }).click();
  await page.locator(".sheet-template-card").first().waitFor();
}

const picker = (page, label) => page.locator(`.sheet-template-card label:has-text("${label}") select`).first();
const preview = (page) => page.locator("aside.sheet-preview-card");
const input = (page, label) => preview(page).locator("label.sheet-preview-input", { hasText: label }).locator("input, select, textarea");
const feedback = (page) => preview(page).locator(".sheet-feedback").last();
const save = (page) => page.getByRole("button", { name: "Salvar ficha" }).click();
const sheetName = (page) => page.getByLabel("Nome do personagem");

async function openSheet(page, campaignId, sheetId) {
  await openSheets(page, campaignId);
  await picker(page, "Ficha existente").selectOption(sheetId);
  await sheetName(page).waitFor();
}

async function retype(locator, text) {
  await locator.click();
  await locator.press("Control+a");
  await locator.press("Backspace");
  await locator.pressSequentially(text, { delay: 20 });
}

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(apiServer.base);
  const api = apiClient(apiServer.base);
  browser = await chromium.launch();
  const accounts = await world.createAccounts(["dono", "mestre", "jogador", "convidado"]);
  const { dono, mestre, jogador, convidado } = accounts;
  const campaign = await world.createCampaign("tela", "dono", { mestre: "master", jogador: "player", convidado: "guest" });
  const template = await createTemplate(world, campaign.id, { name: "fica-tela" });
  await createTemplate(world, campaign.id, { name: "fica-rascunho", status: "needs_review" });
  const rows = (path) => world.must(dono.token, path);
  const reread = async (id) => (await rows(`character_sheets?id=eq.${id}&select=*`))[0];
  const seed = (owner, name, values = {}) => createSheet(world, campaign.id, template.id, { role: "dono", owner, name, values: { forca: 3, ...values } });
  const withPortrait = async (owner, name, values) => {
    const sheet = await seed(owner, name, values);
    const [updated] = await world.must(dono.token, `character_sheets?id=eq.${sheet.id}`, { method: "PATCH", body: { portrait_path: portraitPath(campaign.id, accounts[owner].id) } });
    return updated;
  };

  // Criar campanha pela tela (pré-requisito dos itens desta frente) ------------
  const { novo } = await world.createAccounts(["novo"]);
  await check("uma conta nova cria a campanha pela tela e ela fica no banco", async () => {
    const page = await login(novo);
    const name = `fica-pela-tela-${world.stamp}`;
    await page.getByLabel("Nome da campanha").fill(name);
    await page.getByRole("button", { name: "Criar campanha" }).click();
    // Registra o que foi criado antes de qualquer asserção, para a limpeza alcançar a linha.
    await page.waitForURL(/\/app\/campaign\/|\/app$/);
    await page.locator(".hub-error").or(page.getByRole("button", { name: "Fichas e modelos" })).or(page.locator("nav button").first()).first().waitFor();
    const stored = await world.must("service", `campaigns?name=eq.${name}&select=id,owner_id`);
    world.campaigns.push(...stored.map((row) => row.id));
    assert.deepEqual(stored.map((row) => row.owner_id), [novo.id]);
    await page.waitForURL(`${webBase}/app/campaign/${stored[0].id}`);
    await page.context().close();
  });

  const master = await login(mestre);
  const player = await login(jogador);
  const owner = await login(dono);

  // FIC-01 e FIC-02 -----------------------------------------------------------
  await check("FIC-01/02 o mestre cria campos de cinco tipos, salva, recarrega e o banco confere", async () => {
    const page = master;
    await openSheets(page, campaign.id);
    const cards = page.locator("fieldset.sheet-field-card");
    const name = "fica-editor";
    const wanted = [
      { id: "apelido", label: "Apelido de guerra", kind: "text", required: true },
      { id: "idade", label: "Idade aparente", kind: "number", required: false },
      { id: "oficio", label: "Ofício", kind: "select", required: true, options: ["Guarda noturno", "Médico legista"] },
      { id: "desperto", label: "Desperto", kind: "checkbox", required: false },
      { id: "posses", label: "Posses", kind: "collection", required: false },
    ];
    await page.getByLabel("Nome do template").fill(name);
    for (const field of wanted) {
      await page.getByRole("button", { name: "Adicionar campo" }).click();
      const card = cards.last();
      // Digitação tecla por tecla: o foco precisa continuar no ID.
      await retype(card.getByLabel("ID do campo"), field.id);
      assert.equal(await card.getByLabel("ID do campo").inputValue(), field.id, "o ID digitado não ficou no campo");
      await card.getByLabel("Rótulo").fill(field.label);
      await card.locator("select").first().selectOption(field.kind);
      await card.getByLabel("Obrigatório").setChecked(field.required);
      if (field.options) {
        const options = card.getByLabel("Opções, uma por linha");
        await options.fill("");
        await options.pressSequentially(field.options.join("\n"), { delay: 10 });
        assert.equal(await options.inputValue(), field.options.join("\n"), "Enter e espaços sumiram das opções");
      }
    }
    await page.getByRole("button", { name: "Salvar modelo na campanha" }).click();
    await page.getByText("Modelo salvo na campanha.").waitFor();
    const [stored] = await rows(`system_templates?campaign_id=eq.${campaign.id}&name=eq.${name}&select=*`);
    const pick = (field) => ({ id: field.id, label: field.label, kind: field.kind, required: field.required, ...(field.kind === "select" ? { options: field.options } : {}) });
    assert.deepEqual(stored.schema.fields.filter((field) => wanted.some((item) => item.id === field.id)).map(pick), wanted);
    assert.equal(stored.status, "approved");

    await page.reload({ waitUntil: "networkidle" });
    await openSheets(page, campaign.id);
    await picker(page, "Modelo").selectOption(stored.id);
    const total = await cards.count();
    assert.equal(total, stored.schema.fields.length);
    for (const [index, field] of wanted.entries()) {
      const card = cards.nth(total - wanted.length + index);
      assert.equal(await card.getByLabel("ID do campo").inputValue(), field.id);
      assert.equal(await card.getByLabel("Rótulo").inputValue(), field.label);
      assert.equal(await card.locator("select").first().inputValue(), field.kind);
      assert.equal(await card.getByLabel("Obrigatório").isChecked(), field.required);
      if (field.options) assert.equal(await card.getByLabel("Opções, uma por linha").inputValue(), field.options.join("\n"));
    }
    if (shots) await page.screenshot({ path: join(shots, "fic01-editor.png"), fullPage: true });
  });

  // FIC-10 --------------------------------------------------------------------
  let createdId;
  await check("FIC-10 o jogador cria pela interface e a ficha fica no banco", async () => {
    const page = player;
    await openSheets(page, campaign.id);
    // FIC-09: a seleção oferece os aprovados e esconde o pendente.
    const offered = await picker(page, "Modelo").locator("option").allTextContents();
    assert.ok(offered.some((item) => item.startsWith("fica-tela ")));
    assert.ok(!offered.some((item) => item.startsWith("fica-rascunho")), `modelo pendente na lista: ${offered}`);
    await picker(page, "Modelo").selectOption(template.id);
    await sheetName(page).fill("Lia Prado");
    await page.locator('input[type="file"]').setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } }) });
    await page.getByRole("button", { name: "Confirmar enquadramento" }).click();
    await page.getByText("Foto enviada.").waitFor();
    await input(page, "Força").fill("4");
    await input(page, "Cor").selectOption("verde");
    const items = input(page, "Itens");
    await items.pressSequentially("corda de rapel\nfaca", { delay: 10 });
    assert.equal(await items.inputValue(), "corda de rapel\nfaca", "Enter e espaços sumiram da coleção");
    await save(page);
    await page.getByText("Ficha salva e selecionada").waitFor();
    const [stored] = await rows(`character_sheets?campaign_id=eq.${campaign.id}&name=eq.Lia%20Prado&select=*`);
    createdId = stored.id;
    assert.equal(stored.owner_id, jogador.id);
    assert.equal(stored.template_id, template.id);
    assert.deepEqual([stored.values.forca, stored.values.cor, stored.values.itens], [4, "verde", ["corda de rapel", "faca"]]);
  });
  await check("FIC-10 sessão nova lê, atualiza e relê; valor inválido preserva a versão", async () => {
    assert.ok(createdId, "a ficha do caso anterior não foi criada");
    await player.context().close();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const page = await login(jogador);
    await openSheet(page, campaign.id, createdId);
    assert.equal(await input(page, "Força").inputValue(), "4");
    assert.equal(await input(page, "Itens").inputValue(), "corda de rapel\nfaca");
    await input(page, "Força").fill("6");
    await save(page);
    await page.getByText("Ficha salva e selecionada").waitFor();
    const saved = await reread(createdId);
    assert.equal(saved.values.forca, 6);
    await input(page, "Força").fill("99");
    await save(page);
    await page.waitForFunction(() => !/Ficha salva/.test(document.querySelector("aside.sheet-preview-card")?.textContent ?? "") && /forca|Força|limite|máximo/i.test([...document.querySelectorAll("aside.sheet-preview-card .sheet-feedback")].at(-1)?.textContent ?? ""));
    assert.deepEqual(await reread(createdId), saved);
    await openSheet(page, campaign.id, createdId);
    assert.equal(await input(page, "Força").inputValue(), "6");
    await page.context().close();
  });

  await new Promise((resolve) => setTimeout(resolve, 1100));
  const playerPage = await login(jogador);

  // FIC-05 --------------------------------------------------------------------
  const computed = await withPortrait("jogador", "fica-derivado");
  await check("FIC-05 o derivado muda sem recarregar, com uma consulta por rajada de teclas", async () => {
    const page = playerPage;
    await openSheet(page, campaign.id, computed.id);
    const derived = preview(page).locator(".sheet-computed", { hasText: "Dobro" }).locator("strong");
    await page.waitForFunction(() => [...document.querySelectorAll(".sheet-computed")].some((node) => node.textContent?.includes("Dobro") && node.querySelector("strong")?.textContent === "6"));
    await page.evaluate(() => { window.semRecarga = true; });
    const calls = [];
    page.on("response", (response) => { if (response.url().endsWith("/api/v1/sheets/calculate") && response.request().method() === "POST") calls.push(response); });
    const field = input(page, "Força");
    await field.press("Control+a");
    await field.pressSequentially("10", { delay: 120 });
    await page.waitForTimeout(1500);
    assert.equal(calls.length, 1, `consultas: ${calls.length}`);
    const answer = await calls[0].json();
    assert.equal(answer.values.dobro, 20);
    assert.equal(await derived.textContent(), String(answer.values.dobro));
    assert.equal(await page.evaluate(() => window.semRecarga), true);
  });

  // FIC-07 --------------------------------------------------------------------
  await check("FIC-07 o jogador rola a própria ficha e vê dados, modificador e total", async () => {
    const page = playerPage;
    await openSheet(page, campaign.id, computed.id);
    await page.getByRole("button", { name: "Validar e rolar dados" }).click();
    const attack = preview(page).locator(".sheet-computed", { hasText: "Ataque" });
    await attack.getByText("registrado na crônica").waitFor();
    const [, die, total] = (await attack.locator("strong").textContent()).match(/^(\d+) \+ 2 = (\d+)$/);
    assert.equal(Number(total), Number(die) + 2);
    assert.equal((await world.must("service", `chronicle_activity?sheet_id=eq.${computed.id}&select=id`)).length, 1);
    if (shots) await page.screenshot({ path: join(shots, "fic07-rolagem.png"), fullPage: true });
  });
  const guest = await login(convidado);
  await check("FIC-07/12 o editor do convidado não lista a ficha do jogador para gravar", async () => {
    await openSheets(guest, campaign.id);
    const listed = await picker(guest, "Ficha existente").locator("option").allTextContents();
    assert.deepEqual(listed, ["Nova ficha"]);
  });

  // FIC-12: quem joga abre a ficha de outro jogador só para leitura.
  const colleague = await withPortrait("convidado", "fica-colega");
  const npc = await withPortrait("mestre", "fica-npc");
  const mate = await withPortrait("jogador", "fica-mesa");
  for (const [who, account] of [["jogador", jogador], ["convidado", convidado]]) {
    await check(`FIC-12 o ${who} lê a ficha de outro jogador, sem controles de escrita`, async () => {
      const page = await login(account);
      await openSheets(page, campaign.id);
      const table = page.getByRole("article", { name: "Fichas da mesa" });
      const select = table.locator("select");
      await select.waitFor();
      const listed = await select.locator("option").allTextContents();
      const other = who === "jogador" ? colleague : mate;
      assert.ok(listed.includes(other.name), listed.join(","));
      assert.ok(!listed.includes(npc.name), "ficha do mestre na lista");
      await select.selectOption(other.id);
      await table.getByRole("heading", { name: other.name }).waitFor();
      await table.getByText("Força", { exact: true }).waitFor();
      assert.equal(await table.locator("input, textarea, button").count(), 0);
      assert.ok(!(await picker(page, "Ficha existente").locator("option").allTextContents()).includes(other.name));
      if (shots) await page.screenshot({ path: join(shots, `fic12-leitura-${who}.png`), fullPage: true });
      await page.context().close();
    });
  }

  // FIC-13 --------------------------------------------------------------------
  const disputed = await withPortrait("jogador", "fica-disputa");
  await check("FIC-13 a segunda sessão recebe conflito e a primeira gravação fica", async () => {
    await openSheet(master, campaign.id, disputed.id);
    await openSheet(owner, campaign.id, disputed.id);
    await input(master, "Força").fill("4");
    await input(owner, "Força").fill("5");
    await save(master);
    await master.getByText("Ficha salva e selecionada").waitFor();
    await save(owner);
    await owner.getByText("A ficha mudou em outra sessão").waitFor();
    const stored = await reread(disputed.id);
    assert.deepEqual([stored.version, stored.values.forca], [disputed.version + 1, 4]);
    if (shots) await owner.screenshot({ path: join(shots, "fic13-conflito.png"), fullPage: true });
  });
  await check("FIC-13 cliques simultâneos produzem um vencedor", async () => {
    await openSheet(master, campaign.id, disputed.id);
    await openSheet(owner, campaign.id, disputed.id);
    const before = await reread(disputed.id);
    await input(master, "Força").fill("7");
    await input(owner, "Força").fill("8");
    await Promise.all([save(master), save(owner)]);
    const outcome = async (page) => {
      const text = page.getByText(/Ficha salva e selecionada|A ficha mudou em outra sessão/);
      await text.first().waitFor();
      return (await text.first().textContent()).startsWith("Ficha salva");
    };
    const won = await Promise.all([outcome(master), outcome(owner)]);
    assert.equal(won.filter(Boolean).length, 1, `vencedores: ${won}`);
    const stored = await reread(disputed.id);
    assert.deepEqual([stored.version, stored.values.forca], [before.version + 1, won[0] ? 7 : 8]);
  });

  // FIC-11 --------------------------------------------------------------------
  const doomed = await withPortrait("jogador", "fica-descarte");
  await check("FIC-11 o jogador não tem exclusão; o mestre exclui pelo editor", async () => {
    await openSheet(playerPage, campaign.id, doomed.id);
    assert.equal(await playerPage.getByRole("button", { name: "Excluir ficha" }).count(), 0);
    await openSheet(master, campaign.id, doomed.id);
    await master.getByRole("button", { name: "Excluir ficha" }).click();
    await master.getByRole("button", { name: "Confirmar exclusão" }).click();
    await master.getByText("Ficha fica-descarte excluída.").waitFor();
    assert.equal(await reread(doomed.id), undefined);
  });
  const dropped = await withPortrait("jogador", "fica-do-dono");
  await check("FIC-11 o dono exclui pelo editor", async () => {
    await openSheet(owner, campaign.id, dropped.id);
    await owner.getByRole("button", { name: "Excluir ficha" }).click();
    await owner.getByRole("button", { name: "Confirmar exclusão" }).click();
    await owner.getByText("Ficha fica-do-dono excluída.").waitFor();
    assert.equal(await reread(dropped.id), undefined);
  });
  const stale = await withPortrait("jogador", "fica-atrasada");
  await check("FIC-11 o dono com versão desatualizada não exclui", async () => {
    await openSheet(owner, campaign.id, stale.id);
    await world.must(jogador.token, `character_sheets?id=eq.${stale.id}`, { method: "PATCH", body: { values: { nome: stale.name, forca: 1 } } });
    await owner.getByRole("button", { name: "Excluir ficha" }).click();
    await owner.getByRole("button", { name: "Confirmar exclusão" }).click();
    await owner.getByText("A ficha mudou em outra sessão").waitFor();
    assert.ok(await reread(stale.id));
  });

  // FIC-18 --------------------------------------------------------------------
  const long = await withPortrait("jogador", "fica-linha");
  let version = long.version;
  while (version < 56) {
    await world.must(jogador.token, `character_sheets?id=eq.${long.id}`, { method: "PATCH", body: { values: { nome: long.name, forca: (version + 1) % 11 } } });
    version += 1;
  }
  await check("FIC-18 o jogador compara e restaura uma versão pela interface", async () => {
    const page = playerPage;
    await openSheet(page, campaign.id, long.id);
    await page.getByRole("button", { name: "Ver histórico" }).click();
    const list = page.locator("ol.sheet-version-list li");
    await list.first().waitFor();
    assert.equal(await list.count(), 50);
    await list.getByRole("button", { name: /^v20 · / }).click();
    const row = page.locator("table tbody tr", { hasText: "Força" });
    assert.deepEqual(await row.locator("td").allTextContents(), ["Força", String(56 % 11), String(20 % 11)]);
    await page.getByRole("button", { name: "Restaurar a v20" }).click();
    await page.getByText("Versão 20 restaurada como versão 57.").waitFor();
    const stored = await reread(long.id);
    assert.deepEqual([stored.version, stored.values.forca], [57, 20 % 11]);
    assert.equal(await input(page, "Força").inputValue(), String(20 % 11));
    const kept = await rows(`character_sheet_versions?sheet_id=eq.${long.id}&select=version&order=version.desc`);
    assert.deepEqual([kept.length, kept[0].version, kept[1].version], [50, 57, 56]);
    if (shots) await page.screenshot({ path: join(shots, "fic18-historico.png"), fullPage: true });
  });
  await check("FIC-18 o convidado consulta o histórico da própria ficha e não restaura", async () => {
    const own = await withPortrait("convidado", "fica-visita");
    await world.must(dono.token, `character_sheets?id=eq.${own.id}`, { method: "PATCH", body: { values: { nome: own.name, forca: 9 } } });
    await openSheet(guest, campaign.id, own.id);
    await guest.getByRole("button", { name: "Ver histórico" }).click();
    await guest.getByRole("button", { name: /^v1 · / }).click();
    await guest.getByText("Seu papel permite apenas consultar o histórico.").waitFor();
    assert.equal(await guest.getByRole("button", { name: /^Restaurar a v/ }).count(), 0);
    assert.equal(await guest.getByRole("button", { name: "Salvar ficha" }).isDisabled(), true);
  });
  // O Um Anel: armadura e elmo ficam equipados juntos ---------------------------
  await check("O Um Anel v3 equipa o elmo sem tirar a armadura e equipa o escudo", async () => {
    const { template: schema } = SYSTEM_STARTERS.find((item) => item.id === "one-ring");
    const [model] = await world.must(dono.token, "system_templates", {
      method: "POST",
      body: { campaign_id: campaign.id, owner_id: dono.id, name: schema.name, version: schema.version, status: "approved", schema, approved_at: new Date().toISOString() },
    });
    const values = evaluateOneRing({ ...ringInput(), anel_elmo: true, anel_escudo: "buckler" }).values;
    const hero = await world.must(jogador.token, "rpc/create_one_ring_sheet", {
      method: "POST", body: { p_campaign_id: campaign.id, p_template_id: model.id, p_name: "fica-anel", p_values: values },
    });
    const items = () => rows(`character_inventory?sheet_id=eq.${hero.id}&select=name,category,equipped&order=sort_order`);
    const initial = await items();
    const armours = initial.filter((item) => item.category === "armor").map((item) => item.name);
    const shield = initial.find((item) => item.category === "equipment").name;
    assert.equal(armours.length, 2, JSON.stringify(initial));
    const page = playerPage;
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    await page.locator("nav button", { hasText: "Inventário" }).click();
    await page.locator("#session-character").selectOption(hero.id);
    for (const name of [armours[1], shield]) {
      const card = page.locator("article.inventory-item").filter({ has: page.getByRole("heading", { name }) }).first();
      await card.getByRole("button", { name: "Desequipar" }).click();
      await card.getByRole("button", { name: "Equipar", exact: true }).click();
      await card.getByRole("button", { name: "Desequipar" }).waitFor();
    }
    assert.deepEqual((await items()).filter((item) => !item.equipped), []);
  });

  // A API responde com a mesma ficha que a tela mostrou.
  if (!process.env.FICHAS_ONLY) assert.equal((await api(jogador.token, `/api/v1/sheets/${long.id}`)).body.version, 57);

  // FIC-19 --------------------------------------------------------------------
  await check("FIC-15 o assistente web barra a etapa da história sem Convicção", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    context.setDefaultTimeout(8000);
    const page = await context.newPage();
    await page.goto(`${webBase}/dev/sheet-wizard?somente=conviccao`, { waitUntil: "networkidle" });
    const wizard = page.locator("section[aria-labelledby=sheet-wizard-title]");
    const heading = () => wizard.locator('[aria-current="step"] small').innerText();
    const next = () => wizard.getByRole("button", { name: "Continuar" }).click();
    const warning = wizard.getByText("Convicções: preencha ao menos 1.");
    const fillRequired = async () => {
      for (const select of await wizard.locator("article select").all()) if (!(await select.inputValue())) await select.selectOption({ index: 1 });
      for (const box of await wizard.locator("article input[type=text][required], article textarea[required]").all()) if (!(await box.inputValue())) await box.fill("x");
    };
    for (let count = 0; (await heading()) !== "História" && count < 12; count += 1) {
      const title = await heading();
      await fillRequired();
      assert.equal(await warning.count(), 0, `aviso na etapa ${title}`);
      await next();
      assert.equal(await warning.count(), 0, `aviso ao sair da etapa ${title}`);
      assert.notEqual(await heading(), title, `parado em ${title}: ${await wizard.locator("article").innerText()}`);
    }
    assert.equal(await heading(), "História");
    await next();
    await warning.waitFor();
    assert.equal(await heading(), "História");
    await wizard.getByRole("textbox", { name: "Convicção 1", exact: true }).fill("Nunca mentir");
    await wizard.getByRole("textbox", { name: "Pedra de Toque 1", exact: true }).fill("Irmã");
    await next();
    assert.notEqual(await heading(), "História");
    assert.equal(await warning.count(), 0);
    if (shots) await page.screenshot({ path: join(shots, "fic15-conviccao.png"), fullPage: true });
    await context.close();
  });

  await check("FIC-19 o assistente cria uma ficha Shadowlords e grava `sistema` sem digitação", async () => {
    const { SYSTEM_STARTERS } = await import("../shared/rules/system-starters.ts");
    const starter = SYSTEM_STARTERS.find((item) => item.id === "shadowlords");
    const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: {
      campaign_id: campaign.id, owner_id: dono.id, name: starter.template.name, version: starter.template.version,
      status: "approved", approved_at: new Date().toISOString(), schema: starter.template,
    } });
    const page = playerPage;
    await openSheets(page, campaign.id);
    await page.getByRole("button", { name: "Criar personagem", exact: true }).click();
    const wizard = page.locator("section[aria-labelledby=sheet-wizard-title]");
    const next = () => wizard.getByRole("button", { name: "Continuar" }).click();
    await wizard.getByRole("button", { name: new RegExp(starter.template.name.slice(0, 11)) }).click();
    await next();
    // Os bônus condicionais abrem um diálogo: escolhe o primeiro de cada grupo.
    const settle = async () => {
      await page.waitForTimeout(600);
      const dialog = page.locator("dialog[open]");
      if (!(await dialog.count())) return;
      for (const group of await dialog.locator("fieldset").all()) await group.locator("input[type=radio]").first().check();
      await dialog.getByRole("button", { name: /Confirmar|Escolher depois/ }).click();
    };
    const heading = () => wizard.locator("h3").first().textContent();
    for (let guard = 0; guard < 14; guard += 1) {
      const title = await heading();
      if (/Revis/.test(title)) break;
      if (/Retrato/.test(title)) {
        await wizard.locator('input[type="file"]').setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 64 } }) });
        await page.getByRole("button", { name: "Confirmar enquadramento" }).click();
        await page.getByText("Foto enviada.").waitFor();
      } else {
        // Atributos 10: modificador de Sabedoria zero, para as escolhas de origem serem previsíveis.
        if (/Atributos/.test(title)) for (const number of await wizard.locator("article input[type=number]").all()) await number.fill("10");
        else for (const roll of await wizard.getByRole("button", { name: /^Rolar/ }).all()) { await roll.click(); await settle(); }
        const name = wizard.locator("#sheet-character-name");
        if (await name.count()) await name.fill("ficb-Assistente");
        for (const select of await wizard.locator("article select").all()) {
          if (!(await select.inputValue())) await select.selectOption({ index: 1 });
          await settle();
        }
        for (const box of await wizard.locator("article input[type=text][required], article textarea[required]").all()) if (!(await box.inputValue())) await box.fill("x");
      }
      await next();
      await settle();
      if ((await heading()) === title) throw new Error(`parado em ${title}: ${(await wizard.locator("article").innerText()).replace(/\n+/g, " / ").slice(0, 2500)}`);
    }
    await wizard.getByRole("button", { name: "Concluir e importar para a mesa" }).click();
    await page.getByText(/Ficha salva e selecionada/).first().waitFor().catch(async (error) => {
      await page.screenshot({ path: join(shots, "fic19-travou.png"), fullPage: true });
      console.log("TRAVOU", (await page.locator(".sheet-feedback, [role=status], [role=alert], p[aria-live]").allInnerTexts()).join(" || ").slice(0, 2000));
      throw error;
    });
    // Releitura por outra requisição, com a sessão do próprio jogador.
    const [stored] = await rows(`character_sheets?campaign_id=eq.${campaign.id}&name=eq.ficb-Assistente&select=*`);
    assert.equal(stored.template_id, model.id);
    assert.equal(stored.values.sistema, "Shadowlords");
    console.log("GRAVADO", JSON.stringify({ sistema: stored.values.sistema, pv_dado: stored.values.pv_dado, ocupacao: stored.values.ocupacao, versao: stored.version }));
    if (shots) await page.screenshot({ path: join(shots, "fic19-assistente.png"), fullPage: true });
  });
}

let crashed = null;
try { await main(); }
catch (error) { crashed = error; }
finally {
  await browser?.close();
  const leftovers = await world.cleanup();
  webServer?.stop();
  apiServer?.stop();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FALHA"} ${label}${ok ? ` (${detail})` : `\n      ${detail}`}`);
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`\n${results.length - failed} passaram, ${failed} falharam.`);
  if (leftovers.length) console.error(`Limpeza incompleta:\n${leftovers.join("\n")}`);
  if (crashed) console.error(crashed);
  process.exitCode = crashed || failed || leftovers.length ? 1 : 0;
}
