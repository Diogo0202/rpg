// Apoio dos testes da frente A (ATL): Next real, login por link de e-mail (Mailpit) e relatório.
// As contas e a limpeza vêm de fichas-local.mjs; nada aqui aceita endereço fora da máquina.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { localUrl, root, waitFor, stopOnExit } from "./fichas-local.mjs";

export function playwright() {
  return createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
}

export const webBase = () => process.env.FICHAS_WEB_URL
  ? localUrl(process.env.FICHAS_WEB_URL, "FICHAS_WEB_URL")
  : `http://localhost:${process.env.FICHAS_WEB_PORT || 3111}`;

/** Lista de casos com resultado; `only` filtra pelo texto do rótulo (ATL_ONLY). */
export function reporter() {
  const results = [];
  async function check(label, run) {
    if (process.env.ATL_ONLY && !label.includes(process.env.ATL_ONLY)) return;
    const started = Date.now();
    try { await run(); results.push([true, label, `${((Date.now() - started) / 1000).toFixed(1)}s`]); }
    catch (error) { results.push([false, label, error.message.split("\n").slice(0, 8).join("\n      ")]); }
  }
  function summary(failures = []) {
    for (const [ok, label, detail] of results) console.log(`${ok ? "ok   " : "FALHA"} ${label} (${detail})`);
    const bad = results.filter(([ok]) => !ok).length;
    console.log(`${results.length - bad}/${results.length} verificações`);
    if (failures.length) console.log(`Limpeza incompleta:\n${failures.join("\n")}`);
    if (bad || failures.length || !results.length) process.exitCode = 1;
  }
  return { check, summary };
}

export async function startWeb(config, apiBase) {
  if (process.env.FICHAS_WEB_URL) return { stop: () => {} };
  const base = webBase();
  const front = join(root, "frontend");
  // O next dev reescreve este arquivo versionado; devolvemos o conteúdo ao sair.
  const nextEnv = join(front, "next-env.d.ts");
  const original = readFileSync(nextEnv);
  const child = spawn(process.execPath, [join(front, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", new URL(base).port], {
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
  try { await waitFor(`${base}/login`, 60000); } catch (error) { stop(); throw error; }
  return { stop };
}

/** Login do produto: formulário, e-mail no Mailpit, link do Auth e callback do Next. */
export async function login(browser, config, account, contextOptions = {}) {
  const base = webBase();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ...contextOptions });
  context.setDefaultTimeout(15000);
  const page = await context.newPage();
  const inbox = async () => (await (await fetch(`${config.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${account.email}`)}`)).json()).messages ?? [];
  const before = new Set((await inbox()).map((message) => message.ID));
  await page.goto(`${base}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("E-mail do convite").fill(account.email);
  await page.getByRole("button", { name: "Enviar link de acesso" }).click();
  await page.getByText("o link chegará em instantes").waitFor();
  let message;
  for (let attempt = 0; attempt < 60 && !message; attempt += 1) {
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
  await page.goto(`${base}/auth/callback?code=${code}`);
  await page.waitForURL(`${base}/app`);
  return page;
}

/** Abre a campanha e a área pelo menu lateral. */
export async function openArea(page, campaignId, area) {
  await page.goto(`${webBase()}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: area }).first().click();
}
