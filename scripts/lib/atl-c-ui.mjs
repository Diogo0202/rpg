// Apoio das telas da frente C: Next e app do celular reais, login real e Supabase local.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { PASSWORD, localUrl, root, startApi, stopOnExit, waitFor } from "./fichas-local.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");

export const webBase = `http://localhost:${process.env.FICHAS_WEB_PORT || 3130}`;
export const mobileBase = `http://127.0.0.1:${process.env.ATL_MOBILE_PORT || 4193}`;

/** API, Next e, se pedido, o app do celular, todos apontando para o banco local. */
export async function startStack(config, { mobile = false, apiEnv = {} } = {}) {
  const api = await startApi(config, { webOrigin: `${webBase},${mobileBase}`, env: apiEnv });
  const stops = [api.stop];
  const stopAll = () => stops.reverse().forEach((stop) => stop());
  const spawned = async (cwd, args, env, ready) => {
    // ATL_REUSE=1 aproveita um servidor já de pé, para repetir um teste sem subir tudo de novo.
    if (process.env.ATL_REUSE === "1" && await fetch(ready).then(() => true, () => false)) return;
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, SUPABASE_SERVICE_ROLE_KEY: "", ...env }, stdio: "ignore" });
    stops.push(stopOnExit(() => child.kill()));
    await waitFor(ready, 90000);
  };
  try {
    const front = join(root, "frontend");
    // O next dev reescreve este arquivo versionado; devolvemos o conteúdo ao sair.
    const nextEnv = join(front, "next-env.d.ts");
    const original = readFileSync(nextEnv);
    stops.push(stopOnExit(() => writeFileSync(nextEnv, original)));
    await spawned(front, [join(front, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", new URL(webBase).port], {
      NEXT_PUBLIC_SUPABASE_URL: config.url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.publishable, NEXT_PUBLIC_API_URL: api.base,
      NEXT_PUBLIC_CLARITY_ENABLED: "false", NEXT_PUBLIC_ADSENSE_ENABLED: "false", NEXT_TELEMETRY_DISABLED: "1",
    }, `${webBase}/login`);
    if (mobile) {
      const app = join(root, "mobile");
      await spawned(app, [join(app, "node_modules", "vite", "bin", "vite.js"), "dev", "--host", "127.0.0.1", "--port", new URL(mobileBase).port, "--strictPort"], {
        VITE_SUPABASE_URL: config.url, VITE_SUPABASE_PUBLISHABLE_KEY: config.publishable, VITE_NEXUS_API_URL: api.base,
      }, mobileBase);
    }
  } catch (error) { stopAll(); throw error; }
  const browser = await chromium.launch();
  stops.push(() => browser.close());
  return { api, browser, stop: stopAll };
}

/** Login da web: formulário, e-mail no Mailpit, link do Auth e callback do Next. */
export async function loginWeb(browser, config, account, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(15000);
  const page = await context.newPage();
  const inbox = async () => (await (await fetch(`${config.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${account.email}`)}`)).json()).messages ?? [];
  const before = new Set((await inbox()).map((message) => message.ID));
  await page.goto(`${webBase}/login`, { waitUntil: "networkidle", timeout: 90000 });
  await page.getByLabel("E-mail do convite").fill(account.email);
  await page.getByRole("button", { name: "Enviar link de acesso" }).click();
  await page.getByText("o link chegará em instantes").waitFor();
  let message;
  for (let attempt = 0; attempt < 60 && !message; attempt += 1) {
    message = (await inbox()).find((item) => !before.has(item.ID));
    if (!message) await page.waitForTimeout(200);
  }
  assert.ok(message, "o e-mail com o link não chegou ao Mailpit");
  const mail = await (await fetch(`${config.mailpit}/api/v1/message/${message.ID}`)).json();
  const link = mail.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)[1].replaceAll("&amp;", "&");
  localUrl(link, "link do e-mail");
  const verified = await fetch(link, { redirect: "manual" });
  const code = new URL(verified.headers.get("location")).searchParams.get("code");
  assert.ok(code, "o Auth não devolveu o código PKCE");
  await page.goto(`${webBase}/auth/callback?code=${code}`, { timeout: 90000 });
  await page.waitForURL(`${webBase}/app`, { timeout: 90000 });
  return page;
}

/** Login do celular pelo painel de conexão, com a senha da conta, e a campanha baixada. */
export async function loginMobile(browser, account, campaignName) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  await page.goto(`${mobileBase}/mais`, { waitUntil: "networkidle", timeout: 120000 });
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByLabel("E-mail").fill(account.email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: /^Entrar/ }).click();
  await page.getByRole("button", { name: "Carregar campanhas" }).click();
  await page.getByLabel("Campanha").selectOption({ label: campaignName });
  await page.getByRole("button", { name: "Abrir campanha" }).click();
  await page.getByText("Campanha selecionada").waitFor({ timeout: 60000 });
  return page;
}
