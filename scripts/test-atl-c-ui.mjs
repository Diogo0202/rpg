// SIS-01, SIS-02 e SIS-07 nas telas: Next e app do celular reais, login real e Supabase local (Storage incluído).
// Uso: as mesmas variáveis de test:fichas:api. ATL_ONLY filtra casos; ATL_SHOTS grava capturas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createWorld, environment, root } from "./lib/fichas-local.mjs";
import { loginMobile, loginWeb, mobileBase, startStack, webBase } from "./lib/atl-c-ui.mjs";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";

const config = environment();
const world = createWorld(config, "atlc-ui");
const results = [];
const shots = process.env.ATL_SHOTS;
let stack;

async function check(label, run) {
  if (process.env.ATL_ONLY && !process.env.ATL_ONLY.split(",").some((part) => label.includes(part))) return;
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}

const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); };

// Herói NP 10 de 150 pontos: 80 em habilidades, 7 em perícias, 26 em defesas e 37 num item livre.
const NUMBERS = {
  np_inicial: 10, nivel_poder: 10,
  forca: 5, vigor: 5, agilidade: 5, destreza: 5, luta: 5, intelecto: 5, prontidao: 5, presenca: 5,
  per_percepcao: 10, per_furtividade: 4, esquiva: 8, aparar: 8, fortitude: 5, vontade: 5, ataque_1_nome: "Soco", ataque_1_bonus: 8, ataque_1_efeito: 8,
};

async function templates(campaign, ids) {
  const { dono } = world.accounts;
  const approved = {};
  for (const id of ids) {
    const { template } = SYSTEM_STARTERS.find((item) => item.id === id);
    [approved[id]] = await world.must(dono.token, "system_templates", { method: "POST", body: {
      campaign_id: campaign.id, owner_id: dono.id, name: template.name, version: template.version ?? 1, status: "approved",
      approved_at: new Date().toISOString(), schema: template,
    } });
  }
  return approved;
}

const sheetByName = async (campaign, name) => (await world.must(world.accounts.dono.token,
  `character_sheets?campaign_id=eq.${campaign.id}&name=eq.${encodeURIComponent(name)}&select=*`))[0];

async function eventually(read, accept, message) {
  let value;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    value = await read();
    if (accept(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.fail(`${message}: ${JSON.stringify(value)}`);
}

const portrait = () => ({ name: "retrato.png", mimeType: "image/png", buffer: readFileSync(join(root, "mobile", "public", "icons", "icon-192.png")) });

// Celular ---------------------------------------------------------------------------------
const goMobile = async (page, link) => page.getByRole("link", { name: link, exact: true }).first().click();

/** Sincroniza pela tela de Configurações, como a pessoa faz. */
async function mobileSync(page) {
  await goMobile(page, "Mais");
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByRole("button", { name: "Sincronizar agora" }).click();
  await page.getByRole("button", { name: "Sincronizar agora" }).waitFor({ timeout: 60000 });
}

async function mobileCreate(page, templateLabel, texts, extra = async () => {}) {
  await goMobile(page, "Fichas");
  await page.getByRole("link", { name: "Nova ficha" }).click();
  await page.getByRole("button", { name: new RegExp(templateLabel) }).first().click();
  const finish = page.getByRole("button", { name: "Criar personagem" });
  let photographed = false;
  for (let step = 0; step < 14; step += 1) {
    for (const [id, value] of Object.entries(texts)) {
      const field = page.locator(`input#nova-${id}, textarea#nova-${id}`);
      if (await field.count()) await field.fill(String(value));
    }
    await extra(page);
    const file = page.locator('input[type="file"]');
    if (!photographed && await file.count()) {
      await file.first().setInputFiles(portrait());
      await page.getByText("Foto pronta.").waitFor();
      photographed = true;
    }
    if (await finish.count()) break;
    await page.getByRole("button", { name: "Avançar" }).click();
  }
  if (!await finish.count()) { await shot(page, "dbg-mob"); throw new Error(`sem botão final: ${(await page.locator("main").first().innerText()).slice(0, 900)}`); }
  await finish.click();
}

// Web -------------------------------------------------------------------------------------
const openCampaign = async (page, campaign) => page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle", timeout: 90000 });
const nextStep = (page) => page.getByRole("button", { name: /^Continuar/ }).click();

/** Percorre o assistente: preenche o que cada etapa mostra, envia o retrato e conclui. */
async function webCreate(page, campaign, templateName, name, texts, extra = async () => {}) {
  await openCampaign(page, campaign);
  await page.getByRole("button", { name: "Criar personagem" }).click();
  await page.getByRole("button", { name: new RegExp(templateName) }).click();
  await nextStep(page);
  await page.getByLabel("Nome do personagem").fill(name);
  const finish = page.getByRole("button", { name: /Concluir e importar/ });
  for (let step = 0; step < 12; step += 1) {
    for (const [id, value] of Object.entries(texts)) {
      const field = page.locator(`input#sheet-field-${id}, textarea#sheet-field-${id}`);
      if (await field.count()) await field.fill(String(value));
    }
    await extra(page);
    const file = page.locator('input[type="file"]');
    if (await file.count()) {
      await file.setInputFiles(portrait());
      await page.getByText("Foto enviada.").waitFor();
    }
    if (await finish.count()) break;
    await nextStep(page);
  }
  await finish.click();
  await page.getByText("Ficha salva e selecionada").first().waitFor();
}

async function openSheet(page, campaign, sheetId) {
  await openCampaign(page, campaign);
  await page.locator("nav button", { hasText: "Templates sem sistema fixo" }).click();
  await page.getByRole("button", { name: "Fichas e modelos" }).click();
  await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption(sheetId);
  await page.getByLabel("Nome do personagem").waitFor();
}
const editorInput = (page, label) => page.locator("aside.sheet-preview-card label.sheet-preview-input")
  .filter({ has: page.getByText(label, { exact: true }) }).locator("input, select, textarea").first();
const editorFeedback = (page) => page.locator("aside.sheet-preview-card .sheet-feedback").last();
const editorSave = (page) => page.getByRole("button", { name: "Salvar ficha" }).click();

async function openRoller(page, campaign, sheetId) {
  await openCampaign(page, campaign);
  await page.getByLabel("Personagem da sessão").selectOption(sheetId);
  await page.locator("nav button", { hasText: "Outros roladores" }).click();
}

async function main() {
  stack = await startStack(config, { mobile: true });
  const accounts = await world.createAccounts(["dono", "mestre", "jogador"]);
  const { dono, mestre, jogador } = accounts;
  const campaign = await world.createCampaign("mesa", "dono", { mestre: "master", jogador: "player" });
  await templates(campaign, ["mutantes-malfeitores", "mork-borg"]);
  const player = await loginWeb(stack.browser, config, jogador);

  await check("SIS-01 web: o jogador cria o herói pelo assistente", async () => {
    await webCreate(player, campaign, "Mutantes", "Vigia", { ...NUMBERS, motivacao: "Proteger o bairro", complicacoes: "Motivação\nSegredo" }, async (page) => {
      const free = page.getByLabel("Item livre");
      if (!await free.count() || await page.getByText("Armadura de oficina (37)").count()) return;
      await free.first().fill("Armadura de oficina");
      await page.getByLabel("Custo (PP)").first().fill("37");
      await page.getByRole("button", { name: "Adicionar item livre" }).first().click();
    });
    const stored = await sheetByName(campaign, "Vigia");
    assert.equal(stored.owner_id, jogador.id);
    assert.deepEqual([stored.values.forca, stored.values.nivel_poder, stored.values.vantagens], [5, 10, ["Armadura de oficina (37)"]]);
  });

  await check("SIS-01/03 web: o jogador edita a ficha, e a compra acima do limite é recusada na tela", async () => {
    const before = await sheetByName(campaign, "Vigia");
    await openSheet(player, campaign, before.id);
    await editorInput(player, "Força").fill("4");
    await editorSave(player);
    await player.getByText("Ficha salva e selecionada").first().waitFor();
    const saved = await sheetByName(campaign, "Vigia");
    assert.equal(saved.values.forca, 4);
    await editorInput(player, "Força").fill("7");
    await editorSave(player);
    await editorFeedback(player).filter({ hasText: /Faltam 4 pontos de poder/ }).waitFor();
    assert.deepEqual(await sheetByName(campaign, "Vigia"), saved);
    await shot(player, "mm-web-recusa");
  });

  await check("SIS-02 web: teste, ataque e resistência com o registro relido pelo mestre", async () => {
    const sheet = await sheetByName(campaign, "Vigia");
    await openRoller(player, campaign, sheet.id);
    const activity = () => world.must(mestre.token, `chronicle_activity?sheet_id=eq.${sheet.id}&select=used_trait_ids,created_by&order=created_at`);
    const rollButton = player.getByRole("button", { name: /^Rolar/ }).first();
    const expected = [["Teste", ["aum_forca", "forca"]], ["Ataque", ["ataque_1_bonus", "ataque_1_efeito"]], ["Resistência", ["aum_vigor", "outros_resistencia", "vigor"]]];
    for (const [index, [mode, traits]] of expected.entries()) {
      await player.getByRole("group", { name: "Tipo de rolagem" }).getByRole("button", { name: mode }).click();
      await rollButton.click();
      const rows = await eventually(activity, (list) => list.length === index + 1, `${mode} sem registro`);
      assert.deepEqual([...rows[index].used_trait_ids].sort(), traits);
      assert.equal(rows[index].created_by, jogador.id);
      await player.keyboard.press("Escape");
    }
    await player.getByText("registrado na crônica").first().waitFor();
    await shot(player, "mm-web-rolagens");
  });

  const phone = await loginMobile(stack.browser, jogador, campaign.name);

  await check("SIS-01 celular: o jogador cria o herói, edita e a compra acima do limite é recusada", async () => {
    await mobileCreate(phone, "Mutantes", { nome: "Faísca", ...NUMBERS, motivacao: "Aprender o ofício" }, async (page) => {
      const complications = page.locator("input#nova-complicacoes");
      if (await complications.count() && !await page.getByText("Responsabilidade", { exact: true }).count()) {
        for (const item of ["Motivação", "Responsabilidade"]) {
          await complications.fill(item);
          await complications.press("Enter");
        }
      }
      const advantages = page.locator("select#nova-vantagens");
      if (!await advantages.count() || await page.getByText("Colete (37)").count()) return;
      await advantages.selectOption({ label: "Outra vantagem (texto livre)" });
      await page.getByLabel("Nome", { exact: true }).last().fill("Colete");
      await page.getByLabel("Custo (PP)").fill("37");
      await page.getByRole("button", { name: "Adicionar vantagem" }).click();
    });
    await phone.waitForTimeout(1500);
    await shot(phone, "mm-mob-criada");
    await mobileSync(phone);
    const created = await eventually(() => sheetByName(campaign, "Faísca"), Boolean, "a ficha não chegou ao banco");
    assert.equal(created.owner_id, jogador.id);
    assert.deepEqual([created.values.forca, created.values.vantagens], [5, ["Colete (37)"]]);

    await goMobile(phone, "Fichas");
    await phone.locator("a", { hasText: "Faísca" }).first().click();
    await phone.locator("#edit-forca").fill("4");
    await phone.getByRole("button", { name: "Salvar ficha" }).click();
    await phone.getByText("Ficha salva neste aparelho.").first().waitFor();
    await mobileSync(phone);
    const saved = await eventually(() => sheetByName(campaign, "Faísca"), (row) => row.values.forca === 4, "a edição não chegou ao banco");

    await goMobile(phone, "Fichas");
    await phone.locator("a", { hasText: "Faísca" }).first().click();
    await phone.locator("#edit-forca").fill("7");
    await phone.getByRole("button", { name: "Salvar ficha" }).click();
    await phone.getByText(/Faltam 4 pontos de poder/).first().waitFor();
    await mobileSync(phone);
    assert.deepEqual(await sheetByName(campaign, "Faísca"), saved);
    await shot(phone, "mm-mob-recusa");
  });

  await check("SIS-02 celular: teste, ataque e resistência sem rede, com a ficha do aparelho", async () => {
    await goMobile(phone, "Dados");
    await phone.getByRole("tab", { name: /Mutantes|M&M/ }).click();
    const context = phone.context();
    const requests = [];
    const watch = (request) => { if (request.url().includes(config.url) || request.url().includes("/api/v1/")) requests.push(request.url()); };
    await context.setOffline(true);
    phone.on("request", watch);
    try {
      for (const [action, trait] of [["check", "Força"], ["attack", null], ["resistance", "Vigor|Resistência"]]) {
        await phone.getByRole("combobox", { name: /^Ação/ }).selectOption(action);
        await phone.getByRole("combobox", { name: /^Ficha M&M/ }).selectOption({ label: "Faísca" });
        const traits = phone.getByRole("combobox", { name: /(Ataque|Defesa|Característica) da ficha/ });
        const labels = await traits.locator("option").allTextContents();
        const chosen = labels.slice(1).find((label) => !trait || new RegExp(trait).test(label));
        assert.ok(chosen, `${action}: sem característica em ${labels.join(", ")}`);
        await traits.selectOption({ label: chosen });
        const history = phone.locator("ol.space-y-2 > li");
        const before = await history.count();
        await phone.getByRole("button", { name: "Rolar", exact: true }).click();
        await eventually(() => history.count(), (count) => count > before, `${action} não mostrou resultado`);
        await shot(phone, `mm-mob-rolagem-${action}`);
      }
      assert.deepEqual(requests, []);
    } finally {
      phone.off("request", watch);
      await context.setOffline(false);
    }
  });
}

try { await main(); }
catch (error) { results.push([false, "preparação", error.stack]); }
finally {
  const failures = await world.cleanup();
  stack?.stop();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `\n      ${detail}`}`);
  if (failures.length) console.log("limpeza:", failures);
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações`);
  process.exit(failed || failures.length ? 1 : 0);
}
