// COF-08 pela tela: o dono cria o link (com QR), um visitante sem conta lê a ficha
// sem nada privado, baixa o backup e o dono revoga. Variáveis de test:fichas:ui.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createWorld, environment, startApi, templateSchema } from "./lib/fichas-local.mjs";
import { login, startWeb, webBaseFor } from "./lib/web-local.mjs";
import { readBackupFile } from "../frontend/lib/gzip.ts";
import { parseBackupText } from "../frontend/lib/sheet-backup.ts";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const jsQR = createRequire(new URL("../frontend/package.json", import.meta.url))("jsqr");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "fico");
// Observações de item: ficam no banco e nunca chegam ao visitante.
const ITEM_NOTES = ["com cabo gasto", "bico lascado"];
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

/** Chamada como o visitante: só a chave pública, sem sessão. */
async function anonRead(token) {
  const response = await fetch(`${config.url}/rest/v1/rpc/get_shared_sheet`, {
    method: "POST", headers: { apikey: config.publishable, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: token }),
  });
  return { status: response.status, body: await response.text() };
}

const SECRET = "SEGREDO-DO-JOGADOR";

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, apiServer.base);
  browser = await chromium.launch();
  const { dono, jogador, outro } = await world.createAccounts(["dono", "jogador", "outro"]);
  const campaign = await world.createCampaign("link", "dono", { jogador: "player", outro: "player" });
  // Modelo próprio com os dois campos private dos modelos iniciais de V5.
  const template = templateSchema("Noturno", 1);
  const text = (id, label, extra = {}) => ({ id, label, kind: "text", required: false, options: [], expression: null, ...extra });
  template.fields.push(text("ambicao", "Ambição"), text("compulsao_atual", "Compulsão atual", { private: true }), text("segredos", "Segredos", { private: true }));
  // Modelo vindo do marketplace grava as chaves opcionais com null.
  template.fields = template.fields.map((field) => ({ depends_on: null, ...field }));
  const formula = (id, label, expression) => ({ id, label, kind: "formula", required: false, options: [], expression });
  template.fields.push({ id: "reserva", label: "Reserva", kind: "number", required: false, options: [], expression: null, private: true },
    formula("soma_oculta", "Soma oculta", "forca + reserva"), formula("sem_dado", "Sem dado", "bonus + 1"),
    { id: "bonus", label: "Bônus", kind: "number", required: false, options: [], expression: null });
  const [stored] = await world.must(dono.token, "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: template.name, version: template.version, status: "approved", schema: template, approved_at: new Date().toISOString() } });
  const [sheet] = await world.must(jogador.token, "character_sheets", {
    method: "POST",
    body: {
      campaign_id: campaign.id, template_id: stored.id, owner_id: jogador.id, name: "Noturna <b>Teste</b>",
      values: { forca: 3, reserva: 7, nome: "Noturna <b>Teste</b>", segredos: SECRET, compulsao_atual: "Paranoia", ambicao: "nota pública" },
      effects: [{ id: "e1", label: "Ferida", delta: -1, enabled: true, applies_to_tags: [], exempt_tags: [], remaining_scenes: null, source_note: "ORIGEM-INTERNA" }],
    },
  });
  await world.must(jogador.token, "character_inventory", { method: "POST", body: { sheet_id: sheet.id, campaign_id: campaign.id, name: "Faca", category: "weapon", quantity: 1, damage_bonus: 2, notes: ITEM_NOTES[0], acquired: true } });
  await world.must(jogador.token, "character_inventory", { method: "POST", body: { sheet_id: sheet.id, campaign_id: campaign.id, name: "Corvo", category: "animal", quantity: 1, notes: ITEM_NOTES[1], acquired: true, sort_order: 1, companion: { species: "Ave <i>rara</i>", health: 3, damage_taken: 1 } } });
  await world.must(dono.token, "character_sheet_secrets", { method: "POST", body: { sheet_id: sheet.id, campaign_id: campaign.id, notes: "SEGREDO-DO-NARRADOR" } });

  const page = await login(browser, config, jogador);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: webBase });
  const openVault = async () => {
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    await page.locator("nav button", { hasText: "Cofre local" }).click();
    await page.getByRole("heading", { name: "Cofre local de fichas" }).waitFor();
  };
  const remote = () => page.getByRole("region", { name: "Fichas visíveis nesta campanha" });
  const panel = () => page.getByRole("region", { name: /^Link de leitura de/ });
  let link = "";

  await check("o dono cria o link de 1 dia, copia e o QR lido devolve o mesmo endereço", async () => {
    await openVault();
    await remote().getByRole("button", { name: "Link de leitura" }).click();
    await panel().getByLabel("Validade").selectOption("24");
    await panel().getByRole("button", { name: "Criar link" }).click();
    link = await panel().getByLabel("Endereço do link").inputValue();
    assert.match(link, new RegExp(`^${webBase}/compartilhar#[A-Za-z0-9_-]{43}$`));
    await panel().getByRole("button", { name: "Copiar link" }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link);
    const png = (await panel().getByRole("img", { name: "QR code do link de leitura" }).screenshot()).toString("base64");
    const pixels = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return { data: Array.from(context.getImageData(0, 0, image.width, image.height).data), width: image.width, height: image.height };
    }, png);
    assert.equal(jsQR(Uint8ClampedArray.from(pixels.data), pixels.width, pixels.height)?.data, link);
    if (shots) {
      await panel().screenshot({ path: join(shots, "link-1440.png") });
      await page.setViewportSize({ width: 390, height: 844 });
      await panel().screenshot({ path: join(shots, "link-390.png") });
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
  });

  const token = () => link.split("#")[1];
  const visitor = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  visitor.setDefaultTimeout(30000);
  const guest = await visitor.newPage();
  const requests = [];
  guest.on("request", (request) => requests.push({ url: request.url(), method: request.method(), referer: request.headers().referer ?? "" }));
  const downloads = {};
  const answersSeen = [];
  guest.on("response", (response) => {
    if (response.url().endsWith("/rpc/get_shared_sheet") && response.request().method() === "POST") answersSeen.push(response.text());
  });

  await check("visitante sem conta lê a ficha sem campos privados, retrato ou dados da campanha", async () => {
    const opened = await guest.goto(link, { waitUntil: "networkidle" });
    assert.equal(opened.status(), 200);
    await guest.getByRole("heading", { level: 1, name: "Noturna <b>Teste</b>" }).waitFor();
    const text = await guest.locator("main").innerText();
    for (const expected of ["nota pública", "Ferida (-1)", "Faca", "Ave <i>rara</i> · Vitalidade 2/3"]) assert.ok(text.includes(expected), expected);
    // templateSchema já traz a fórmula "dobro" = forca * 2.
    const shown = (label) => guest.locator("dl div", { has: guest.locator("dt", { hasText: new RegExp(`^${label}$`) }) }).locator("dd").innerText();
    assert.equal(await shown("Dobro"), "6");
    assert.equal(await shown("Sem dado"), "pendente");
    const html = await guest.content();
    for (const hidden of [SECRET, "SEGREDO-DO-NARRADOR", "ORIGEM-INTERNA", "Paranoia", "Segredos", "Compulsão atual", "Reserva", "soma_oculta", "Soma oculta", ...ITEM_NOTES, jogador.email, jogador.id, campaign.id, sheet.id, campaign.name]) {
      assert.ok(!html.includes(hidden), `vazou: ${hidden}`);
    }
    const received = await Promise.all(answersSeen);
    assert.ok(received.length && received.every((body) => body.includes("Faca")), "a resposta da RPC não foi capturada");
    for (const note of ITEM_NOTES) assert.ok(received.every((body) => !body.includes(note)), `a resposta da RPC trouxe: ${note}`);
    assert.equal(await guest.locator("main img").count(), 0);
    assert.equal(await guest.locator('meta[name="referrer"]').getAttribute("content"), "no-referrer");
    assert.match(await guest.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    assert.equal((await visitor.cookies()).length, 0, "o visitante não tem sessão");
    assert.ok(requests.every((item) => !item.url.includes(token()) && !item.referer.includes(token())), "o token saiu em URL ou referrer");
    assert.equal(requests.find((item) => item.url.endsWith("/rpc/get_shared_sheet") && item.method !== "OPTIONS")?.method, "POST");
    assert.ok(requests.every((item) => [webBase, config.url].some((base) => item.url.startsWith(base)) || item.url.startsWith("data:")), "pedido a terceiro");
    for (const [name, button] of [["json", "Baixar JSON"], ["gz", "Baixar .json.gz"]]) {
      const [download] = await Promise.all([guest.waitForEvent("download"), guest.getByRole("button", { name: button }).click()]);
      downloads[name] = { filename: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
    }
    assert.ok(downloads.gz.filename.endsWith(".json.gz"));
    for (const { bytes } of Object.values(downloads)) {
      const [backup] = parseBackupText(await readBackupFile(new Blob([bytes])));
      assert.equal(backup.values.ambicao, "nota pública");
      assert.equal(backup.inventory[0].name, "Faca");
      assert.equal(backup.inventory[0].companion, undefined);
      assert.deepEqual(backup.inventory[1].companion, { species: "Ave <i>rara</i>", health: 3, damage_taken: 1 });
      assert.ok(!backup.template.fields.some((field) => field.private || ["segredos", "compulsao_atual"].includes(field.id)));
      assert.ok(!JSON.stringify(backup).includes(SECRET));
      assert.deepEqual(backup.inventory.map((item) => item.notes), ["", ""]);
      for (const note of ITEM_NOTES) assert.ok(!JSON.stringify(backup).includes(note), `o arquivo trouxe: ${note}`);
    }
    if (shots) {
      await guest.screenshot({ path: join(shots, "publica-1440.png"), fullPage: true });
      await guest.setViewportSize({ width: 390, height: 844 });
      const [switcher, eyebrow] = await Promise.all([guest.locator(".theme-switcher").boundingBox(), guest.locator("main header p").first().boundingBox()]);
      assert.ok(switcher.y + switcher.height <= eyebrow.y, "o seletor de tema cobre o cabeçalho");
      await guest.screenshot({ path: join(shots, "publica-390.png"), fullPage: true });
      assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "rolagem lateral em 390 px");
    }
  });

  await check("a ficha do link mostra o estado atual", async () => {
    await world.must(jogador.token, `character_sheets?id=eq.${sheet.id}`, { method: "PATCH", body: { values: { forca: 3, reserva: 7, nome: "Noturna", segredos: SECRET, ambicao: "nota nova" } } });
    await guest.reload({ waitUntil: "networkidle" });
    await guest.getByText("nota nova").waitFor();
  });

  await check("o .json.gz baixado entra no cofre, e o cofre exporta e reimporta compactado", async () => {
    const vaultRows = () => page.evaluate((id) => JSON.parse(localStorage.getItem(`rpg-nexus:vault:v1:${id}`) ?? "[]"), jogador.id);
    const input = page.locator("label", { hasText: "Selecionar arquivo JSON" }).locator("input");
    const importFile = async (name, buffer, count) => {
      await input.setInputFiles({ name, mimeType: "application/gzip", buffer });
      await page.getByRole("status").filter({ hasText: "Arquivo carregado" }).waitFor();
      await page.getByRole("button", { name: "Validar e importar para cofre local" }).click();
      await page.getByRole("status").filter({ hasText: `${count} ficha(s) importada(s)` }).waitFor();
    };
    await importFile(downloads.gz.filename, downloads.gz.bytes, 1);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar cofre completo (.json.gz)" }).click()]);
    const exported = readFileSync(await download.path());
    assert.deepEqual([...exported.subarray(0, 2)], [0x1f, 0x8b]);
    await importFile(download.suggestedFilename(), exported, 1);
    const rows = await vaultRows();
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[1].backup, rows[0].backup);
    const bomb = await import("node:zlib").then(({ gzipSync }) => gzipSync(Buffer.alloc(51 * 1_048_576)));
    await input.setInputFiles({ name: "bomba.json.gz", mimeType: "application/gzip", buffer: bomb });
    await page.getByRole("status").filter({ hasText: "limite de 50 MB" }).waitFor();
    assert.equal((await vaultRows()).length, 2);
  });

  await check("outro jogador não cria, não lista e não revoga o link alheio", async () => {
    const before = await world.must("service", `sheet_share_links?sheet_id=eq.${sheet.id}&select=id,revoked_at`);
    for (const [name, body] of [["create_sheet_share_link", { p_sheet_id: sheet.id, p_hours: 1 }], ["list_sheet_share_links", { p_sheet_id: sheet.id }], ["revoke_sheet_share_link", { p_link_id: before[0].id }]]) {
      const result = await world.rest(outro.token, `rpc/${name}`, { method: "POST", body });
      assert.equal(result.status, 403, `${name}: ${result.status}`);
    }
    assert.deepEqual(await world.must("service", `sheet_share_links?sheet_id=eq.${sheet.id}&select=id,revoked_at`), before);
    const direct = await world.rest(jogador.token, "sheet_share_links?select=*");
    assert.equal(direct.status, 403, "a tabela não tem leitura direta");
  });

  await check("o dono vê o acesso, revoga, e malformado, inexistente, vencido e revogado respondem igual", async () => {
    await openVault();
    await remote().getByRole("button", { name: "Link de leitura" }).click();
    await panel().getByRole("listitem").filter({ hasText: /[1-9]\d* acesso\(s\)/ }).waitFor();
    const second = await world.must(jogador.token, "rpc/create_sheet_share_link", { method: "POST", body: { p_sheet_id: sheet.id, p_hours: 1 } });
    await world.must("service", `sheet_share_links?id=eq.${second.id}`, { method: "PATCH", body: { expires_at: new Date(Date.now() - 1000).toISOString() } });
    assert.match((await anonRead(token())).body, /rpg-nexus-sheet/);
    await panel().getByRole("button", { name: "Revogar" }).click();
    await panel().getByText("Nenhum link ativo.").waitFor();
    const answers = [];
    for (const bad of ["curto", "A".repeat(43), second.token, token()]) answers.push(await anonRead(bad));
    assert.deepEqual(answers, Array(4).fill({ status: 200, body: "null" }));
    await guest.reload({ waitUntil: "networkidle" });
    await guest.getByText("Este link não está disponível.").waitFor();
    await guest.goto(`${webBase}/compartilhar#nada`, { waitUntil: "networkidle" });
    await guest.getByText("Este link não está disponível.").waitFor();
  });
  await visitor.close();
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
