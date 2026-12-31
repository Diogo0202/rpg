// INV-01, 02, 04, 05, 06 e 07 pela tela e pelo PostgREST: Next, API, login por e-mail
// (Mailpit) e banco locais. Mesmas variáveis de test:fichas:ui; FICHAS_SHOTS guarda capturas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createSheet, createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb, webBaseFor } from "./lib/web-local.mjs";
import { fieldOptions } from "../shared/rules/sheet-creation.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { evaluateOneRing } from "../shared/one-ring/creation.ts";
import { ringInput } from "../frontend/tests/one-ring-fixture.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
const shots = process.env.FICHAS_SHOTS;
const only = process.env.INVENTARIO_ONLY;
const results = [];
const webBase = webBaseFor();
const catalog = JSON.parse(readFileSync(new URL("../frontend/data/atlas-equipment.json", import.meta.url), "utf8"));
let apiServer;
let webServer;
let browser;

async function check(label, run) {
  if (only && !label.includes(only)) return;
  try { await run(); results.push([true, label]); }
  catch (error) {
    const seen = await Promise.all((browser?.contexts() ?? []).flatMap((context) => context.pages()).map((open) => open.getByRole("status").allTextContents().catch(() => [])));
    results.push([false, label, `${String(error.message).split("\n").slice(0, 14).join("\n      ")}\n      avisos na tela: ${seen.flat().filter(Boolean).join(" | ")}`]);
  }
  console.log(`${results.at(-1)[0] ? "ok" : "FALHOU"} - ${label}`);
}

/** Valores obrigatórios do starter preenchidos; vazios saem, porque o banco os recusa. */
function starterValues(starter, extra) {
  const values = { ...starter.values, ...extra };
  for (const field of starter.template.fields) {
    const current = values[field.id];
    const empty = current === undefined || current === "" || current === false || (Array.isArray(current) && !current.length);
    if (!field.required || ["formula", "roll"].includes(field.kind) || !empty) continue;
    values[field.id] = field.kind === "select" ? fieldOptions(starter.template, field, values)[0] : field.kind === "collection" ? ["Item"] : field.kind === "checkbox" ? true : field.kind === "number" ? field.min ?? 1 : "Texto";
  }
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ""));
}

const inventoryCard = (page) => page.locator("article.generation-card").filter({ has: page.getByRole("heading", { name: "Inventário e aquisições" }) });
const itemCard = (page, name) => inventoryCard(page).locator(".inventory-item").filter({ has: page.locator("h3", { hasText: name }) });
const formCard = (page) => page.locator("article.generation-card").filter({ has: page.getByRole("heading", { name: /^(Adicionar|Editar) item$/ }) });
const form = (page) => formCard(page).locator("form").last();
const status = (page, text) => page.getByRole("status").filter({ hasText: text }).first().waitFor();

async function openArea(page, campaignId, area, sheetName) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: area }).first().click();
  if (sheetName) await selectSheet(page, sheetName);
}

async function selectSheet(page, name) {
  const select = page.locator("#session-character");
  await select.locator("option", { hasText: name }).first().waitFor({ state: "attached" });
  await select.selectOption({ label: name });
}

/** Nomes na ordem em que a tela os mostra. */
const shownOrder = (page) => inventoryCard(page).locator(".inventory-items > .inventory-item h3").evaluateAll((nodes) =>
  nodes.map((node) => [...node.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent).join("").trim()));

async function shot(page, name) {
  if (!shots) return;
  for (const [width, height] of [[1440, 1000], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(shots, `${name}-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, apiServer.base);
  browser = await chromium.launch();
  const accounts = await world.createAccounts(["dono", "jogador", "outro", "convidado", "fora"]);
  const { dono, jogador, outro, convidado, fora } = accounts;
  const campaign = await world.createCampaign("inventario", "dono", { jogador: "player", outro: "player", convidado: "guest" });
  const starters = Object.fromEntries(["vampire-v5", "mork-borg", "shadowlords", "one-ring"].map((id) => [id, SYSTEM_STARTERS.find((item) => item.id === id)]));
  const models = {};
  for (const [id, { template }] of Object.entries(starters)) {
    // As regras de distribuição de criação não são o assunto deste teste.
    const schema = id === "one-ring" ? template : { ...template, creation_rules: undefined };
    const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: template.name, version: template.version, status: "approved", schema, approved_at: new Date().toISOString() } });
    models[id] = model.id;
  }
  const sheet = (system, owner, name, extra = {}) => createSheet(world, campaign.id, models[system], { owner, name, values: starterValues(starters[system], { nome: name, ...extra }) });
  const lia = await sheet("vampire-v5", "jogador", "ficc-Lia");
  const bruto = await sheet("mork-borg", "jogador", "ficc-Bruto", { prata: 100 });
  const alvo = await sheet("vampire-v5", "outro", "ficc-Alvo", { vigor: 5 });
  const rows = (path) => world.must(dono.token, path);
  const inventoryOf = (sheetId, select = "*") => rows(`character_inventory?sheet_id=eq.${sheetId}&select=${select}&order=sort_order,name`);
  const sheetValues = async (sheetId) => (await rows(`character_sheets?id=eq.${sheetId}&select=values`))[0].values;
  const insert = async (sheetId, items) => world.must(dono.token, "character_inventory", { method: "POST", body: items.map((item, index) => ({
    sheet_id: sheetId, campaign_id: campaign.id, category: "equipment", quantity: 1, acquired: true, equipped: false, sort_order: index, notes: "",
    damage_bonus: 0, damage_type: "superficial", protection: 0, resource_cost: 0, companion: null, ...item,
  })) });

  const page = await login(browser, config, jogador);
  let ownerSession;
  const ownerPage = async () => ownerSession ??= await login(browser, config, dono);

  await check("INV-01: criar, editar, buscar, filtrar e excluir, com o banco relido", async () => {
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    for (const [name, category] of [["Corda", "equipment"], ["Faca", "weapon"], ["Colete", "armor"]]) {
      await form(page).getByRole("button", { name: "Novo item" }).click();
      await form(page).getByLabel("Nome", { exact: true }).fill(name);
      await form(page).getByLabel("Categoria").selectOption(category);
      await form(page).getByRole("button", { name: "Salvar item" }).click();
      await itemCard(page, name).waitFor();
    }
    await itemCard(page, "Corda").getByRole("button", { name: "Editar Corda" }).click();
    await form(page).getByLabel("Quantidade").fill("3");
    await form(page).getByRole("button", { name: "Salvar item" }).click();
    await itemCard(page, "Corda").getByText("Quantidade 3").waitFor();
    assert.equal((await inventoryOf(lia.id)).find((item) => item.name === "Corda").quantity, 3);

    await inventoryCard(page).getByLabel("Buscar item").fill("col");
    assert.deepEqual(await shownOrder(page), ["Colete"]);
    await inventoryCard(page).getByText("Limpe a busca e os filtros para reordenar").waitFor();
    assert.equal(await inventoryCard(page).getByRole("button", { name: /^Mover / }).count(), 0, "filtro ativo não reordena");
    assert.equal(await inventoryCard(page).locator(".inventory-drag").count(), 0);
    await inventoryCard(page).getByLabel("Buscar item").fill("");
    await inventoryCard(page).locator(".inventory-filters").getByLabel("Categoria").selectOption("weapon");
    assert.deepEqual(await shownOrder(page), ["Faca"]);
    await inventoryCard(page).locator(".inventory-filters").getByLabel("Categoria").selectOption("all");
    await inventoryCard(page).getByLabel("Somente aquisições pendentes").check();
    assert.equal((await shownOrder(page)).length, 3, "os três criados sem marcar adquirido seguem pendentes");
    await inventoryCard(page).getByLabel("Somente aquisições pendentes").uncheck();

    await itemCard(page, "Colete").getByRole("button", { name: "Excluir Colete" }).click();
    await status(page, "Item removido.");
    assert.deepEqual((await inventoryOf(lia.id)).map((item) => item.name).sort(), ["Corda", "Faca"]);
  });

  await check("INV-01: botões por teclado mantêm o foco, avisam e gravam a ordem", async () => {
    await rows(`character_inventory?sheet_id=eq.${lia.id}&select=id`);
    await world.must(dono.token, `character_inventory?sheet_id=eq.${lia.id}`, { method: "DELETE" });
    await insert(lia.id, [{ name: "Alfa" }, { name: "Beta" }, { name: "Gama" }, { name: "Delta" }]);
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await itemCard(page, "Delta").waitFor();
    assert.deepEqual(await shownOrder(page), ["Alfa", "Beta", "Gama", "Delta"]);
    const up = page.getByRole("button", { name: "Mover Gama para cima" });
    await up.focus();
    await page.keyboard.press("Enter");
    await status(page, "Gama movido para a posição 2 de 4.");
    assert.deepEqual(await shownOrder(page), ["Alfa", "Gama", "Beta", "Delta"]);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Mover Gama para cima");
    await page.keyboard.press("Enter");
    await status(page, "Gama movido para a posição 1 de 4.");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Mover Gama para cima");
    assert.equal(await up.getAttribute("aria-disabled"), "true");
    await page.getByRole("button", { name: "Mover Gama para baixo" }).focus();
    await page.keyboard.press("Space");
    await status(page, "Gama movido para a posição 2 de 4.");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Mover Gama para baixo");
    assert.deepEqual((await inventoryOf(lia.id)).map((item) => [item.name, item.sort_order]), [["Alfa", 0], ["Gama", 1], ["Beta", 2], ["Delta", 3]]);
  });

  const handleOf = (target, name) => itemCard(target, name).locator(".inventory-drag");

  await check("INV-01: arrastar com o mouse grava a ordem nova", async () => {
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await itemCard(page, "Delta").waitFor();
    await handleOf(page, "Alfa").evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollBy(0, -120));
    const from = await handleOf(page, "Alfa").boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    const to = await itemCard(page, "Beta").locator("h3").boundingBox();
    await page.mouse.move(to.x + 80, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    await status(page, "Alfa movido para a posição 3 de 4.");
    assert.deepEqual((await inventoryOf(lia.id)).map((item) => item.name), ["Gama", "Beta", "Alfa", "Delta"]);
    assert.deepEqual(await shownOrder(page), ["Gama", "Beta", "Alfa", "Delta"]);
  });

  await check("INV-01: arrastar por toque grava a ordem nova", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await page.context().storageState() });
    context.setDefaultTimeout(30000);
    const touch = await context.newPage();
    await openArea(touch, campaign.id, "Inventário", "ficc-Lia");
    await itemCard(touch, "Delta").waitFor();
    await handleOf(touch, "Gama").evaluate((node) => node.scrollIntoView({ block: "start" }));
    await touch.evaluate(() => window.scrollBy(0, -80));
    const cdp = await context.newCDPSession(touch);
    const from = await handleOf(touch, "Gama").boundingBox();
    const to = await itemCard(touch, "Beta").locator("h3").boundingBox();
    const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    for (let step = 1; step <= 10; step += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start.x + (step * 4), y: start.y + ((to.y + to.height / 2 - start.y) * step) / 10 }] });
    }
    if (shots) await touch.screenshot({ path: join(shots, "inventario-arrastando-toque-390.png") });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await status(touch, "Gama movido para a posição 2 de 4.");
    assert.deepEqual((await inventoryOf(lia.id)).map((item) => item.name), ["Beta", "Gama", "Alfa", "Delta"]);
    await context.close();
  });

  await check("INV-01: a recusa recarrega a tela e o banco fica como estava", async () => {
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await itemCard(page, "Delta").waitFor();
    // Outra pessoa altera um item depois que a tela leu as versões.
    await world.must(dono.token, `character_inventory?sheet_id=eq.${lia.id}&name=eq.Delta`, { method: "PATCH", body: { name: "Delta novo" } });
    const before = await inventoryOf(lia.id, "name,sort_order,version");
    await page.getByRole("button", { name: "Mover Alfa para cima" }).click();
    await status(page, "A nova ordem não foi salva");
    await itemCard(page, "Delta novo").waitFor();
    assert.deepEqual(await inventoryOf(lia.id, "name,sort_order,version"), before);
    assert.deepEqual(await shownOrder(page), before.map((item) => item.name));
    await shot(page, "inventario");
  });

  await check("INV-01: só o ponteiro que iniciou o arraste conta, e trocar de ficha o cancela", async () => {
    const first = await sheet("vampire-v5", "jogador", "ficc-Arraste");
    const second = await sheet("vampire-v5", "jogador", "ficc-Destino");
    await insert(first.id, [{ name: "Um" }, { name: "Dois" }, { name: "Três" }]);
    await insert(second.id, [{ name: "Alheio" }]);
    const order = () => inventoryOf(first.id, "name,sort_order,version");
    await openArea(page, campaign.id, "Inventário", "ficc-Arraste");
    await itemCard(page, "Três").waitFor();
    let sent = 0;
    const count = (request) => { if (request.url().includes("/rpc/reorder_character_inventory")) sent += 1; };
    page.on("request", count);
    const drag = async (name, over) => {
      await inventoryCard(page).locator(".inventory-items").scrollIntoViewIfNeeded();
      const from = await itemCard(page, name).locator(".inventory-drag").boundingBox();
      const to = await itemCard(page, over).locator("h3").boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 6 });
      await inventoryCard(page).locator(".is-drop-target", { hasText: over }).waitFor();
    };
    const before = await order();
    await drag("Um", "Três");
    // Um segundo dedo solta, cancela e se move: nada disso encerra nem desvia o arraste.
    const other = await itemCard(page, "Dois").locator("h3").boundingBox();
    await page.evaluate(([x, y]) => {
      for (const type of ["pointermove", "pointercancel", "pointerup"]) window.dispatchEvent(new PointerEvent(type, { pointerId: 999, clientX: x, clientY: y, bubbles: true }));
    }, [other.x + 60, other.y + other.height / 2]);
    assert.equal(await inventoryCard(page).locator(".is-dragging", { hasText: "Um" }).count(), 1, "o outro ponteiro encerrou o arraste");
    assert.equal(await inventoryCard(page).locator(".is-drop-target", { hasText: "Três" }).count(), 1, "o outro ponteiro mudou o alvo");
    assert.equal(sent, 0);
    await page.mouse.up();
    await status(page, "Um movido para a posição 3 de 3.");
    assert.equal(sent, 1);

    const moved = await order();
    assert.notDeepEqual(moved, before);
    await drag("Dois", "Um");
    await selectSheet(page, "ficc-Destino");
    await itemCard(page, "Alheio").waitFor();
    await page.mouse.up();
    await page.waitForTimeout(800);
    page.off("request", count);
    assert.equal(sent, 1, "soltar depois da troca reordenou a ficha anterior");
    assert.deepEqual(await order(), moved);
    assert.deepEqual(await shownOrder(page), ["Alheio"]);
  });

  await check("INV-02: nos Recursos a aquisição conclui sem desconto", async () => {
    const solo = await sheet("vampire-v5", "jogador", "ficc-Solo");
    await insert(solo.id, [{ name: "Único", acquired: true }, { name: "Outro", acquired: false, sort_order: 1 }]);
    await openArea(page, campaign.id, "Inventário", "ficc-Solo");
    await inventoryCard(page).getByText("1 adquirido · 1 pendente.", { exact: true }).waitFor();
    await insert(lia.id, [{ name: "Carro", category: "vehicle", resource_cost: 3, acquired: false, sort_order: 9 }]);
    const before = await sheetValues(lia.id);
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await itemCard(page, "Carro").getByText("Pendente").waitFor();
    assert.equal(await itemCard(page, "Carro").getByLabel(/Valor pago/).count(), 0);
    await itemCard(page, "Carro").getByRole("button", { name: "Concluir aquisição de Carro" }).click();
    await status(page, "Carro adquirido.");
    await itemCard(page, "Carro").getByText("· Adquirido").waitFor();
    assert.equal((await inventoryOf(lia.id)).find((item) => item.name === "Carro").acquired, true);
    assert.deepEqual(await sheetValues(lia.id), before);
  });

  await check("INV-02: dinheiro contado, saldo insuficiente recusado e pagamento atômico", async () => {
    await insert(bruto.id, [{ name: "Mula", category: "mount", acquired: false }]);
    await openArea(page, campaign.id, "Inventário", "ficc-Bruto");
    await inventoryCard(page).getByText("Saldo da ficha: 100 em Prata.").waitFor();
    await itemCard(page, "Mula").getByLabel("Valor pago em Prata por Mula").fill("101");
    await itemCard(page, "Mula").getByRole("button", { name: "Concluir aquisição de Mula" }).click();
    await status(page, "Saldo insuficiente em Prata");
    assert.equal((await sheetValues(bruto.id)).prata, 100);
    assert.equal((await inventoryOf(bruto.id))[0].acquired, false);
    await itemCard(page, "Mula").getByText("Pendente").waitFor();
    await itemCard(page, "Mula").getByLabel("Valor pago em Prata por Mula").fill("40");
    await itemCard(page, "Mula").getByRole("button", { name: "Concluir aquisição de Mula" }).click();
    await status(page, "Mula adquirido por 40 em Prata.");
    await inventoryCard(page).getByText("Saldo da ficha: 60 em Prata.").waitFor();
    await itemCard(page, "Mula").getByText("· Adquirido").waitFor();
    assert.equal((await sheetValues(bruto.id)).prata, 60);
    assert.equal((await inventoryOf(bruto.id))[0].acquired, true);
    const events = await rows(`character_sheet_events?sheet_id=eq.${bruto.id}&kind=eq.purchase&select=field_id,delta,value_before,value_after,actor_id`);
    assert.deepEqual(events, [{ field_id: "prata", delta: -40, value_before: 100, value_after: 60, actor_id: jogador.id }]);
    await shot(page, "aquisicao");
    await page.locator("nav button", { hasText: "Experiência" }).first().click();
    const resources = page.locator('section[aria-labelledby="resources-title"]');
    await resources.locator("summary", { hasText: "Últimos ajustes (1)" }).click();
    await resources.getByText("Prata: 100 → 60 · Compra: Mula").waitFor();
    assert.equal((await resources.innerText()).includes("prata:"), false, "o histórico não mostra o id do campo");
    if (shots) await resources.screenshot({ path: join(shots, "compra-no-historico.png") });
  });

  await check("INV-02: Shadowlords e O Um Anel pagam em moedas e tesouro nos modelos base", async () => {
    const sombra = await sheet("shadowlords", "jogador", "ficc-Sombra", { moedas: 50 });
    const hero = await world.must(jogador.token, "rpc/create_one_ring_sheet", { method: "POST", body: { p_campaign_id: campaign.id, p_template_id: models["one-ring"], p_name: "ficc-Anel", p_values: evaluateOneRing({ ...ringInput(), nome: "ficc-Anel" }).values } });
    for (const [target, field] of [[sombra, "moedas"], [hero, "tesouro"]]) {
      const before = (await sheetValues(target.id))[field];
      assert.ok(before >= 7, `${field} inicial ${before}`);
      const [item] = await insert(target.id, [{ name: "Compra", acquired: false }]);
      const call = (amount, operation) => world.rest(jogador.token, "rpc/acquire_character_item", { method: "POST", body: { p_item_id: item.id, p_expected_version: item.version, p_amount: amount, p_operation_id: operation } });
      assert.equal((await call(before + 1, crypto.randomUUID())).status >= 400, true);
      assert.equal((await sheetValues(target.id))[field], before);
      const operation = crypto.randomUUID();
      const paid = await call(7, operation);
      assert.equal(paid.status, 200, JSON.stringify(paid.body));
      assert.equal((await call(7, operation)).body.replayed, true);
      assert.equal((await sheetValues(target.id))[field], before - 7);
    }
  });

  await check("INV-02: a lista envia itens pendentes e o clique duplo não duplica", async () => {
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    const lists = page.locator("article.generation-card").filter({ has: page.getByRole("heading", { name: "Planejamento de aquisições" }) });
    await lists.getByLabel("Nova lista").fill("Feira");
    await lists.getByRole("button", { name: "Criar lista" }).click();
    for (const [id, quantity] of [["pistola", "2"], ["destrier", "1"]]) {
      await lists.getByLabel("Item do arsenal").selectOption(id);
      await lists.getByLabel("Quantidade").fill(quantity);
      await lists.getByRole("button", { name: "Adicionar à lista" }).click();
      await lists.locator("li", { hasText: catalog.find((item) => item.id === id).name }).waitFor();
    }
    await lists.getByRole("button", { name: "Enviar ao inventário como pendentes" }).dblclick();
    await status(page, "ao inventário como pendentes.");
    await itemCard(page, catalog.find((item) => item.id === "destrier").name).waitFor();
    await page.waitForTimeout(800);
    const expected = ["pistola", "destrier"].map((id) => catalog.find((item) => item.id === id));
    const saved = (await inventoryOf(lia.id)).filter((item) => expected.some((entry) => entry.name === item.name));
    assert.deepEqual(saved.map((item) => [item.name, item.category, item.quantity, item.resource_cost, item.acquired]),
      expected.map((entry, index) => [entry.name, entry.category, index ? 1 : 2, entry.resource_cost, false]));
    assert.equal(await lists.locator("li", { hasText: "enviado ao inventário" }).count(), 2);
    // O rótulo fica acima do seletor e o botão se afasta do texto da linha.
    const gaps = await lists.evaluate((card) => {
      const select = card.querySelector("select");
      const text = document.createRange();
      text.selectNodeContents(select.closest("label").firstChild);
      const button = card.querySelector("li button");
      const before = document.createRange();
      before.setStart(button.parentNode, 0);
      before.setEndBefore(button);
      const last = [...before.getClientRects()].at(-1);
      const box = button.getBoundingClientRect();
      return { label: select.getBoundingClientRect().top - text.getBoundingClientRect().bottom, button: box.top >= last.bottom ? Infinity : box.left - last.right };
    });
    assert.ok(gaps.label >= 4 && gaps.button >= 8, `folgas na lista de compras: ${JSON.stringify(gaps)}`);
    assert.equal(await lists.getByRole("button", { name: "Enviar ao inventário como pendentes" }).isDisabled(), true);
  });

  await check("INV-02: resposta perdida no envio da lista não vira \"nada entrou\"", async () => {
    const perdida = await sheet("vampire-v5", "jogador", "ficc-Perdida");
    await openArea(page, campaign.id, "Inventário", "ficc-Perdida");
    const lists = page.locator("article.generation-card").filter({ has: page.getByRole("heading", { name: "Planejamento de aquisições" }) });
    await lists.getByLabel("Nova lista").fill("Sem resposta");
    await lists.getByRole("button", { name: "Criar lista" }).click();
    await lists.getByLabel("Item do arsenal").selectOption("faca");
    await lists.getByRole("button", { name: "Adicionar à lista" }).click();
    const knife = catalog.find((item) => item.id === "faca").name;
    await lists.locator("li", { hasText: knife }).waitFor();
    const rpc = /\/rpc\/send_shopping_list_to_inventory/;
    // O banco grava e a resposta se perde no caminho.
    await page.route(rpc, async (route) => { await route.fetch(); await route.abort(); });
    await lists.getByRole("button", { name: "Enviar ao inventário como pendentes" }).click();
    await status(page, "O envio não foi confirmado");
    assert.equal((await inventoryOf(perdida.id)).length, 1);
    await itemCard(page, knife).waitFor();
    await lists.locator("li", { hasText: "enviado ao inventário" }).waitFor();
    assert.equal(await page.getByText("Nada foi incluído").count(), 0);
    await page.unroute(rpc);
  });

  // Regras de filtro escritas de novo aqui, para conferir a tela contra o JSON.
  const damageKind = (item) => item.damage_bonus === null ? "narrative"
    : ["pistola", "revolver", "submetralhadora", "rifle", "espingarda"].includes(item.id) ? "ballistic"
      : ["faca", "espada", "machete", "machado", "arco", "gladio-cerimonial"].includes(item.id) ? "cutting"
        : item.id === "gas" ? "incapacitating" : "blunt";

  await check("INV-04: os 65 registros e cada filtro conferem com o JSON", async () => {
    assert.equal(catalog.length, 65);
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    const arsenal = page.locator("details", { has: page.locator("summary", { hasText: "Arsenal de referência" }) });
    await arsenal.locator("summary").first().click();
    const names = () => arsenal.locator(".inventory-item h3").allTextContents();
    const expect = async (predicate, label) => {
      const expected = catalog.filter(predicate).map((item) => item.name);
      await page.waitForFunction((count) => [...document.querySelectorAll("details")].find((node) => node.querySelector("summary")?.textContent?.includes("Arsenal"))?.querySelectorAll(".inventory-item").length === count, expected.length);
      assert.deepEqual(await names(), expected, label);
    };
    await expect(() => true, "todos");
    for (const query of ["pist", "ANIMAL", "cavalo", "zzzz"]) {
      await arsenal.getByLabel("Buscar no arsenal").fill(query);
      const low = query.toLocaleLowerCase("pt-BR");
      await expect((item) => `${item.name} ${item.notes} ${item.category}`.toLocaleLowerCase("pt-BR").includes(low), `busca ${query}`);
    }
    await arsenal.getByLabel("Buscar no arsenal").fill("");
    for (const category of ["weapon", "armor", "equipment", "clothing", "dwelling", "vehicle", "mount", "animal"]) {
      await arsenal.getByLabel("Categoria").selectOption(category);
      await expect((item) => item.category === category, category);
    }
    await arsenal.getByLabel("Categoria").selectOption("all");
    for (const era of ["antiga", "medieval", "revolucao-industrial", "moderna"]) {
      await arsenal.getByLabel("Era").selectOption(era);
      await expect((item) => item.eras.includes(era) || (!item.eras.length && era === "moderna"), era);
    }
    await arsenal.getByLabel("Era").selectOption("all");
    for (const kind of ["ballistic", "cutting", "blunt", "incapacitating", "narrative"]) {
      await arsenal.getByLabel("Tipo de dano").selectOption(kind);
      await expect((item) => damageKind(item) === kind, kind);
    }
    await arsenal.getByLabel("Tipo de dano").selectOption("all");
    for (let max = 0; max <= 10; max += 1) {
      await arsenal.getByLabel("Custo máximo em Recursos").fill(String(max));
      await expect((item) => item.resource_cost <= max, `Recursos ${max}`);
    }
    const compare = arsenal.getByLabel("Comparar item de referência");
    await compare.nth(0).check();
    await compare.nth(1).check();
    assert.equal(await compare.nth(2).isDisabled(), true, "a comparação para em dois");
    assert.equal(await arsenal.locator(".inventory-comparison > div").count(), 2);
    await compare.nth(0).uncheck();
    assert.equal(await compare.nth(2).isDisabled(), false);
    await compare.nth(1).uncheck();
  });

  const dog = catalog.find((item) => item.id === "mastim-molosso");
  const profile = Object.fromEntries(Object.entries(dog.animal_profile).filter(([key]) => key !== "price_label"));

  await check("INV-04 e 05: a aquisição preparada chega ao banco com os números do catálogo", async () => {
    const arsenal = page.locator("details", { has: page.locator("summary", { hasText: "Arsenal de referência" }) });
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await arsenal.locator("summary").first().click();
    await arsenal.getByLabel("Buscar no arsenal").fill(dog.name);
    await arsenal.getByRole("button", { name: "Preparar aquisição" }).first().click();
    await status(page, "Aquisição preparada.");
    await form(page).getByText("Perfil incluído:").waitFor();
    await form(page).getByRole("button", { name: "Salvar item" }).click();
    await itemCard(page, dog.name).waitFor();
    const saved = (await inventoryOf(lia.id)).find((item) => item.name === dog.name);
    assert.deepEqual([saved.category, saved.resource_cost, saved.damage_bonus, saved.protection, saved.acquired], [dog.category, dog.resource_cost, dog.damage_bonus ?? 0, dog.protection, false]);
    assert.deepEqual(saved.companion, profile);
    assert.ok(saved.notes.includes(dog.animal_profile.price_label) && !saved.notes.includes("{"), saved.notes);
  });

  await check("INV-05: vitalidade, edição, conversão das notas e impressão", async () => {
    const old = `Corvo do refúgio.\n${JSON.stringify({ species: "Ave", strength: 1, dexterity: 3, stamina: 1, health: 3, speed: "Voo", attack: "Bico", traits: ["Atento"] }, null, 2)}\nFonte: caderno`;
    await insert(lia.id, [{ name: "Corvo", category: "animal", notes: old, sort_order: 20 }]);
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    const card = itemCard(page, dog.name);
    await card.getByRole("button", { name: "Sofrer 1 de dano" }).click();
    await status(page, `Vitalidade de ${dog.name}: 5 de 6.`);
    await card.getByText("5 de 6", { exact: true }).waitFor();
    await card.getByRole("button", { name: "Sofrer 1 de dano" }).click();
    await status(page, `Vitalidade de ${dog.name}: 4 de 6.`);
    assert.equal((await inventoryOf(lia.id)).find((item) => item.name === dog.name).companion.damage_taken, 2);
    await card.getByRole("button", { name: "Curar 1" }).click();
    await status(page, `Vitalidade de ${dog.name}: 5 de 6.`);

    await card.getByRole("button", { name: `Editar perfil de ${dog.name}` }).click();
    await card.getByLabel("Ataque").fill("Mordida +3 agravado");
    await card.getByLabel("Traços, um por linha").fill("Guarda\nCombate\nFiel <b>");
    await card.getByRole("button", { name: "Salvar perfil" }).click();
    await status(page, `Perfil de ${dog.name} salvo.`);
    const edited = (await inventoryOf(lia.id)).find((item) => item.name === dog.name).companion;
    assert.deepEqual(edited, { ...profile, damage_taken: 1, attack: "Mordida +3 agravado", traits: ["Guarda", "Combate", "Fiel <b>"] });
    await card.getByRole("button", { name: `Editar perfil de ${dog.name}` }).click();
    await card.getByRole("spinbutton", { name: "Vitalidade" }).fill("0");
    await card.getByRole("button", { name: "Salvar perfil" }).click();
    await card.getByRole("alert").getByText("o dano sofrido passa da vitalidade").waitFor();
    await card.getByRole("button", { name: "Cancelar" }).click();

    await itemCard(page, "Corvo").getByRole("button", { name: "Converter perfil das notas" }).click();
    await status(page, "Perfil das notas de Corvo convertido.");
    const raven = (await inventoryOf(lia.id)).find((item) => item.name === "Corvo");
    assert.equal(raven.notes, "Corvo do refúgio.\nFonte: caderno");
    assert.equal(raven.companion.species, "Ave");
    await itemCard(page, "Corvo").getByRole("button", { name: "Converter perfil das notas" }).waitFor({ state: "detached" });
    await shot(page, "companheiro");

    const [print] = await Promise.all([page.context().waitForEvent("page"), card.getByRole("button", { name: `Imprimir ${dog.name}` }).click()]);
    await print.waitForLoadState();
    await print.getByRole("heading", { name: dog.name }).waitFor();
    const text = await print.locator("body").innerText();
    for (const part of ["Canino", "Mordida +3 agravado", "Fiel <b>", "ficc-Lia"]) assert.ok(text.includes(part), part);
    assert.equal((text.match(/☒/g) ?? []).length, 1);
    assert.equal((text.match(/☐/g) ?? []).length, 5);
    await shot(print, "companheiro-impressao");
    await print.close();
  });

  await check("INV-05: o rascunho não sobrescreve outra versão e só some depois de gravar", async () => {
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    const card = itemCard(page, dog.name);
    const saved = async () => (await inventoryOf(lia.id)).find((item) => item.name === dog.name).companion;
    const toggle = card.getByRole("button", { name: `Editar perfil de ${dog.name}` });
    const submit = card.getByRole("button", { name: "Salvar perfil" });
    const start = await saved();

    await toggle.click();
    await card.getByLabel("Ataque").fill("Rascunho antigo");
    await card.getByRole("button", { name: "Sofrer 1 de dano" }).click();
    await status(page, `Vitalidade de ${dog.name}: 4 de 6.`);
    await card.getByText("4 de 6", { exact: true }).waitFor();
    await card.getByRole("alert").getByText("O item mudou depois que a edição começou").waitFor();
    assert.equal(await submit.isDisabled(), true);
    await card.getByLabel("Ataque").press("Enter");
    await page.waitForTimeout(800);
    assert.deepEqual(await saved(), { ...start, damage_taken: start.damage_taken + 1 });
    await card.getByRole("button", { name: "Cancelar" }).click();

    await toggle.click();
    await card.getByLabel("Ataque").fill("Presa firme");
    const rows_ = /\/rest\/v1\/character_inventory/;
    await page.route(rows_, (route) => route.request().method() === "PATCH" ? route.abort() : route.continue());
    await submit.click();
    await status(page, "Conflito ou acesso recusado");
    assert.equal(await card.getByLabel("Ataque").inputValue(), "Presa firme", "o rascunho sumiu numa gravação que falhou");
    await page.unroute(rows_);
    await submit.click();
    await status(page, `Perfil de ${dog.name} salvo.`);
    await submit.waitFor({ state: "detached" });
    assert.equal((await saved()).attack, "Presa firme");
    // O check seguinte espera o dano e o ataque de antes.
    const row = (await inventoryOf(lia.id)).find((item) => item.name === dog.name);
    await world.must(dono.token, `character_inventory?id=eq.${row.id}`, { method: "PATCH", body: { companion: start } });
  });

  await check("INV-05: cópia no cofre, arquivo e restauração preservam o perfil", async () => {
    const owner = await ownerPage();
    await openArea(owner, campaign.id, "Cofre local");
    await owner.getByRole("region", { name: "Fichas visíveis nesta campanha" }).getByRole("listitem").filter({ hasText: "ficc-Lia" }).getByRole("button", { name: "Copiar para cofre local" }).click();
    await status(owner, "Cópia local de “ficc-Lia” salva.");
    const copy = owner.getByRole("region", { name: "Minhas cópias" }).getByRole("listitem").filter({ has: owner.locator("strong", { hasText: "ficc-Lia" }) });
    const [file] = await Promise.all([owner.waitForEvent("download"), copy.getByRole("button", { name: "Exportar JSON" }).click()]);
    const exported = JSON.parse(readFileSync(await file.path(), "utf8"));
    const before = (await inventoryOf(lia.id, "name,companion")).filter((item) => item.companion);
    assert.equal(before.length, 2);
    for (const item of before) assert.deepEqual(exported.inventory.find((entry) => entry.name === item.name).companion, item.companion, item.name);
    const [universal] = await Promise.all([owner.waitForEvent("download"), owner.getByRole("button", { name: "Exportar cofre no formato universal" }).click()]);
    const vault = JSON.parse(readFileSync(await universal.path(), "utf8"));
    assert.deepEqual(vault.documents[0].inventory.find((entry) => entry.name === "Corvo").data.companion, before.find((item) => item.name === "Corvo").companion);
    // O modelo V5 base exige retrato na restauração.
    const photo = copy.locator('input[type="file"]');
    if (await photo.count()) {
      await photo.setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: await owner.screenshot({ clip: { x: 0, y: 0, width: 400, height: 400 } }) });
      await copy.getByRole("button", { name: "Confirmar enquadramento" }).click();
    }
    await copy.locator('button:not([disabled])', { hasText: "Restaurar cópia na campanha" }).waitFor();
    await copy.getByRole("button", { name: "Restaurar cópia na campanha" }).click();
    await owner.getByRole("status").filter({ hasText: /Nova ficha restaurada|foi criada|recusada/ }).waitFor();
    const sheets = await rows(`character_sheets?campaign_id=eq.${campaign.id}&name=eq.ficc-Lia&select=id`);
    assert.equal(sheets.length, 2, await owner.getByRole("status").allTextContents().then(String));
    const restored = sheets.find((entry) => entry.id !== lia.id);
    assert.deepEqual((await inventoryOf(restored.id, "name,companion")).filter((item) => item.companion), before);
    await rows(`character_sheets?id=eq.${restored.id}&select=id`);
    await world.must(dono.token, `character_sheets?id=eq.${restored.id}`, { method: "DELETE" });
  });

  await check("INV-06: a arma entra no ataque V5 e a armadura do alvo reduz só o superficial", async () => {
    await world.must(dono.token, `character_inventory?sheet_id=eq.${lia.id}`, { method: "DELETE" });
    await insert(lia.id, [{ name: "Espada", category: "weapon", damage_bonus: 3 }, { name: "Tocha", category: "weapon", damage_bonus: 3, damage_type: "aggravated" }]);
    await insert(alvo.id, [{ name: "Colete do alvo", category: "armor", protection: 2 }]);
    const owner = await ownerPage();
    await openArea(owner, campaign.id, "Inventário", "ficc-Alvo");
    await itemCard(owner, "Colete do alvo").getByRole("button", { name: "Equipar", exact: true }).click();
    await status(owner, "Equipamento atualizado.");

    for (const [weapon, kind, label] of [["Espada", "superficial", "Superficial"], ["Tocha", "aggravated", "Agravado"]]) {
      await openArea(owner, campaign.id, "Inventário", "ficc-Lia");
      await itemCard(owner, weapon).getByRole("button", { name: "Equipar", exact: true }).click();
      await itemCard(owner, weapon).getByRole("button", { name: "Desequipar" }).waitFor();
      await world.must(dono.token, `character_sheets?id=eq.${alvo.id}`, { method: "PATCH", body: { values: { ...(await sheetValues(alvo.id)), saude_superficial: 0, saude_agravada: 0 } } });

      await owner.locator("nav button", { hasText: "Ações V5" }).click();
      await selectSheet(owner, "ficc-Lia");
      await owner.getByLabel("Ataque: somar dano da arma equipada").check();
      await owner.getByLabel("Pool manual").fill("6");
      await owner.getByLabel("Dificuldade").fill("2");
      // Os dados são do servidor: rola até haver um ataque com sucesso.
      const result = owner.locator("li", { has: owner.getByText("Dano causado:") }).first();
      let damage;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const [response] = await Promise.all([owner.waitForResponse((item) => item.url().endsWith("/attack") && item.request().method() === "POST"), owner.getByRole("button", { name: "Rolar pool manual" }).click()]);
        const body = await response.json();
        assert.equal(response.status(), 200, JSON.stringify(body));
        await owner.getByRole("dialog", { name: "Rolagem de dados" }).getByRole("button", { name: "Fechar" }).click();
        await owner.getByRole("dialog", { name: "Rolagem de dados" }).waitFor({ state: "hidden" });
        if (body.attack?.damage > 0 && body.attack.weapon?.name === weapon) { damage = body.attack; break; }
        await owner.getByRole("button", { name: "Rolar pool manual" }).and(owner.locator(":enabled")).waitFor();
      }
      assert.ok(damage, "nenhum ataque com sucesso em 12 rolagens");
      assert.equal(damage.weapon_bonus, 3);
      assert.equal(damage.damage_type, kind);
      assert.equal(damage.damage, damage.margin + 3);
      await result.getByText(`Dano causado: ${damage.damage} ${label}`).waitFor();
      await result.getByText(`${weapon} +3`).waitFor();
      await result.getByLabel("Alvo do ataque").selectOption({ label: "ficc-Alvo" });
      await result.getByLabel("Armadura do alvo absorve dano superficial").check();
      await result.getByLabel(/Dano físico/).uncheck();
      await result.getByRole("button", { name: /^Aplicar / }).click();
      await status(owner, "ficc-Alvo · Trilha");
      const values = await sheetValues(alvo.id);
      // Saúde do alvo: Vigor 5 + 3 = 8 caixas; o excedente converte superficial em agravado.
      let superficial = 0; let aggravated = 0;
      const incoming = kind === "superficial" ? Math.max(0, damage.damage - 2) : damage.damage;
      for (let point = 0; point < incoming; point += 1) {
        if (superficial + aggravated < 8) { if (kind === "superficial") superficial += 1; else aggravated += 1; } else if (superficial > 0) { superficial -= 1; aggravated += 1; }
      }
      assert.deepEqual([values.saude_superficial, values.saude_agravada], [superficial, aggravated], `${weapon}: dano ${damage.damage}`);
      console.log(`    ${weapon}: dano ${damage.damage} ${kind}, alvo ${superficial} superficial e ${aggravated} agravado`);
    }
  });

  await check("INV-07: favoritos por conta e listas com totais na tela", async () => {
    const knife = catalog.find((item) => item.id === "faca").name;
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    const arsenal = page.locator("details", { has: page.locator("summary", { hasText: "Arsenal de referência" }) });
    await arsenal.locator("summary").first().click();
    await arsenal.getByRole("button", { name: `☆ Favoritar ${knife}` }).click();
    await arsenal.getByRole("button", { name: `★ Remover ${knife} dos favoritos` }).waitFor();
    await page.reload({ waitUntil: "networkidle" });
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await arsenal.locator("summary").first().click();
    await arsenal.getByLabel("Somente favoritos (1)").check();
    assert.deepEqual(await arsenal.locator(".inventory-item h3").allTextContents(), [knife]);
    const lists = page.locator("article.generation-card").filter({ has: page.getByRole("heading", { name: "Planejamento de aquisições" }) });
    const cost = (id) => catalog.find((item) => item.id === id).resource_cost;
    await lists.getByText(`custo total ${cost("pistola") * 2 + cost("destrier")} em Recursos`).waitFor();
    const owner = await ownerPage();
    await openArea(owner, campaign.id, "Inventário", "ficc-Lia");
    const ownerArsenal = owner.locator("details", { has: owner.locator("summary", { hasText: "Arsenal de referência" }) });
    await ownerArsenal.locator("summary").first().click();
    await ownerArsenal.getByLabel("Somente favoritos (0)").waitFor();
    const ownerLists = owner.locator("article.generation-card").filter({ has: owner.getByRole("heading", { name: "Planejamento de aquisições" }) });
    assert.equal(await ownerLists.getByLabel("Lista", { exact: true }).count(), 0, "lista privada não aparece para quem mestra");
    await lists.getByLabel("Compartilhar com o narrador").click();
    await status(page, "Lista compartilhada com o narrador.");
    await openArea(owner, campaign.id, "Inventário", "ficc-Lia");
    await ownerLists.getByText(`custo total ${cost("pistola") * 2 + cost("destrier")} em Recursos`).waitFor();
    assert.equal(await ownerLists.getByRole("button", { name: /^(Remover|Excluir lista|Enviar ao inventário|Adicionar à lista)/ }).count(), 0, "quem mestra não edita a lista alheia");
    await shot(owner, "lista-narrador");
  });

  await check("INV-07: matriz dono, narrador, outro jogador e convidado no PostgREST", async () => {
    const [shared] = await rows(`character_shopping_lists?sheet_id=eq.${lia.id}&select=id,version,name`);
    const [hidden] = await world.must(jogador.token, "character_shopping_lists", { method: "POST", body: { sheet_id: lia.id, campaign_id: campaign.id, name: "Segredo" } });
    await world.must(jogador.token, "character_shopping_list_items", { method: "POST", body: { list_id: hidden.id, campaign_id: campaign.id, name: "Carta" } });
    const snapshot = async () => ({
      inventory: await rows(`character_inventory?sheet_id=eq.${lia.id}&select=name,quantity,version&order=name`),
      lists: await world.must(jogador.token, `character_shopping_lists?sheet_id=eq.${lia.id}&select=name,shared_with_master,version&order=name`),
      items: await world.must(jogador.token, `character_shopping_list_items?list_id=in.(${shared.id},${hidden.id})&select=name,quantity&order=name`),
      favorites: await world.must(jogador.token, `character_catalog_favorites?sheet_id=eq.${lia.id}&select=catalog_item_id`),
    });
    const before = await snapshot();
    assert.deepEqual(before.favorites, [{ catalog_item_id: "faca" }]);
    const read = async (account, path) => {
      const result = await world.rest(account.token, path);
      return result.status >= 400 ? 0 : result.body.length;
    };
    const reads = async (account) => [
      await read(account, `character_inventory?sheet_id=eq.${lia.id}&select=id`),
      await read(account, `character_shopping_lists?id=eq.${shared.id}&select=id`),
      await read(account, `character_shopping_lists?id=eq.${hidden.id}&select=id`),
      await read(account, `character_shopping_list_items?list_id=eq.${shared.id}&select=id`),
      await read(account, `character_shopping_list_items?list_id=eq.${hidden.id}&select=id`),
      await read(account, `character_shopping_list_totals?sheet_id=eq.${lia.id}&select=list_id`),
      await read(account, `character_catalog_favorites?sheet_id=eq.${lia.id}&select=catalog_item_id`),
    ];
    const count = before.inventory.length;
    assert.ok(count > 0);
    assert.deepEqual(await reads(jogador), [count, 1, 1, 2, 1, 2, 1], "dono da ficha");
    assert.deepEqual(await reads(dono), [count, 1, 0, 2, 0, 1, 0], "narrador lê o inventário e só a lista compartilhada");
    for (const account of [outro, convidado, fora]) assert.deepEqual(await reads(account), [0, 0, 0, 0, 0, 0, 0], account.email);

    // Escrita: o narrador não toca nas listas; jogador alheio, convidado e conta de fora não escrevem nada.
    const writes = (account) => [
      ["criar lista", "character_shopping_lists", "POST", { sheet_id: lia.id, campaign_id: campaign.id, name: "Invasora" }],
      ["renomear lista", `character_shopping_lists?id=eq.${shared.id}`, "PATCH", { name: "Trocada" }],
      ["excluir lista", `character_shopping_lists?id=eq.${shared.id}`, "DELETE"],
      ["item na lista", "character_shopping_list_items", "POST", { list_id: shared.id, campaign_id: campaign.id, name: "Intruso" }],
      ["editar item da lista", `character_shopping_list_items?list_id=eq.${shared.id}`, "PATCH", { quantity: 50 }],
      ["apagar item da lista", `character_shopping_list_items?list_id=eq.${shared.id}`, "DELETE"],
      ["enviar lista", "rpc/send_shopping_list_to_inventory", "POST", { p_list_id: shared.id }],
      ["apagar favorito", `character_catalog_favorites?sheet_id=eq.${lia.id}`, "DELETE"],
      ["favoritar em nome do dono", "character_catalog_favorites", "POST", { user_id: jogador.id, sheet_id: lia.id, campaign_id: campaign.id, catalog_item_id: "corda" }],
      ...(account === dono ? [] : [
        ["criar item", "character_inventory", "POST", { sheet_id: lia.id, campaign_id: campaign.id, name: "Plantado", category: "equipment" }],
        ["editar item", `character_inventory?sheet_id=eq.${lia.id}`, "PATCH", { quantity: 99 }],
        ["excluir item", `character_inventory?sheet_id=eq.${lia.id}`, "DELETE"],
        ["reordenar", "rpc/reorder_character_inventory", "POST", { p_sheet_id: lia.id, p_items: [] }],
      ]),
    ];
    for (const account of [dono, outro, convidado, fora]) {
      for (const [label, path, method, body] of writes(account)) {
        await world.rest(account.token, path, { method, body });
        assert.deepEqual(await snapshot(), before, `${account.email}: ${label}`);
      }
    }
  });

  if (shots && !only) {
    await openArea(page, campaign.id, "Inventário", "ficc-Lia");
    await itemCard(page, "Espada").waitFor();
    await shot(page, "inventario-final");
  }
}

try {
  await main();
} catch (error) {
  results.push([false, "preparação", error.stack]);
} finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  const failures = await world.cleanup();
  if (failures.length) console.log("Limpeza incompleta:", failures);
}
for (const [passed, label, detail] of results) if (!passed) console.log(`FALHOU ${label}\n      ${detail}`);
console.log(`${results.filter(([passed]) => passed).length} de ${results.length} verificações passaram.`);
process.exitCode = results.length && results.every(([passed]) => passed) ? 0 : 1;
