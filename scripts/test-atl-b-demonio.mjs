// SIS-05 na interface: o narrador importa, cadastra, edita e exclui; o jogador lê e anota na ficha.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";

import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { createWorld, environment, portraitPath, root, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb } from "./lib/atl-b-web.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, "dem");
const webBase = `http://localhost:${process.env.FICHAS_WEB_PORT || 3101}`;
const results = [];
let webServer; let apiServer; let browser;

async function check(label, run) {
  try { await run(); results.push(true); console.log(`ok - ${label}`); }
  catch (error) { results.push(false); console.log(`FALHOU - ${label}\n      ${error.message.split("\n").slice(0, 10).join("\n      ")}`); }
}

async function main() {
  const { dono, mestre, jogador, convidado } = await world.createAccounts(["dono", "mestre", "jogador", "convidado"]);
  const campaign = await world.createCampaign("demonio", "dono", { mestre: "master", jogador: "player", convidado: "guest" });
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, webBase, apiServer.base);
  browser = await chromium.launch();

  const starter = SYSTEM_STARTERS.find((item) => item.id === "demon-the-fallen").template;
  const [template] = await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name: "dem-modelo", version: 1, status: "approved", approved_at: new Date().toISOString(),
    schema: { ...starter, name: "dem-modelo" },
  } });
  const values = JSON.parse(execFileSync(process.env.FICHAS_PYTHON || "python3", [join(root, "scripts", "lib", "valid-sheets.py")],
    { cwd: join(root, "backend"), env: { ...process.env, PYTHONPATH: join(root, "backend") } }).toString())["demon-the-fallen"];
  const [sheet] = await world.must(dono.token, "character_sheets", { method: "POST", body: {
    campaign_id: campaign.id, template_id: template.id, owner_id: jogador.id, name: "Mara", portrait_path: portraitPath(campaign.id, jogador.id), values,
  } });

  const entries = async () => [
    ...await world.must(dono.token, `demon_evocation_catalog?campaign_id=eq.${campaign.id}&select=*`),
    ...await world.must(dono.token, `demon_campaign_entries?campaign_id=eq.${campaign.id}&select=*`),
  ];
  const open = async (page) => {
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    await page.locator("nav button", { hasText: "Demônio" }).click();
    await page.getByRole("heading", { name: "Catálogo da campanha" }).waitFor();
  };

  const narrator = await login(browser, config, webBase, dono);
  const second = await login(browser, config, webBase, mestre);
  for (const page of [narrator, second]) page.on("dialog", (dialog) => void dialog.accept());
  await open(narrator);
  await open(second);
  const form = narrator.getByRole("form", { name: /entrada de Demônio/ });
  const fill = (label, value) => form.getByLabel(label).fill(value);

  await check("importar com dois cliques e duas pessoas não duplica", async () => {
    const button = narrator.getByRole("button", { name: "Importar tudo" });
    await second.getByRole("button", { name: "Importar tudo" }).waitFor();
    await Promise.all([button.dblclick(), second.getByRole("button", { name: "Importar tudo" }).click()]);
    await narrator.getByRole("heading", { name: "Evocações (5)" }).waitFor();
    await second.getByRole("heading", { name: "Formas apocalípticas (5)" }).waitFor();
    assert.equal((await entries()).length, 15);
  });

  await check("nível e custo sem fonte aparecem como pendentes", async () => {
    const item = narrator.locator("li", { has: narrator.getByRole("heading", { name: "Twist Time" }) });
    assert.deepEqual(await item.locator("dd").allInnerTexts(), ["Padrões", "pendente", "pendente", "pendente",
      "Página citada na errata do Player's Guide.", "Demon: The Fallen, módulo básico em inglês, p. 193"]);
  });

  await check("cadastrar, editar e excluir pelo formulário", async () => {
    await fill("Nome", "Rito da mesa");
    await fill("Fonte (livro)", "Livro da mesa");
    await fill("Página", "12");
    await fill("Nota curta, com suas palavras", "Anotado durante a sessão.");
    await form.getByRole("button", { name: "Cadastrar" }).click();
    await narrator.getByText("Entrada salva.").waitFor();
    await narrator.getByRole("button", { name: "Editar Rito da mesa" }).click();
    await fill("Página", "14");
    await form.getByRole("button", { name: "Salvar alterações" }).click();
    await narrator.getByRole("heading", { name: "Rituais (4)" }).waitFor();
    await narrator.getByText("Livro da mesa, p. 14").waitFor();
    await narrator.getByRole("button", { name: "Excluir Rito da mesa" }).click();
    await narrator.getByRole("heading", { name: "Rituais (3)" }).waitFor();
    assert.equal((await entries()).length, 15);
  });

  await check("conflito mantém o texto digitado e preserva quem criou", async () => {
    await open(narrator);
    await open(second);
    await narrator.getByRole("button", { name: "Editar Pacto de Fé" }).click();
    await fill("Nota curta, com suas palavras", "Texto do dono, ainda não salvo.");
    await second.getByRole("button", { name: "Editar Pacto de Fé" }).click();
    const other = second.getByRole("form", { name: "Editar entrada de Demônio" });
    await other.getByLabel("Nota curta, com suas palavras").fill("Texto do mestre, salvo antes.");
    await other.getByRole("button", { name: "Salvar alterações" }).click();
    await second.getByText("Entrada salva.").waitFor();
    await form.getByRole("button", { name: "Salvar alterações" }).click();
    await form.getByRole("alert").waitFor();
    assert.equal(await form.getByLabel("Nota curta, com suas palavras").inputValue(), "Texto do dono, ainda não salvo.");
    let pact = (await entries()).find((entry) => entry.name === "Pacto de Fé");
    assert.equal(pact.note, "Texto do mestre, salvo antes.");
    await form.getByRole("button", { name: "Gravar sobre a versão nova" }).click();
    await narrator.getByText("Entrada salva.").waitFor();
    pact = (await entries()).find((entry) => entry.name === "Pacto de Fé");
    assert.deepEqual([pact.note, pact.created_by, pact.updated_by], ["Texto do dono, ainda não salvo.", pact.created_by, dono.id]);
    assert.ok([dono.id, mestre.id].includes(pact.created_by));
  });

  for (const [role, account] of [["jogador", jogador], ["convidado", convidado]]) {
    await check(`${role} lê o catálogo sem botões de gravação`, async () => {
      const page = await login(browser, config, webBase, account);
      await open(page);
      await page.getByRole("heading", { name: "Twist Time" }).waitFor();
      for (const name of [/^Importar/, /^Editar/, /^Excluir/, "Cadastrar"]) assert.equal(await page.getByRole("button", { name }).count(), 0);
      await page.context().close();
    });
  }

  await check("o jogador anota forma, pacto e ritual na ficha pela web", async () => {
    const page = await login(browser, config, webBase, jogador);
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Fichas e modelos" }).click();
    await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption(sheet.id);
    const preview = page.locator("aside.sheet-preview-card");
    const field = (label) => preview.locator("label.sheet-preview-input", { hasText: label }).locator("textarea").first();
    await field("Forma apocalíptica").fill("Zaltu");
    await field("Pactos").fill("Pacto de Fé");
    await field("Rituais").fill("Ritual de reverência");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    let saved;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      [saved] = await world.must(dono.token, `character_sheets?id=eq.${sheet.id}&select=values`);
      if (saved.values.forma_apocaliptica?.length) break;
      await page.waitForTimeout(200);
    }
    assert.deepEqual([saved.values.forma_apocaliptica, saved.values.pactos, saved.values.rituais],
      [["Zaltu"], ["Pacto de Fé"], ["Ritual de reverência"]], (await preview.innerText()).slice(-400));
    await page.context().close();
  });
  console.log(`${results.filter(Boolean).length}/${results.length}`);
  if (results.includes(false)) process.exitCode = 1;
}

try { await main(); }
catch (error) { console.error(error.message.split("\n").slice(0, 20).join("\n")); process.exitCode = 1; }
finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  for (const failure of await world.cleanup()) console.error(`limpeza: ${failure}`);
}
