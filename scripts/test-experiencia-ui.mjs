// EXP-02 pela tela: o jogador pede o avanço, o narrador aprova e estorna, e o banco é
// relido por outra requisição. Mesmas variáveis de test:fichas:ui; FICHAS_WEB_URL reaproveita um Next já em execução.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { createSheet, createWorld, environment, localUrl, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb, webBaseFor } from "./lib/web-local.mjs";
import { fieldOptions } from "../shared/rules/sheet-creation.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
const webBase = process.env.FICHAS_WEB_URL ? localUrl(process.env.FICHAS_WEB_URL, "FICHAS_WEB_URL") : webBaseFor();
let apiServer;
let webServer;
let browser;

const starter = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5");

function values(extra) {
  const merged = { ...starter.values, ...extra };
  for (const field of starter.template.fields) {
    const current = merged[field.id];
    const empty = current === undefined || current === "" || current === false || (Array.isArray(current) && !current.length);
    if (!field.required || ["formula", "roll"].includes(field.kind) || !empty) continue;
    merged[field.id] = field.kind === "select" ? fieldOptions(starter.template, field, merged)[0] : field.kind === "collection" ? ["Item"] : field.kind === "checkbox" ? true : field.kind === "number" ? field.min ?? 1 : "Texto";
  }
  return Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== ""));
}

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  // O Next recebido em FICHAS_WEB_URL não é deste script: não sobe nem encerra.
  if (!process.env.FICHAS_WEB_URL) webServer = await startWeb(config, apiServer.base, { webBase });
  browser = await chromium.launch();
  const { dono, jogador } = await world.createAccounts(["dono", "jogador"]);
  const campaign = await world.createCampaign("xp-tela", "dono", { jogador: "player" });
  const schema = { ...starter.template, creation_rules: undefined };
  const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: schema.name, version: schema.version, status: "approved", schema, approved_at: new Date().toISOString() } });
  const sheet = await createSheet(world, campaign.id, model.id, { owner: "jogador", name: "ficc-Xis", values: values({ nome: "ficc-Xis", forca: 2, experiencia: 30 }) });
  await world.must(dono.token, "campaign_experience_settings", { method: "POST", body: { campaign_id: campaign.id, requires_approval: true, updated_by: dono.id } });
  const state = async () => {
    const [row] = await world.must(dono.token, `character_sheets?id=eq.${sheet.id}&select=values`);
    const advances = await world.must(dono.token, `character_advances?sheet_id=eq.${sheet.id}&select=status,cost&order=created_at`);
    return [row.values.forca, row.values.experiencia, advances.map((advance) => `${advance.status}:${advance.cost}`)];
  };

  const show = async (page) => {
    await page.locator("nav button", { hasText: "Experiência" }).first().click();
    const select = page.locator("#session-character");
    await select.locator("option", { hasText: "ficc-Xis" }).first().waitFor({ state: "attached" });
    await select.selectOption({ label: "ficc-Xis" });
    return page;
  };
  const open = async (account) => {
    const page = await login(browser, config, account, { webBase });
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    return show(page);
  };
  const panel = (page) => page.locator('section[aria-labelledby="experience-title"]');

  const player = await open(jogador);
  await panel(player).getByLabel("Traço").selectOption("forca");
  await panel(player).getByRole("button", { name: "Ver custo" }).click();
  const confirmation = panel(player).getByRole("group", { name: "Confirmar compra" });
  await confirmation.getByText("15 XP").waitFor();
  await confirmation.getByRole("button", { name: "Enviar ao narrador" }).click();
  await panel(player).getByRole("status").getByText("15 XP serão descontados na aprovação").waitFor();
  await panel(player).getByText("Aguardando o narrador · 15 XP").waitFor();
  assert.deepEqual(await state(), [2, 30, ["pending:15"]]);
  assert.equal(await panel(player).getByRole("button", { name: "Aprovar" }).count(), 0);
  console.log("ok - o jogador vê o custo do servidor e envia o pedido; a ficha não muda");

  const owner = await open(dono);
  await panel(owner).getByRole("button", { name: "Aprovar" }).click();
  await panel(owner).getByRole("status").getByText("Avanço aprovado e aplicado.").waitFor();
  await panel(owner).getByText("Aplicado · 15 XP · saldo 30 → 15").waitFor();
  assert.deepEqual(await state(), [3, 15, ["applied:15"]]);
  console.log("ok - o narrador aprova; o XP e o traço mudam no banco");

  owner.once("dialog", (dialog) => void dialog.accept());
  await panel(owner).getByRole("button", { name: "Estornar" }).click();
  await panel(owner).getByRole("status").getByText("Avanço estornado; XP devolvido.").waitFor();
  assert.deepEqual(await state(), [2, 30, ["refunded:15"]]);
  console.log("ok - o narrador estorna; o XP volta");

  await player.reload({ waitUntil: "networkidle" });
  await show(player);
  await panel(player).getByRole("button", { name: "Ver custo" }).click();
  await confirmation.getByRole("button", { name: "Enviar ao narrador" }).click();
  await panel(player).getByRole("status").getByText("15 XP serão descontados").waitFor();
  await owner.reload({ waitUntil: "networkidle" });
  await show(owner);
  await panel(owner).getByRole("button", { name: "Recusar" }).click();
  await panel(owner).getByRole("status").getByText("Avanço recusado.").waitFor();
  assert.deepEqual(await state(), [2, 30, ["refunded:15", "rejected:15"]]);
  console.log("ok - o narrador recusa; a ficha não muda e o histórico registra");
}

let passed = false;
try {
  await main();
  passed = true;
} catch (error) {
  console.log(`FALHOU ${error.stack}`);
} finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  const failures = await world.cleanup();
  if (failures.length) { passed = false; console.log("FALHOU limpeza", failures); }
}
process.exitCode = passed ? 0 : 1;
