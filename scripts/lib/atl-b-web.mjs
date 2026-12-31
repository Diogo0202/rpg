// Apoio dos testes de interface da frente B: Next real e login por link de e-mail.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { localUrl, root, waitFor, stopOnExit } from "./fichas-local.mjs";

export async function startWeb(config, webBase, apiBase) {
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

export async function login(browser, config, webBase, account) {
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

