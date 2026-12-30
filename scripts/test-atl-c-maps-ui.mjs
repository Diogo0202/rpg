// SIS-08 na tela: corredor, cópia com pins entre campanhas, edição e pedido sem conexão no celular.
// Next e app do celular reais, login real e Supabase local.
// Uso: as mesmas variáveis de test:fichas:api. ATL_SHOTS grava capturas.
import assert from "node:assert/strict";
import { join } from "node:path";

import { createSheet, createTemplate, createWorld, environment } from "./lib/fichas-local.mjs";
import { loginMobile, loginWeb, startStack, webBase } from "./lib/atl-c-ui.mjs";
import { createEmptyDocument, houseStructures } from "../frontend/lib/map-document.ts";
import { rectanglePoints } from "../frontend/lib/map-geometry.ts";

const config = environment();
const world = createWorld(config, "atlc-maps");
const results = [];
const shots = process.env.ATL_SHOTS;
let stack;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}

async function saveMap(campaign, name, document) {
  const [map] = await world.must(world.accounts.dono.token, "maps", { method: "POST", body: { campaign_id: campaign.id, name, created_by: world.accounts.dono.id, document } });
  return map;
}
const stored = async (map) => (await world.must(world.accounts.dono.token, `maps?id=eq.${map.id}&select=document,version`))[0];

async function openMap(page, campaign) {
  await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle", timeout: 90000 });
  await page.locator("nav button", { hasText: /^Mapas/ }).click();
  await page.locator('svg[aria-label^="Mapa "]').waitFor({ timeout: 60000 });
}

/** Clica no ponto do documento (0..10000), convertido pela matriz do SVG. */
async function clickAt(page, x, y) {
  const svg = page.locator('svg[aria-label^="Mapa "]');
  await svg.scrollIntoViewIfNeeded();
  const point = await svg.evaluate((node, [px, py]) => { const at = new DOMPoint(px, py).matrixTransform(node.getScreenCTM()); return { x: at.x, y: at.y }; }, [x, y]);
  await page.mouse.click(point.x, point.y);
}

async function save(page, map, previousVersion) {
  await page.getByRole("button", { name: "Salvar mapa" }).click();
  await page.getByText(/^Mapa salvo/).waitFor().catch(async (error) => {
    throw new Error(`${error.message}\nestado do editor: ${await page.locator('p[role="status"]').allInnerTexts()}`);
  });
  const row = await stored(map);
  assert.ok(row.version > previousVersion, "a versão não subiu");
  return row;
}

async function main() {
  await world.createAccounts(["dono", "jogador"]);
  const campaign = await world.createCampaign("origem", "dono", { jogador: "player" });
  const other = await world.createCampaign("destino", "dono", {});
  const template = await createTemplate(world, campaign.id, { name: "ficha" });
  const sheet = await createSheet(world, campaign.id, template.id, { owner: "jogador", name: "Heroína" });

  const document = createEmptyDocument("one-ring");
  const rooms = [[[500, 1500], [2500, 3500]], [[6500, 1500], [8500, 3500]]].map(([a, b]) => houseStructures(rectanglePoints(a, b), "stone", "wood_planks", 70));
  document.structures.push(...rooms.flat());
  document.pins.push({ id: "pin-heroina", kind: "character", label: "Heroína", x: 1000, y: 2000, gm_only: false, sheet_id: sheet.id });
  const source = await saveMap(campaign, "Duas salas", document);
  const target = await saveMap(other, "Vazio", createEmptyDocument("one-ring"));

  stack = await startStack(config, { mobile: true });
  const page = await loginWeb(stack.browser, config, world.accounts.dono);
  let version = source.version;

  await check("corredor: duas salas selecionadas ganham portas nas paredes que se encaram", async () => {
    await openMap(page, campaign);
    await page.getByRole("button", { name: "Seleção múltipla" }).click();
    await clickAt(page, 1900, 2900);
    await clickAt(page, 7900, 2900);
    await page.getByRole("button", { name: "Ligar duas salas por corredor" }).click();
    await page.getByText("Corredor criado, com porta aberta").waitFor();
    if (shots) await page.screenshot({ path: join(shots, "mapa-corredor.png"), fullPage: true });
    const row = await save(page, source, version);
    version = row.version;
    const doors = row.document.structures.filter((item) => item.type === "door");
    assert.deepEqual(doors.map((door) => door.state), ["open", "open"]);
    assert.equal(row.document.structures.filter((item) => item.type === "area").length, 3);
  });

  await check("copiar e colar no mesmo mapa pelo teclado leva o pin com id novo", async () => {
    await openMap(page, campaign);
    await page.getByRole("button", { name: "Seleção múltipla" }).click();
    await clickAt(page, 1900, 2900);
    await clickAt(page, 1000, 2000);
    await page.keyboard.press("Control+c");
    await page.getByText("Copiado: 2 estrutura(s) e 1 pin(s).").first().waitFor().catch(async () => page.getByText(/^Copiado:/).waitFor());
    await page.keyboard.press("Control+v");
    await page.getByText("Colado.").waitFor();
    const row = await save(page, source, version);
    version = row.version;
    const [first, second] = row.document.pins;
    assert.equal(row.document.pins.length, 2);
    assert.notEqual(second.id, first.id);
    assert.deepEqual([second.x - first.x, second.y - first.y, second.sheet_id], [300, 300, sheet.id]);
  });

  await check("colar em outra campanha leva sala e pin sem a ficha, e o banco aceita", async () => {
    await openMap(page, campaign);
    await page.getByRole("button", { name: "Seleção múltipla" }).click();
    await clickAt(page, 7900, 2900);
    await clickAt(page, 1000, 2000);
    await page.getByRole("button", { name: "Copiar seleção" }).click();
    await openMap(page, other);
    await page.getByRole("button", { name: "Colar", exact: true }).click();
    await page.getByText("perderam o vínculo").waitFor();
    if (shots) await page.screenshot({ path: join(shots, "mapa-colado.png"), fullPage: true });
    const row = await save(page, target, target.version);
    assert.equal(row.document.pins.length, 1);
    assert.equal(row.document.pins[0].kind, "npc");
    assert.equal(row.document.pins[0].x, 1000);
    assert.ok(row.document.structures.some((item) => item.type === "area"));
    assert.ok(!JSON.stringify(row.document).includes(sheet.id), "a ficha da outra campanha vazou");
  });

  await check("o banco recusa o pin de ficha alheia se a limpeza for pulada", async () => {
    const forged = createEmptyDocument("one-ring");
    forged.pins.push({ id: "x", kind: "character", label: "x", x: 1, y: 1, gm_only: false, sheet_id: sheet.id });
    const result = await world.rest(world.accounts.dono.token, `maps?id=eq.${target.id}`, { method: "PATCH", body: { document: forged } });
    assert.equal(result.body?.code, "22023", JSON.stringify(result.body));
  });

  // Celular -------------------------------------------------------------------------------
  const chestDocument = createEmptyDocument("one-ring");
  chestDocument.structures.push({ id: "bau", type: "prop", kind: "chest", x: 2000, y: 2000, rotation: 0, scale: 1 });
  chestDocument.pins.push({ id: "pin-b", kind: "character", label: "Heroína", x: 1800, y: 2000, gm_only: false, sheet_id: sheet.id });
  const chestMap = await saveMap(campaign, "Porão", chestDocument);
  await world.must(world.accounts.dono.token, `maps?id=eq.${chestMap.id}`, { method: "PATCH", body: { shared_with_players: true } });
  await world.must(world.accounts.dono.token, "rpc/save_map_object", { method: "POST", body: { p_map_id: chestMap.id, p_element_id: "bau", p_config: { kind: "clue", label: "Bilhete", reach_cells: 2, clue_text: "A chave está no poço." } } });

  const openWorld = async (phone) => {
    const link = phone.getByRole("link", { name: "Mundo", exact: true });
    if (!await link.count()) await phone.getByRole("link", { name: "Mais", exact: true }).first().click();
    await link.first().click();
  };

  await check("celular sem conexão: o narrador edita o mapa sincronizado e a edição chega depois", async () => {
    const phone = await loginMobile(stack.browser, world.accounts.dono, campaign.name);
    await openWorld(phone);
    await phone.getByRole("button", { name: "Porão" }).click();
    await phone.getByLabel("Nome do mapa").waitFor();
    await phone.context().setOffline(true);
    await phone.getByRole("button", { name: "Porão" }).click();
    assert.equal(await phone.getByLabel("Compartilhar com os jogadores").isChecked(), true, "sem rede, a caixa mostra o valor do servidor");
    await phone.getByLabel("Compartilhar com os jogadores").uncheck();
    await phone.getByRole("button", { name: "Salvar mapa" }).click();
    await phone.getByText("o compartilhamento e o sistema do mapa não mudam").waitFor();
    await phone.getByLabel("Compartilhar com os jogadores").check();
    await phone.getByLabel("Nome do mapa").fill("Porão alagado");
    await phone.getByRole("button", { name: "Salvar mapa" }).click();
    await phone.getByText("Edição guardada na fila persistente.").waitFor();
    await phone.getByRole("button", { name: "Porão alagado" }).waitFor();
    assert.equal((await world.must(world.accounts.dono.token, `maps?id=eq.${chestMap.id}&select=name`))[0].name, "Porão");
    await phone.context().setOffline(false);
    await openWorld(phone).catch(() => undefined);
    await phone.getByRole("link", { name: "Mais", exact: true }).first().click();
    await phone.getByRole("button", { name: "Configurações", exact: true }).click();
    await phone.getByRole("button", { name: "Sincronizar agora" }).click();
    let row;
    for (let attempt = 0; attempt < 40 && row?.name !== "Porão alagado"; attempt += 1) {
      await phone.waitForTimeout(500);
      [row] = await world.must(world.accounts.dono.token, `maps?id=eq.${chestMap.id}&select=name,shared_with_players`);
    }
    assert.deepEqual(row, { name: "Porão alagado", shared_with_players: true });
    await phone.context().close();
  });

  await check("celular sem conexão: o pedido do jogador fica na fila e chega uma vez", async () => {
    const phone = await loginMobile(stack.browser, world.accounts.jogador, campaign.name);
    await openWorld(phone);
    await phone.getByRole("combobox", { name: "Mapa" }).selectOption(chestMap.id);
    await phone.getByLabel("Objeto revelado").selectOption({ label: "Bilhete" });
    await phone.context().setOffline(true);
    await phone.getByRole("button", { name: "Pedir exame" }).click();
    await phone.getByText("Pedido na fila deste aparelho.").waitFor();
    if (shots) await phone.screenshot({ path: join(shots, "mapa-fila-celular.png"), fullPage: true });
    const sent = () => world.must("service", `map_action_requests?map_id=eq.${chestMap.id}&select=status`);
    assert.equal((await sent()).length, 0);
    await phone.context().setOffline(false);
    await phone.getByText("1 pedido(s) da fila enviados ao narrador.").waitFor();
    assert.deepEqual(await sent(), [{ status: "pending" }]);
    await phone.context().close();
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
