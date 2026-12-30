// ATL-07 e ATL-09 na interface: Next real, login por link de e-mail (Mailpit) e banco local.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createWorld, environment, localUrl, root, waitFor } from "./lib/fichas-local.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, "bui");
const results = [];
const webBase = process.env.FICHAS_WEB_URL ? localUrl(process.env.FICHAS_WEB_URL, "FICHAS_WEB_URL") : `http://localhost:${process.env.FICHAS_WEB_PORT || 3101}`;
let webServer;
let browser;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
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
  const stop = () => { child.kill(); writeFileSync(nextEnv, original); };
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

async function openArea(page, campaignId, area) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: area }).click();
}

async function main() {
  const accounts = await world.createAccounts();
  const campaign = await world.createCampaign("mesa");
  webServer = await startWeb("http://127.0.0.1:9");
  browser = await chromium.launch();
  const narrator = await login(accounts.mestre);
  const player = await login(accounts.jogador);
  const form = (page, name) => page.getByRole("form", { name });
  const reload = () => openArea(player, campaign.id, "Mapa narrativo");

  await check("ATL-07 mapa nasce vazio e o narrador cria regiões, rota, bênção, encontro e revela", async () => {
    await openArea(narrator, campaign.id, "Mapa narrativo");
    await narrator.getByRole("button", { name: "Criar mapa" }).click();
    await form(narrator, "Criar mapa").getByLabel("Título do mapa").fill("Mapa da mesa");
    await form(narrator, "Criar mapa").getByRole("button", { name: "Salvar" }).click();
    await narrator.getByText("Nenhuma região cadastrada.").waitFor();
    for (const [name, x] of [["Ponte", "20"], ["Torre", "70"]]) {
      await narrator.getByRole("button", { name: "Nova região" }).click();
      await form(narrator, "Criar região").getByLabel("Nome da região").fill(name);
      await form(narrator, "Criar região").getByLabel("Posição horizontal").fill(x);
      await form(narrator, "Criar região").getByRole("button", { name: "Salvar" }).click();
      await narrator.getByRole("button", { name: `Região ${name}, oculta` }).waitFor();
    }
    await narrator.getByRole("button", { name: "Revelar Mapa da mesa" }).click();
    await narrator.getByRole("button", { name: "Revelar Ponte" }).click();
    await narrator.getByRole("button", { name: "Ocultar Ponte" }).waitFor();
    await narrator.getByRole("button", { name: "Nova rota" }).click();
    await form(narrator, "Criar rota").getByLabel("Nome ou condição da rota").fill("vau");
    await form(narrator, "Criar rota").getByRole("button", { name: "Salvar" }).click();
    await narrator.getByRole("button", { name: /^Excluir .*vau/ }).waitFor();
    await narrator.getByRole("button", { name: "Nova bênção" }).click();
    await form(narrator, "Criar bênção").getByLabel("Nome da bênção").fill("Orvalho");
    await form(narrator, "Criar bênção").getByRole("button", { name: "Salvar" }).click();
    await narrator.getByRole("button", { name: "Revelar Orvalho" }).click();
    await narrator.getByRole("button", { name: "Ocultar Orvalho" }).waitFor();
    await narrator.getByRole("button", { name: "Novo encontro" }).click();
    await form(narrator, "Criar encontro").getByLabel("Nome do encontro").fill("Vigília");
    await form(narrator, "Criar encontro").getByLabel("Região do encontro").selectOption({ label: "Ponte" });
    await form(narrator, "Criar encontro").getByLabel("Bênção ligada").selectOption({ label: "Orvalho" });
    await form(narrator, "Criar encontro").getByLabel("Revelado aos jogadores").check();
    await form(narrator, "Criar encontro").getByRole("button", { name: "Salvar" }).click();
    await narrator.getByRole("button", { name: "Editar Vigília" }).waitFor();
    await narrator.getByRole("button", { name: "Aumentar tensão" }).click();
    await narrator.getByText("Tensão 1 de 6").waitFor();
  });
  await check("ATL-07 jogador vê só o revelado, com crédito e sem controles", async () => {
    await reload();
    await player.getByRole("button", { name: "Região Ponte" }).waitFor();
    const panel = player.locator('section[aria-labelledby="mapa-narrativo-titulo"]');
    assert.equal(await panel.getByText("Torre").count(), 0);
    assert.equal(await panel.getByRole("button", { name: /Nova região|Revelar|Editar|Excluir|tensão$/ }).count(), 0);
    await player.getByText("Tensão 1 de 6").waitFor();
    await panel.getByText("Bênção: Orvalho").waitFor();
    assert.equal(await panel.getByText("vau").count(), 0);
    await player.getByRole("link", { name: "CC BY-NC-SA 4.0" }).waitFor();
  });
  await check("ATL-07 as setas escolhem a região pelo teclado", async () => {
    await narrator.getByRole("button", { name: "Região Ponte" }).focus();
    await narrator.keyboard.press("ArrowRight");
    await narrator.locator("g[aria-pressed=true]", { hasText: "Torre" }).waitFor();
  });
  await check("ATL-09 narrador acrescenta rito e jogador favorita, com persistência", async () => {
    await openArea(narrator, campaign.id, "Companhia");
    await narrator.getByRole("button", { name: "Acrescentar rito" }).first().waitFor();
    await openArea(player, campaign.id, "Companhia");
    await player.getByRole("button", { name: /^Favoritar Selo de Bronze/ }).click();
    await player.getByRole("button", { name: /Remover dos favoritos.*Selo de Bronze/ }).waitFor();
    await openArea(player, campaign.id, "Companhia");
    await player.getByLabel("Só favoritos").check();
    await player.getByRole("heading", { name: "Selo de Bronze" }).waitFor();
    assert.equal(await player.getByRole("heading", { name: "Bênção de Abrigo" }).count(), 0);
    assert.equal(await player.getByRole("button", { name: "Acrescentar rito" }).count(), 0);
  });
}

try { await main(); }
catch (error) { results.push([false, "preparo", error.message]); }
finally {
  await browser?.close();
  webServer?.stop();
  const failures = await world.cleanup();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok " : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
  if (failures.length) console.log("limpeza:", failures.join("\n"));
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações aprovadas`);
  process.exitCode = failed || failures.length || !results.length ? 1 : 0;
}
