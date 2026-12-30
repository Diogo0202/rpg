// SIS-08 na tela: corredor, cópia com pins entre campanhas. Next real, login real e Supabase local.
// Uso: as mesmas variáveis de test:fichas:api. ATL_SHOTS grava capturas.
import assert from "node:assert/strict";
import { join } from "node:path";

import { createSheet, createTemplate, createWorld, environment } from "./lib/fichas-local.mjs";
import { loginWeb, startStack, webBase } from "./lib/atl-c-ui.mjs";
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

  stack = await startStack(config);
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
