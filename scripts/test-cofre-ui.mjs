// COF-01 e COF-06 pela tela: cofre local com login real. As duas contas usam o
// mesmo contexto de navegador, para o isolamento valer sobre o mesmo localStorage.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createSheet, createTemplate, createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { login, loginByEmail, startWeb, webBaseFor } from "./lib/web-local.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
const shots = process.env.FICHAS_SHOTS;
const results = [];
const webBase = webBaseFor();
let apiServer;
let webServer;
let browser;

let reset = async () => {};
async function check(label, run) {
  try { await reset(); await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 12).join("\n      ")]); }
}

const notice = (page, text) => page.getByRole("status").filter({ hasText: text }).waitFor();
const vault = (page) => page.getByRole("region", { name: "Minhas cópias" });
const copy = (page, name) => vault(page).getByRole("listitem").filter({ has: page.locator("strong", { hasText: new RegExp(`^${name.replace(/[()]/g, "\\$&")}$`) }) });
const names = (page) => vault(page).locator("li strong").allTextContents();
const search = (page) => page.getByLabel("Buscar", { exact: true });
const levelFilter = (page) => vault(page).locator("select").first();
const tagFilter = (page) => page.getByPlaceholder("Filtrar tag");
const order = (page) => vault(page).getByLabel("Ordenar");
const savedFilter = (page, name) => vault(page).getByRole("button", { name, exact: true });

async function openVault(page, campaignId) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: "Cofre local" }).click();
  await page.getByRole("heading", { name: "Cofre local de fichas" }).waitFor();
}

/** Sai pela interface, apaga só os cookies e volta a entrar na mesma aba. */
async function switchAccount(page, account) {
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await page.waitForURL((url) => url.pathname !== "/app" && !url.pathname.startsWith("/app/campaign"));
  await page.context().clearCookies();
  await loginByEmail(page, config, account, { webBase });
}

async function setMetadata(page, name, { level, concept, tags }) {
  const card = copy(page, name);
  await card.getByLabel("Nível opcional").fill(String(level));
  await card.getByLabel("Conceito").fill(concept);
  await card.getByLabel("Tags, separadas por vírgula").fill(tags);
  await card.getByRole("button", { name: "Salvar metadados" }).click();
  await notice(page, "Metadados guardados neste navegador.");
}

async function metadataOf(page, name) {
  const card = copy(page, name);
  return {
    level: await card.getByLabel("Nível opcional").inputValue(),
    concept: await card.getByLabel("Conceito").inputValue(),
    tags: await card.getByLabel("Tags, separadas por vírgula").inputValue(),
  };
}

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, apiServer.base);
  browser = await chromium.launch();
  const { dono, mestre } = await world.createAccounts(["dono", "mestre"]);
  const campaign = await world.createCampaign("cofre", "dono", { mestre: "master" });
  const n = { ana: "cofa-Ana", bruno: "cofa-Bruno", caio: "cofa-Caio" };
  const sheets = {};
  // O nome do modelo define a ordenação "Sistema/modelo": Ana, Caio, Bruno.
  for (const [key, model] of [["ana", "cofa-Alfa"], ["bruno", "cofa-Gama"], ["caio", "cofa-Beta"]]) {
    const template = await createTemplate(world, campaign.id, { name: model });
    sheets[key] = await createSheet(world, campaign.id, template.id, { name: n[key], values: { forca: 3, itens: ["corda"] } });
  }
  const remoteState = async () => ({
    sheets: await world.must(dono.token, `character_sheets?campaign_id=eq.${campaign.id}&select=*&order=name`),
    inventory: await world.must(dono.token, `character_inventory?campaign_id=eq.${campaign.id}&select=*&order=id`),
  });

  const page = await login(browser, config, dono, { webBase });
  const firstDonoMail = Date.now();
  await openVault(page, campaign.id);
  // Cada verificação começa de uma página recém-carregada: uma falha não contamina a seguinte.
  reset = () => openVault(page, campaign.id);

  await check("copiar salva três fichas e o recarregar as mantém", async () => {
    for (const key of ["bruno", "ana", "caio"]) {
      await page.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ hasText: n[key] }).getByRole("button", { name: "Copiar para cofre local" }).click();
      await notice(page, `Cópia local de “${n[key]}” salva.`);
    }
    await openVault(page, campaign.id);
    assert.deepEqual((await names(page)).sort(), Object.values(n));
  });

  await check("busca por nome e por modelo", async () => {
    await search(page).fill("bru");
    assert.deepEqual(await names(page), [n.bruno]);
    await search(page).fill("cofa-beta");
    assert.deepEqual(await names(page), [n.caio]);
    await search(page).fill("nada disso");
    assert.deepEqual(await names(page), []);
    await vault(page).getByText("Nenhuma cópia corresponde aos filtros.").waitFor();
    await search(page).fill("");
  });

  await check("renomear, duplicar e excluir só mexem no cofre; a ficha remota fica idêntica", async () => {
    const before = await remoteState();
    const card = copy(page, n.ana);
    await card.getByLabel("Renomear").fill("cofa-Ana Nova");
    await card.getByRole("button", { name: "Salvar nome" }).click();
    await notice(page, "Cópia renomeada no cofre local.");
    await openVault(page, campaign.id);
    assert.equal(await copy(page, "cofa-Ana Nova").count(), 1);
    await copy(page, "cofa-Ana Nova").getByRole("button", { name: "Duplicar" }).click();
    await notice(page, "Cópia duplicada no cofre local.");
    assert.equal(await copy(page, "cofa-Ana Nova (cópia)").count(), 1);
    assert.equal((await names(page)).length, 4);
    await copy(page, "cofa-Ana Nova (cópia)").getByRole("button", { name: "Excluir" }).click();
    await copy(page, "cofa-Ana Nova").getByRole("button", { name: "Excluir" }).click();
    await notice(page, "Cópia removida apenas do cofre local.");
    await openVault(page, campaign.id);
    assert.deepEqual((await names(page)).sort(), [n.bruno, n.caio]);
    assert.deepEqual(await remoteState(), before, "a ficha remota mudou");
    await page.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ hasText: n.ana }).getByRole("button", { name: "Copiar para cofre local" }).click();
    await notice(page, `Cópia local de “${n.ana}” salva.`);
  });

  await check("nível, conceito e tags persistem depois do recarregar", async () => {
    await setMetadata(page, n.ana, { level: 5, concept: "Caçadora de relíquias", tags: "heroi, norte" });
    await setMetadata(page, n.bruno, { level: 2, concept: "Ferreiro", tags: "apoio" });
    await setMetadata(page, n.caio, { level: 9, concept: "Batedor", tags: "heroi" });
    await openVault(page, campaign.id);
    assert.deepEqual(await metadataOf(page, n.ana), { level: "5", concept: "Caçadora de relíquias", tags: "heroi, norte" });
    assert.deepEqual(await metadataOf(page, n.caio), { level: "9", concept: "Batedor", tags: "heroi" });
    await search(page).fill("relíquias");
    assert.deepEqual(await names(page), [n.ana]);
    await search(page).fill("");
  });

  await check("salvar metadados duas vezes sem recarregar mantém as tags novas", async () => {
    const card = copy(page, n.bruno);
    await card.getByLabel("Nível opcional").fill("3");
    await card.getByLabel("Tags, separadas por vírgula").fill("apoio, forja");
    await card.getByRole("button", { name: "Salvar metadados" }).click();
    await notice(page, "Metadados guardados neste navegador.");
    assert.equal(await card.getByLabel("Tags, separadas por vírgula").inputValue(), "apoio, forja");
    await card.getByRole("button", { name: "Salvar metadados" }).click();
    await openVault(page, campaign.id);
    assert.deepEqual(await metadataOf(page, n.bruno), { level: "3", concept: "Ferreiro", tags: "apoio, forja" });
  });

  await check("filtros por nível e tag e as quatro ordenações", async () => {
    await levelFilter(page).selectOption("5");
    assert.deepEqual(await names(page), [n.ana]);
    await levelFilter(page).selectOption("");
    await tagFilter(page).fill("HEROI");
    assert.deepEqual((await names(page)).sort(), [n.ana, n.caio]);
    await levelFilter(page).selectOption("9");
    assert.deepEqual(await names(page), [n.caio]);
    await levelFilter(page).selectOption("");
    await tagFilter(page).fill("");
    // A última gravação foi em Bruno, depois Caio, depois Ana (metadados); Ana foi copiada por último.
    await order(page).selectOption("updated");
    assert.deepEqual(await names(page), [n.bruno, n.caio, n.ana]);
    await order(page).selectOption("created");
    assert.deepEqual(await names(page), [n.ana, n.caio, n.bruno]);
    await order(page).selectOption("name");
    assert.deepEqual(await names(page), [n.ana, n.bruno, n.caio]);
    await order(page).selectOption("system");
    assert.deepEqual(await names(page), [n.ana, n.caio, n.bruno]);
  });

  await check("filtro nomeado é salvo, aplicado depois do recarregar e excluído", async () => {
    await openVault(page, campaign.id);
    await search(page).fill("cofa");
    await tagFilter(page).fill("heroi");
    await order(page).selectOption("name");
    await page.getByPlaceholder("Salvar filtro atual").fill("Heróis");
    await page.getByRole("button", { name: "Salvar filtro" }).click();
    await notice(page, "Filtro salvo nesta conta e neste navegador.");
    await openVault(page, campaign.id);
    assert.equal(await order(page).inputValue(), "updated");
    await savedFilter(page, "Heróis").click();
    await notice(page, "Filtro “Heróis” aplicado.");
    assert.deepEqual([await search(page).inputValue(), await tagFilter(page).inputValue(), await order(page).inputValue()], ["cofa", "heroi", "name"]);
    assert.deepEqual(await names(page), [n.ana, n.caio]);
    await page.getByRole("button", { name: "Excluir filtro Heróis" }).click();
    await notice(page, "Filtro salvo removido.");
    await openVault(page, campaign.id);
    assert.equal(await savedFilter(page, "Heróis").count(), 0);
  });

  await check("a conta aceita 20 filtros e bloqueia o 21º", async () => {
    const save = page.getByRole("button", { name: "Salvar filtro" });
    for (let index = 1; index <= 20; index += 1) {
      await page.getByPlaceholder("Salvar filtro atual").fill(`filtro ${index}`);
      await save.click();
      await savedFilter(page, `filtro ${index}`).waitFor();
    }
    assert.equal(await save.isDisabled(), true);
    await openVault(page, campaign.id);
    assert.equal(await vault(page).getByRole("button", { name: /^Excluir filtro/ }).count(), 20);
    assert.equal(await save.isDisabled(), true);
  });

  await check("outra conta no mesmo navegador não vê cópias, filtros nem metadados", async () => {
    await openVault(page, campaign.id);
    const stored = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("rpg-nexus:vault")).sort());
    const donoKeys = await stored();
    assert.equal(donoKeys.length, 2);
    await switchAccount(page, mestre);
    await openVault(page, campaign.id);
    assert.deepEqual(await stored(), donoKeys, "o mesmo navegador precisa guardar os dados da primeira conta");
    assert.deepEqual(await names(page), []);
    await vault(page).getByText("O cofre ainda não tem cópias.").waitFor();
    assert.equal(await vault(page).getByRole("button", { name: /^Excluir filtro/ }).count(), 0);
    assert.doesNotMatch(await page.getByRole("region", { name: "Cofre local de fichas" }).innerText(), /relíquias|filtro 1\b|heroi/);
    if (shots) await page.screenshot({ path: join(shots, "cofre-outra-conta.png"), fullPage: true });
    // O Auth local só manda outro link ao mesmo e-mail 60 s depois do anterior.
    await page.waitForTimeout(Math.max(0, firstDonoMail + 61_000 - Date.now()));
    await switchAccount(page, dono);
    await openVault(page, campaign.id);
    assert.equal((await names(page)).length, 3);
    assert.equal(await vault(page).getByRole("button", { name: /^Excluir filtro/ }).count(), 20);
  });
  if (shots) await page.screenshot({ path: join(shots, "cofre-metadados.png"), fullPage: true });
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
