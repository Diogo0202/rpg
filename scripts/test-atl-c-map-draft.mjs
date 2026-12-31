// SIS-08: o desenho não salvo do editor de mapas quando chega uma versão nova. Duas sessões
// reais do narrador e uma do jogador, login por e-mail, Next, API e Supabase local.
// Uso: as mesmas variáveis de test:fichas:api.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

import { createSheet, createTemplate, createWorld, environment } from "./lib/fichas-local.mjs";
import { loginWeb, startStack, webBase } from "./lib/atl-c-ui.mjs";

const config = environment();
const world = createWorld(config, "atlc-rasc");
const results = [];
let stack;
let campaign;
let narrator;
let other;
let sheetId;

const shot = async (page, name) => { if (process.env.ATL_SHOTS) await page.screenshot({ path: join(process.env.ATL_SHOTS, `${name}.png`) }); };

async function check(label, run) {
  try { await run(); results.push([true, label]); console.log(`ok   ${label}`); }
  catch (error) { results.push([false, label]); console.log(`FAIL ${label}\n      ${error.message.split("\n").slice(0, 8).join("\n      ")}`); }
}

const token = (role) => world.accounts[role].token;
const rpc = async (role, name, body) => {
  const result = await world.rest(token(role), `rpc/${name}`, { method: "POST", body });
  assert.ok(result.status < 300, `${name}: ${result.status} ${JSON.stringify(result.body)}`);
  return result.body;
};
const row = async (id) => (await world.must(token("dono"), `maps?id=eq.${id}&select=version,name,document,background_image_id`))[0];

const WALL = { id: "muro", type: "wall", material: "stone", thickness: 70, points: [[1000, 1000], [3000, 1000], [3000, 3000], [1000, 3000], [1000, 1000]] };
const DOOR = { id: "porta", type: "door", wall_id: "muro", at: 0.875, width: 400, style: "wooden", state: "closed" };

async function newMap(name, { structures = [], pins = [] } = {}) {
  const document = { version: 2, width: 10000, height: 7500, system_key: "one-ring", grid: { kind: "square", size: 250, visible: true }, background: "grass", structures, pins };
  const [map] = await world.must(token("dono"), "maps", { method: "POST", body: { campaign_id: campaign.id, name, system_key: "one-ring", created_by: world.accounts.dono.id, document, shared_with_players: true } });
  return map.id;
}

const panel = (page) => page.getByRole("region", { name: "Mapas", exact: true });
const nav = (page, label) => page.locator("nav button", { hasText: new RegExp(`^${label}`) }).click();
const banner = (page) => page.getByRole("region", { name: "O mapa mudou em outra sessão" });
const stage = (page, name) => page.getByRole("img", { name: `Mapa ${name}, visto de cima` });
const counts = (page, structures, pins = 0) => page.getByText(`${structures} estruturas · ${pins} pins`).waitFor();
const tool = (page, name) => page.getByRole("toolbar", { name: "Ferramentas do mapa" }).getByRole("button", { name, exact: true }).click();
const save = (page) => page.getByRole("button", { name: "Salvar mapa" });
const refresh = (page) => panel(page).getByRole("button", { name: "Atualizar", exact: true }).click();

async function open(page, name) {
  await panel(page).getByRole("combobox", { name: "Mapa", exact: true }).selectOption({ label: `${name} · compartilhado` });
  await stage(page, name).waitFor();
}

/** Ponto do palco em coordenadas do mapa. */
async function at(page, name, x, y) {
  await stage(page, name).scrollIntoViewIfNeeded();
  return stage(page, name).evaluate((svg, [px, py]) => {
    const point = new DOMPoint(px, py).matrixTransform(svg.getScreenCTM());
    return [point.x, point.y];
  }, [x, y]);
}

async function drawHouse(page, name, x = 4000, y = 4000) {
  await tool(page, "Casa");
  const from = await at(page, name, x, y);
  const to = await at(page, name, x + 1500, y + 1500);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

async function addProp(page, name, x = 7000, y = 2000) {
  await tool(page, "Objeto");
  await page.mouse.click(...await at(page, name, x, y));
}

async function saved(page) {
  await save(page).click();
  await page.getByText(/^Mapa salvo/).waitFor();
}

/** Os dois narradores abrem o mapa novo na mesma versão. */
async function both(name, content) {
  const id = await newMap(name, content);
  for (const page of [narrator, other]) { await refresh(page); await open(page, name); }
  return id;
}

async function main() {
  await world.createAccounts(["dono", "jogador"]);
  campaign = await world.createCampaign("mesa", "dono", { jogador: "player" });
  const template = await createTemplate(world, campaign.id, { name: "ficha" });
  sheetId = (await createSheet(world, campaign.id, template.id, { owner: "jogador", name: "jogador" })).id;
  await newMap("inicial");

  stack = await startStack(config, { apiEnv: { SUPABASE_SERVICE_ROLE_KEY: config.service } });
  const errors = [];
  narrator = await loginWeb(stack.browser, config, world.accounts.dono);
  other = await loginWeb(stack.browser, config, world.accounts.dono);
  for (const page of [narrator, other]) {
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle", timeout: 90000 });
    await nav(page, "Mapas");
    await panel(page).waitFor();
  }

  await check("sem mudança local, a versão nova entra sozinha", async () => {
    await both("limpo");
    await addProp(other, "limpo");
    await saved(other);
    await refresh(narrator);
    await counts(narrator, 1);
    assert.equal(await banner(narrator).count(), 0);
  });

  await check("com desenho não salvo, a versão nova não apaga nada e a tela pergunta", async () => {
    const id = await both("disputa");
    await drawHouse(narrator, "disputa");
    await counts(narrator, 2);
    await addProp(other, "disputa");
    await saved(other);
    await refresh(narrator);
    await stage(narrator, "disputa").waitFor();
    await narrator.waitForTimeout(1500);
    const shown = await narrator.getByText(/\d+ estruturas · \d+ pins/).innerText();
    assert.equal(shown, "2 estruturas · 0 pins", "o desenho não salvo sumiu");
    await banner(narrator).waitFor();
    await banner(narrator).getByText("Na outra sessão: 1 estrutura criada.").waitFor();
    await banner(narrator).getByText("Carregar o mapa novo apaga do seu desenho: 2 estruturas criadas.", { exact: false }).waitFor();
    await banner(narrator).getByText("Continuar com o meu desenho: ao salvar, você desfaz da outra sessão: 1 estrutura criada.", { exact: false }).waitFor();
    assert.ok(await save(narrator).isDisabled(), "salvar antes da escolha");
    assert.equal((await row(id)).document.structures.length, 1);

    await banner(narrator).getByRole("button", { name: "Continuar com o meu desenho" }).click();
    await counts(narrator, 2);
    assert.equal((await row(id)).document.structures.length, 1, "a escolha não grava");
    await saved(narrator);
    assert.deepEqual((await row(id)).document.structures.map((item) => item.type), ["area", "wall"]);
  });

  await check("o aviso chega sozinho, sem clicar em Atualizar", async () => {
    await both("tempo-real");
    await drawHouse(narrator, "tempo-real");
    await addProp(other, "tempo-real");
    await saved(other);
    await banner(narrator).waitFor();
    await counts(narrator, 2);
  });

  await check("carregar o mapa novo descarta o desenho só depois da escolha", async () => {
    await both("carregar");
    await drawHouse(narrator, "carregar");
    await addProp(other, "carregar");
    await saved(other);
    await banner(narrator).getByRole("button", { name: "Carregar o mapa novo" }).click();
    await counts(narrator, 1);
    await banner(narrator).waitFor({ state: "detached" });
    assert.ok(await narrator.getByRole("button", { name: "Desfazer" }).isDisabled());
    assert.ok(await narrator.getByRole("button", { name: "Refazer" }).isDisabled());
  });

  await check("desfazer e refazer continuam depois de ficar com o meu desenho", async () => {
    const id = await both("historico");
    await drawHouse(narrator, "historico");
    await addProp(narrator, "historico", 2000, 2000);
    await counts(narrator, 3);
    await addProp(other, "historico");
    await saved(other);
    await banner(narrator).getByRole("button", { name: "Continuar com o meu desenho" }).click();
    await narrator.getByRole("button", { name: "Desfazer" }).click();
    await counts(narrator, 2);
    await narrator.getByRole("button", { name: "Refazer" }).click();
    await counts(narrator, 3);
    await saved(narrator);
    assert.equal((await row(id)).document.structures.length, 3);
  });

  await check("uma terceira versão depois da escolha pergunta de novo e nada é sobrescrito", async () => {
    const id = await both("terceira");
    await drawHouse(narrator, "terceira");
    await addProp(other, "terceira");
    await saved(other);
    await banner(narrator).getByRole("button", { name: "Continuar com o meu desenho" }).click();
    // Sem aviso em tempo real: a gravação precisa conferir a versão sozinha.
    await world.must(token("dono"), `maps?id=eq.${id}`, { method: "PATCH", body: { name: "terceira renomeada" } });
    await banner(narrator).waitFor();
    assert.ok(await save(narrator).isDisabled());
    assert.equal((await row(id)).document.structures.length, 1);
    await banner(narrator).getByRole("button", { name: "Continuar com o meu desenho" }).click();
    await saved(narrator);
    // O nome que este narrador não mexeu segue o da outra sessão.
    const final = await row(id);
    assert.equal(final.name, "terceira renomeada");
    assert.equal(final.document.structures.length, 2);
  });

  await check("fundo de imagem trocado em outra sessão: avisa e o fundo novo continua ao salvar", async () => {
    const id = await both("fundo");
    await drawHouse(narrator, "fundo");
    const imageId = randomUUID();
    await world.must("service", "campaign_images", { method: "POST", body: { id: imageId, campaign_id: campaign.id, title: "planta", origin: "upload", storage_path: `${campaign.id}/${imageId}.png`, mime: "image/png", bytes: 100, width: 10, height: 10, sha256: "a".repeat(64), author_id: world.accounts.dono.id } });
    await world.must(token("dono"), `maps?id=eq.${id}`, { method: "PATCH", body: { background_image_id: imageId } });
    await banner(narrator).getByText("Na outra sessão: imagem de fundo trocada.").waitFor();
    await banner(narrator).getByText("A imagem de fundo nova continua no mapa.", { exact: false }).waitFor();
    await counts(narrator, 2);
    await banner(narrator).getByRole("button", { name: "Continuar com o meu desenho" }).click();
    await saved(narrator);
    const final = await row(id);
    assert.equal(final.background_image_id, imageId);
    assert.equal(final.document.structures.length, 2);
  });

  const pin = (x, y) => ({ id: "pin-jogador", kind: "character", label: "jogador", x, y, gm_only: false, sheet_id: sheetId });

  await check("estado marcado na ficha em outra sessão aparece no pino e não dispara o aviso", async () => {
    const id = await both("estados", { pins: [pin(5000, 3000)] });
    await drawHouse(narrator, "estados", 1000, 1000);
    const before = (await row(id)).version;
    await world.must(token("dono"), `character_sheets?id=eq.${sheetId}`, { method: "PATCH", body: { effects: [{ id: "e1", label: "Envenenado", delta: -1 }] } });
    // A leitura dos estados roda a cada 15 s e quando a aba volta a ficar visível.
    await narrator.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await narrator.getByRole("list", { name: "Estados no mapa" }).getByText("Envenenado").waitFor();
    await narrator.waitForTimeout(1500);
    assert.equal(await banner(narrator).count(), 0, "estado de ficha não é mudança do mapa");
    assert.equal((await row(id)).version, before);
    await counts(narrator, 2, 1);
    await saved(narrator);
  });

  await check("jogador move o próprio pin: o narrador é avisado antes de sobrescrever", async () => {
    const id = await both("pins", { pins: [pin(1000, 1000)] });
    await drawHouse(narrator, "pins");
    await rpc("jogador", "move_own_pin", { p_map_id: id, p_pin_id: "pin-jogador", p_x: 2500, p_y: 1500 });
    await banner(narrator).getByText("Na outra sessão: 1 pin movido.").waitFor();
    await counts(narrator, 2, 1);
    await banner(narrator).getByRole("button", { name: "Carregar o mapa novo" }).click();
    await counts(narrator, 0, 1);
    assert.equal((await row(id)).document.pins[0].x, 2500);
  });

  await check("aprovar o pedido do jogador não apaga o desenho não salvo", async () => {
    const id = await both("pedido", { structures: [WALL, DOOR], pins: [pin(850, 2000)] });
    const object = await rpc("dono", "save_map_object", { p_map_id: id, p_element_id: "porta", p_config: { kind: "door", label: "porta", reach_cells: 1 } });
    await rpc("jogador", "request_map_action", { p_map_id: id, p_object_id: object.id, p_sheet_id: sheetId, p_action: "open", p_operation_id: randomUUID(), p_item_id: null, p_quantity: 1 });
    await drawHouse(narrator, "pedido");
    await counts(narrator, 4, 1);
    await narrator.getByRole("button", { name: "Atualizar pedidos" }).click();
    await narrator.getByRole("button", { name: "Aprovar" }).click();
    await banner(narrator).getByText("Na outra sessão: 1 estrutura alterada.").waitFor();
    await counts(narrator, 4, 1);
    assert.equal((await row(id)).document.structures.find((item) => item.id === "porta").state, "open");
  });

  await check("trocar de mapa e de área guarda o desenho, e recarregar a página pergunta", async () => {
    await both("guardado");
    await drawHouse(narrator, "guardado");
    await open(narrator, "inicial");
    await counts(narrator, 0);
    await open(narrator, "guardado");
    await counts(narrator, 2);
    await nav(narrator, "Mundo");
    await nav(narrator, "Mapas");
    await open(narrator, "guardado");
    await counts(narrator, 2);
    const asked = narrator.waitForEvent("dialog", { timeout: 5000 });
    const reload = narrator.evaluate(() => window.location.reload()).catch(() => {});
    const dialog = await asked;
    assert.equal(dialog.type(), "beforeunload");
    await dialog.dismiss();
    await reload;
    await counts(narrator, 2);
    await narrator.getByRole("button", { name: "Desfazer" }).click();
    await counts(narrator, 0);
    await narrator.getByRole("button", { name: "Refazer" }).click();
    await counts(narrator, 2);
  });

  await check("versão que chega enquanto a pessoa está em outra área pergunta na volta", async () => {
    await both("ausente");
    await drawHouse(narrator, "ausente");
    await nav(narrator, "Mundo");
    await addProp(other, "ausente");
    await saved(other);
    await nav(narrator, "Mapas");
    await open(narrator, "ausente");
    await banner(narrator).getByText("Na outra sessão: 1 estrutura criada.").waitFor();
    await counts(narrator, 2);
  });

  await check("o que se desenha enquanto a gravação está em andamento continua na tela", async () => {
    const id = await both("lento");
    await drawHouse(narrator, "lento");
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await narrator.route("**/rest/v1/maps?**", async (route) => {
      if (route.request().method() === "PATCH") await held;
      await route.continue();
    });
    await save(narrator).click();
    await narrator.getByRole("button", { name: "Salvando…" }).waitFor();
    await addProp(narrator, "lento", 2000, 2000);
    release();
    await narrator.getByText(/^Mapa salvo/).waitFor();
    await narrator.unroute("**/rest/v1/maps?**");
    await counts(narrator, 3);
    assert.equal((await row(id)).document.structures.length, 2);
    await narrator.waitForTimeout(1500);
    assert.equal(await banner(narrator).count(), 0, "a própria gravação não é outra sessão");
    await saved(narrator);
    assert.equal((await row(id)).document.structures.length, 3);
  });

  await check("mapa apagado em outra sessão: o desenho fica até a pessoa decidir", async () => {
    const id = await both("apagado");
    await drawHouse(narrator, "apagado");
    await world.must(token("dono"), `maps?id=eq.${id}`, { method: "DELETE" });
    await refresh(narrator);
    const gone = narrator.getByRole("region", { name: "Este mapa foi apagado em outra sessão" });
    await gone.waitFor();
    await counts(narrator, 2);
    await gone.getByRole("button", { name: "Salvar meu desenho como mapa novo" }).click();
    await narrator.getByText("Desenho salvo como mapa novo.").waitFor();
    await counts(narrator, 2);
    const copies = await world.must(token("dono"), `maps?campaign_id=eq.${campaign.id}&name=eq.apagado&select=id,document`);
    assert.equal(copies.length, 1);
    assert.notEqual(copies[0].id, id);
    assert.equal(copies[0].document.structures.length, 2);
  });

  await check("sem o aviso em tempo real, a gravação confere a versão, recusa e pergunta", async () => {
    // O canal abre e nunca fala com o servidor: nenhum aviso chega a esta aba.
    await narrator.routeWebSocket(/\/realtime\//, () => {});
    await narrator.reload({ waitUntil: "networkidle" });
    await nav(narrator, "Mapas");
    const id = await both("sem-aviso");
    await drawHouse(narrator, "sem-aviso");
    await addProp(other, "sem-aviso");
    await saved(other);
    await narrator.waitForTimeout(1500);
    assert.equal(await banner(narrator).count(), 0);
    await save(narrator).click();
    await banner(narrator).waitFor();
    await narrator.getByText("Nada foi gravado", { exact: false }).waitFor();
    await counts(narrator, 2);
    assert.deepEqual((await row(id)).document.structures.map((item) => item.type), ["prop"]);
    await shot(narrator, "mapa-mudou");
  });

  await check("nenhum erro de script nas telas", async () => assert.deepEqual(errors, []));
}

try { await main(); } catch (error) { results.push([false, "preparação"]); console.log(error.stack); }
finally {
  stack?.stop();
  await world.cleanup();
}
console.log(`${results.filter(([passed]) => passed).length}/${results.length}`);
process.exit(results.every(([passed]) => passed) ? 0 : 1);
