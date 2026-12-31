// Apoio dos testes de tela: sobe o Next de desenvolvimento e entra por e-mail
// (Mailpit) com uma conta criada no Auth local.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { localUrl, root, waitFor, stopOnExit } from "./fichas-local.mjs";

export const webBaseFor = (port = process.env.FICHAS_WEB_PORT || 3103) => `http://localhost:${port}`;

export async function startWeb(config, apiBase, { webBase = webBaseFor() } = {}) {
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
  return { base: webBase, stop };
}

/** Formulário de login, link no Mailpit e callback do Next, na página recebida. */
export async function loginByEmail(page, config, account, { webBase = webBaseFor() } = {}) {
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

/** Contexto novo e logado. O Storage é o real; `simulateStorage` responde no lugar dele. */
export async function login(browser, config, account, { webBase = webBaseFor(), simulateStorage = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  context.setDefaultTimeout(30000);
  if (simulateStorage) {
    await context.route("**/storage/v1/**", (route) => route.fulfill({
      status: 200, contentType: "application/json",
      headers: { "access-control-allow-origin": webBase, "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-allow-credentials": "true" },
      body: route.request().url().includes("/sign") ? "[]" : '{"Key":"ok","Id":"ok"}',
    }));
  }
  return loginByEmail(await context.newPage(), config, account, { webBase });
}
