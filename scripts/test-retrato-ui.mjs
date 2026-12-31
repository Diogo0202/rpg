// COF-07 pela tela: recorte com teclado, mouse e toque, variantes no Storage real,
// troca e descarte de foto e pins com a variante pequena. Variáveis de test:fichas:ui.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createSheet, createTemplate, createWorld, environment, portraitPath, startApi } from "./lib/fichas-local.mjs";
import { login, startWeb, webBaseFor } from "./lib/web-local.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficr");
const shots = process.env.FICHAS_SHOTS;
const results = [];
const webBase = webBaseFor();
const BUCKET = "character-portraits";
let apiServer;
let webServer;
let browser;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 12).join("\n      ")]); }
}

const service = () => ({ apikey: config.service, Authorization: `Bearer ${config.service}` });

/** Nomes dos objetos de uma pasta, direto do Storage (sem passar pela interface). */
async function listFolder(campaignId, userId) {
  const response = await fetch(`${config.url}/storage/v1/object/list/${BUCKET}`, {
    method: "POST", headers: { ...service(), "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: `${campaignId}/${userId}`, limit: 100 }),
  });
  assert.equal(response.status, 200);
  return (await response.json()).map((item) => `${campaignId}/${userId}/${item.name}`).sort();
}

const waitList = async (campaignId, userId, count) => {
  let names = [];
  for (let attempt = 0; attempt < 60; attempt += 1) {
    names = await listFolder(campaignId, userId);
    if (names.length === count) return names;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`esperava ${count} objetos, há ${names.length}: ${names.join(", ")}`);
};

const bytesOf = async (path) => Buffer.from(await (await fetch(`${config.url}/storage/v1/object/${BUCKET}/${path}`, { headers: service() })).arrayBuffer());

/** Decodifica o WebP gravado no próprio navegador e devolve o tamanho e a cor de pontos pedidos. */
const inspect = (page, bytes, points = []) => page.evaluate(async ([base64, points]) => {
  const blob = await (await fetch(`data:image/webp;base64,${base64}`)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0);
  const colors = points.map(([x, y]) => {
    const [r, g, b] = context.getImageData(Math.floor(x * (bitmap.width - 1)), Math.floor(y * (bitmap.height - 1)), 1, 1).data;
    if (r > 180 && g < 90 && b < 90) return "vermelho";
    if (g > 130 && r < 90 && b < 110) return "verde";
    if (b > 180 && r < 90 && g < 90) return "azul";
    if (r > 180 && g > 180 && b < 90) return "amarelo";
    return `${r},${g},${b}`;
  });
  return { width: bitmap.width, height: bitmap.height, colors };
}, [bytes.toString("base64"), points]);

/** Quatro quadrantes: vermelho, verde (em cima), azul, amarelo (embaixo). */
const quadrants = (page, width, height, type = "image/png") => page.evaluate(async ([width, height, type]) => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  [["#e01010", 0, 0], ["#10a030", 1, 0], ["#1020e0", 0, 1], ["#e8d810", 1, 1]].forEach(([color, x, y]) => {
    context.fillStyle = color;
    context.fillRect(x * width / 2, y * height / 2, width / 2, height / 2);
  });
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type, quality: 0.95 })).arrayBuffer());
  let text = "";
  for (let index = 0; index < bytes.length; index += 8192) text += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(text);
}, [width, height, type]).then((base64) => Buffer.from(base64, "base64"));

/** Acrescenta um APP1 com a orientação EXIF pedida logo depois do SOI de um JPEG. */
function withOrientation(jpeg, orientation) {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
  const size = body.length + 2;
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, size >> 8, size & 0xff]), body, jpeg.subarray(2)]);
}

const file = (name, buffer, mimeType = "image/png") => ({ name, mimeType, buffer });

async function openSheet(page, campaignId, sheetId) {
  await page.goto(`${webBase}/app/campaign/${campaignId}`, { waitUntil: "networkidle" });
  await page.locator("nav button", { hasText: "Templates sem sistema fixo" }).click();
  await page.getByRole("button", { name: "Fichas e modelos" }).click();
  await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption(sheetId);
  await page.getByLabel("Nome do personagem").waitFor();
}

const input = (page) => page.getByLabel("Retrato do personagem", { exact: false }).first();
const cropper = (page) => page.getByRole("group", { name: "Enquadramento da foto" });
const confirmButton = (page) => page.getByRole("button", { name: "Confirmar enquadramento" });
/** O recorte só fecha depois que o envio termina e a tela recebe o caminho novo. */
const confirm = async (page) => {
  await confirmButton(page).click();
  await cropper(page).waitFor({ state: "detached" });
};
const save = async (page) => {
  await page.getByRole("button", { name: "Salvar ficha" }).click();
  await page.getByText("Ficha salva e selecionada").waitFor();
};

async function pick(page, value) {
  await input(page).setInputFiles(value);
  await cropper(page).waitFor();
  await page.getByRole("application", { name: "Área de recorte da foto" }).waitFor({ state: "visible" });
}

/** Segura os pedidos do método até `release()`, para agir enquanto o envio ou a gravação corre. */
async function hold(page, pattern, method) {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route(pattern, async (route) => {
    if (route.request().method() === method) await gate;
    await route.continue();
  });
  return release;
}
const UPLOADS = /\/storage\/v1\/object\/character-portraits\//;
const SHEET_ROWS = /\/rest\/v1\/character_sheets/;
const sheetSelect = (page) => page.locator('.sheet-template-card label:has-text("Ficha existente") select').first();

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase });
  webServer = await startWeb(config, apiServer.base);
  browser = await chromium.launch();
  const { dono, jogador } = await world.createAccounts(["dono", "jogador"]);
  const campaign = await world.createCampaign("retrato", "dono", { jogador: "player" });
  const template = await createTemplate(world, campaign.id, { name: "ficr-modelo" });
  const hero = await createSheet(world, campaign.id, template.id, { role: "jogador", name: "ficr-herói" });
  const other = await createSheet(world, campaign.id, template.id, { role: "dono", name: "ficr-outro" });
  const stored = async (id = hero.id) => (await world.must(dono.token, `character_sheets?id=eq.${id}&select=portrait_path`))[0].portrait_path;

  const page = await login(browser, config, jogador);
  let first;
  await openSheet(page, campaign.id, hero.id);
  const wide = await quadrants(page, 2400, 1600);

  await check("nada é enviado antes do Confirmar e o Cancelar descarta", async () => {
    await pick(page, file("larga.png", wide));
    await page.getByRole("img", { name: "Prévia do retrato" }).waitFor();
    assert.deepEqual(await listFolder(campaign.id, jogador.id), []);
    await cropper(page).getByRole("button", { name: "Cancelar" }).click();
    await cropper(page).waitFor({ state: "detached" });
    assert.deepEqual(await listFolder(campaign.id, jogador.id), []);
  });

  await check("rótulo, ajuda e campo de arquivo têm contraste de 4,5:1 nos três temas", async () => {
    await pick(page, file("larga.png", wide));
    const picker = page.locator("label", { hasText: "Retrato do personagem" }).locator("xpath=..");
    for (const theme of ["standard", "hunter", "demon-lord"]) {
      await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, theme);
      // Pior caso de cada texto: as cores translúcidas são compostas até a primeira opaca.
      const ratios = await picker.evaluate((root) => {
        const parse = (value) => { const [r, g, b, a = 1] = value.match(/[\d.]+/g).map(Number); return { r, g, b, a }; };
        const over = (top, base) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 });
        const background = (node) => {
          const layers = [];
          for (let current = node; current; current = current.parentElement) {
            const color = parse(getComputedStyle(current).backgroundColor);
            if (color.a > 0) layers.push(color);
            if (color.a === 1) break;
          }
          return layers.reverse().reduce((base, layer) => over(layer, base), { r: 255, g: 255, b: 255, a: 1 });
        };
        const light = ({ r, g, b }) => [r, g, b].map((v) => v / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          .reduce((sum, v, index) => sum + v * [0.2126, 0.7152, 0.0722][index], 0);
        const ratio = (node) => {
          const base = background(node);
          const [high, low] = [light(over(parse(getComputedStyle(node).color), base)), light(base)].sort((x, y) => y - x);
          return (high + 0.05) / (low + 0.05);
        };
        return Object.fromEntries(["label", "small", "input[type=file]"].map((selector) => [selector, ratio(root.querySelector(selector))]));
      });
      for (const [name, value] of Object.entries(ratios)) assert.ok(value >= 4.5, `${theme}, ${name}: ${value.toFixed(2)}:1`);
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = "standard"; });
    await cropper(page).getByRole("button", { name: "Cancelar" }).click();
  });

  await check("teclado e controle de zoom escolhem o quadrante; três variantes chegam ao Storage", async () => {
    await pick(page, file("larga.png", wide));
    const area = page.getByRole("application", { name: "Área de recorte da foto" });
    await page.getByLabel("Zoom").fill("1.4");
    // Recorte de 1142 px: leva o quadro ao canto superior esquerdo (vermelho).
    for (let step = 0; step < 8; step += 1) { await area.press("Shift+ArrowLeft"); await area.press("Shift+ArrowUp"); }
    if (shots) await page.screenshot({ path: join(shots, "recorte-1440.png"), fullPage: true });
    await confirm(page);
    const names = await waitList(campaign.id, jogador.id, 3);
    await save(page);
    first = await stored();
    assert.deepEqual(names, [first, first.replace(".webp", "-1024.webp"), first.replace(".webp", "-128.webp")].sort());
    for (const [path, size] of [[first, 512], [first.replace(".webp", "-128.webp"), 128], [first.replace(".webp", "-1024.webp"), 1024]]) {
      const image = await inspect(page, await bytesOf(path), [[0.02, 0.02], [0.3, 0.3]]);
      assert.deepEqual([image.width, image.height, ...image.colors], [size, size, "vermelho", "vermelho"], path);
    }
  });

  await check("trocar a foto apaga as três antigas só depois de gravar; o arraste com o mouse muda o enquadramento", async () => {
    await pick(page, file("larga.png", wide));
    await page.getByLabel("Zoom").fill("3");
    const box = await page.getByRole("application", { name: "Área de recorte da foto" }).boundingBox();
    // Arrastar a foto para a esquerda e para cima leva o quadro ao canto inferior direito (amarelo).
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.9);
    await page.mouse.down();
    await page.mouse.move(box.x - box.width * 3, box.y - box.height * 3, { steps: 6 });
    await page.mouse.up();
    await confirm(page);
    // Sem gravar, a antiga continua: 3 antigas + principal e 128 da nova (533 px não gera 1024).
    await waitList(campaign.id, jogador.id, 5);
    assert.equal(await stored(), first);
    await save(page);
    const next = await stored();
    assert.notEqual(next, first);
    assert.deepEqual(await waitList(campaign.id, jogador.id, 2), [next.replace(".webp", "-128.webp"), next].sort());
    assert.deepEqual((await inspect(page, await bytesOf(next), [[0.5, 0.5]])).colors, ["amarelo"]);
  });

  await check("descartar um envio não gravado apaga o que subiu", async () => {
    const before = await listFolder(campaign.id, jogador.id);
    await pick(page, file("larga.png", wide));
    await confirm(page);
    await waitList(campaign.id, jogador.id, before.length + 3);
    await page.locator('.sheet-template-card label:has-text("Ficha existente") select').first().selectOption("");
    assert.deepEqual(await waitList(campaign.id, jogador.id, before.length), before);
  });

  await check("recorte pequeno não é ampliado em variantes", async () => {
    await openSheet(page, campaign.id, hero.id);
    const before = await listFolder(campaign.id, jogador.id);
    await pick(page, file("pequena.png", await quadrants(page, 120, 100)));
    await confirm(page);
    await save(page);
    const path = await stored();
    assert.deepEqual(await waitList(campaign.id, jogador.id, 1), [path], `antes: ${before.join(" ")}; gravada: ${path}`);
  });

  await check("a orientação EXIF vale para o recorte", async () => {
    // JPEG 400x200 com orientação 6 (girar 90°): vira 200x400 e o topo esquerdo passa a ser o azul.
    const rotated = withOrientation(await quadrants(page, 400, 200, "image/jpeg"), 6);
    await pick(page, file("girada.jpg", rotated, "image/jpeg"));
    await confirm(page);
    await save(page);
    const image = await inspect(page, await bytesOf(await stored()), [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]);
    assert.deepEqual(image.colors, ["azul", "vermelho", "amarelo", "verde"]);
  });

  await check("falha no meio do envio não deixa arquivo", async () => {
    const before = await listFolder(campaign.id, jogador.id);
    await page.route(/-1024\.webp/, (route) => route.abort());
    await pick(page, file("larga.png", wide));
    await confirmButton(page).click();
    await page.getByText("Não foi possível enviar a foto").waitFor();
    await page.unroute(/-1024\.webp/);
    assert.deepEqual(await waitList(campaign.id, jogador.id, before.length), before);
    await cropper(page).getByRole("button", { name: "Cancelar" }).click();
  });

  await check("durante o envio o quadro ignora arraste, teclado e Escape", async () => {
    await openSheet(page, campaign.id, hero.id);
    const before = await listFolder(campaign.id, jogador.id);
    await pick(page, file("larga.png", wide));
    await page.getByLabel("Zoom").fill("2");
    const release = await hold(page, UPLOADS, "POST");
    try {
      const area = page.getByRole("application", { name: "Área de recorte da foto" });
      const drawn = () => area.evaluate((canvas) => canvas.toDataURL());
      await confirmButton(page).click();
      await page.getByText("Preparando e enviando a foto").waitFor();
      const frozen = await drawn();
      for (const pressed of ["ArrowLeft", "Shift+ArrowUp", "+", "-"]) await area.press(pressed);
      const box = await area.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x, box.y, { steps: 4 });
      await page.mouse.up();
      await area.press("Escape");
      assert.equal(await cropper(page).count(), 1, "o Escape fechou o quadro durante o envio");
      assert.equal(await drawn(), frozen, "o enquadramento mudou durante o envio");
    } finally { release(); }
    await cropper(page).waitFor({ state: "detached" });
    await page.unroute(UPLOADS);
    await sheetSelect(page).selectOption("");
    await waitList(campaign.id, jogador.id, before.length);
  });

  await check("foto sem confirmação ou em envio não passa para outra ficha", async () => {
    await openSheet(page, campaign.id, hero.id);
    const before = await listFolder(campaign.id, jogador.id);
    await pick(page, file("larga.png", wide));
    await sheetSelect(page).selectOption("");
    assert.equal(await cropper(page).count(), 0, "o recorte da ficha anterior continuou aberto");

    await openSheet(page, campaign.id, hero.id);
    await pick(page, file("larga.png", wide));
    const release = await hold(page, UPLOADS, "POST");
    // O envio atrasado termina e a tela apaga o que subiu.
    const removed = page.waitForResponse((response) => response.request().method() === "DELETE" && response.url().includes("/storage/v1/object/character-portraits"));
    removed.catch(() => undefined);
    try {
      await confirmButton(page).click();
      await page.getByText("Preparando e enviando a foto").waitFor();
      await sheetSelect(page).selectOption("");
    } finally { release(); }
    await removed;
    assert.deepEqual(await waitList(campaign.id, jogador.id, before.length), before);
    await page.unroute(UPLOADS);
    assert.equal(await page.getByRole("img", { name: /^Retrato de/ }).count(), 0, "a ficha nova recebeu a foto da outra");
  });

  await check("foto que chega durante a gravação não apaga a que está sendo gravada", async () => {
    await openSheet(page, campaign.id, hero.id);
    const before = await listFolder(campaign.id, jogador.id);
    await pick(page, file("larga.png", wide));
    await confirm(page);
    const withA = await waitList(campaign.id, jogador.id, before.length + 3);
    const a = withA.find((name) => !before.includes(name) && !/-(128|1024)\.webp$/.test(name));
    await pick(page, file("larga.png", wide));
    const releaseUpload = await hold(page, UPLOADS, "POST");
    const releaseSave = await hold(page, SHEET_ROWS, "PATCH");
    try {
      await confirmButton(page).click();
      await page.getByText("Preparando e enviando a foto").waitFor();
      await page.getByRole("button", { name: "Salvar ficha" }).click();
      releaseUpload();
      await cropper(page).waitFor({ state: "detached" });
    } finally { releaseUpload(); releaseSave(); }
    await page.getByText("Ficha salva e selecionada").waitFor();
    await page.unroute(UPLOADS);
    await page.unroute(SHEET_ROWS);
    assert.equal(await stored(), a);
    assert.ok((await listFolder(campaign.id, jogador.id)).includes(a), "a foto gravada foi apagada");
    // A segunda foto continua pendente e entra na gravação seguinte. O aviso da anterior ainda está na tela.
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === "PATCH" && SHEET_ROWS.test(response.url())),
      page.getByRole("button", { name: "Salvar ficha" }).click(),
    ]);
    assert.notEqual(await stored(), a);
    assert.ok((await listFolder(campaign.id, jogador.id)).includes(await stored()));
  });

  await check("toque e pinça em 390 px aproximam e enquadram", async () => {
    const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await page.context().storageState() });
    const phone = await touch.newPage();
    await openSheet(phone, campaign.id, hero.id);
    await pick(phone, file("larga.png", wide));
    const area = phone.getByRole("application", { name: "Área de recorte da foto" });
    await area.scrollIntoViewIfNeeded();
    const box = await area.boundingBox();
    const cdp = await touch.newCDPSession(phone);
    const at = (x, y, id) => ({ x: box.x + box.width * x, y: box.y + box.height * y, id });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0.4, 0.5, 1), at(0.6, 0.5, 2)] });
    for (let step = 1; step <= 6; step += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(0.4 - step * 0.05, 0.5, 1), at(0.6 + step * 0.05, 0.5, 2)] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const zoom = Number(await phone.getByLabel("Zoom").inputValue());
    assert.ok(zoom >= 2, `a pinça não aproximou: zoom ${zoom}`);
    // Cada arraste de um dedo leva a foto para cima e à esquerda; quatro bastam para chegar ao canto.
    for (let drag = 0; drag < 4; drag += 1) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0.95, 0.95, 1)] });
      for (let step = 1; step <= 6; step += 1) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(0.95 - step * 0.15, 0.95 - step * 0.15, 1)] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    if (shots) {
      for (const [theme, name] of [["hunter", "recorte-390-hunter.png"], ["standard", "recorte-390.png"]]) {
        await phone.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, theme);
        await input(phone).evaluate((node) => node.scrollIntoView({ block: "center" }));
        await phone.screenshot({ path: join(shots, name), fullPage: false });
      }
    }
    await confirm(phone);
    await save(phone);
    assert.deepEqual((await inspect(phone, await bytesOf(await stored()), [[0.5, 0.5]])).colors, ["amarelo"]);
    await touch.close();
  });

  await check("listas pedem 128 e caem na principal em foto antiga", async () => {
    // Foto antiga: só a principal, enviada pela API do Storage como antes desta entrega.
    const legacy = portraitPath(campaign.id, dono.id);
    const webp = await bytesOf(await stored());
    const sent = await fetch(`${config.url}/storage/v1/object/${BUCKET}/${legacy}`, {
      method: "POST", headers: { apikey: config.publishable, Authorization: `Bearer ${dono.token}`, "Content-Type": "image/webp" }, body: webp,
    });
    assert.equal(sent.status, 200);
    await world.must(dono.token, `character_sheets?id=eq.${other.id}`, { method: "PATCH", body: { portrait_path: legacy } });
    const map = (await world.must(dono.token, "maps", { method: "POST", body: {
      campaign_id: campaign.id, name: "ficr-mapa", created_by: dono.id, shared_with_players: true,
      document: { version: 2, width: 10000, height: 7500, background: "grass", grid: { visible: true, size: 250 }, structures: [], pins: [
        { id: "a", kind: "character", sheet_id: hero.id, label: "Herói", x: 2000, y: 2000, gm_only: false },
        { id: "b", kind: "character", sheet_id: other.id, label: "Outro", x: 4000, y: 2000, gm_only: false },
      ] },
    } }))[0];
    assert.ok(map.id);
    // O Auth local limita e-mails por conta: a sessão já aberta serve.
    const player = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, storageState: await page.context().storageState() })).newPage();
    await player.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    await player.locator("nav button", { hasText: "Muros, casas" }).click();
    await player.locator("select", { has: player.locator(`option[value="${map.id}"]`) }).first().selectOption(map.id);
    await player.locator("svg image").first().waitFor({ state: "attached" });
    let hrefs = [];
    for (let attempt = 0; attempt < 50 && hrefs.length < 2; attempt += 1) {
      hrefs = await player.locator("svg image").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") ?? ""));
      await player.waitForTimeout(100);
    }
    const heroPath = await stored();
    assert.ok(hrefs.some((href) => href.includes(heroPath.replace(".webp", "-128.webp"))), `sem 128 nos pins: ${hrefs.join(" ")}`);
    assert.ok(hrefs.some((href) => href.includes(`${legacy}?`)), `a foto antiga não caiu na principal: ${hrefs.join(" ")}`);
    for (const href of hrefs.filter((value) => value.includes(BUCKET))) assert.equal((await fetch(href)).status, 200, href);
    await player.context().close();
  });

  await check("excluir a ficha apaga as três", async () => {
    const master = await login(browser, config, dono);
    const path = await stored();
    await openSheet(master, campaign.id, hero.id);
    await master.getByRole("button", { name: "Excluir ficha" }).click();
    await master.getByRole("button", { name: /Confirmar|Excluir definitivamente|Sim/ }).first().click();
    await master.getByText("excluída").waitFor();
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const rest = await listFolder(campaign.id, jogador.id);
      if (!rest.some((name) => name.startsWith(path.replace(".webp", "")))) return;
      await master.waitForTimeout(100);
    }
    assert.fail("a foto da ficha excluída ficou no Storage");
  });
}

try {
  await main();
} catch (error) {
  results.push([false, "preparação", error.stack?.split("\n").slice(0, 8).join("\n      ") ?? String(error)]);
} finally {
  await browser?.close();
  webServer?.stop();
  apiServer?.stop();
  // O Storage não é apagado em cascata: limpa o que a execução deixou.
  for (const id of world.campaigns) {
    for (const account of Object.values(world.accounts)) {
      const names = await listFolder(id, account.id).catch(() => []);
      if (names.length) await fetch(`${config.url}/storage/v1/object/${BUCKET}`, { method: "DELETE", headers: { ...service(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names }) });
    }
  }
  const failures = await world.cleanup();
  if (failures.length) results.push([false, "limpeza", failures.join("\n      ")]);
}
for (const [ok, label, detail] of results) console.log(`${ok ? "PASSOU" : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
const failed = results.filter(([ok]) => !ok).length;
console.log(JSON.stringify({ passed: results.length - failed, failed }));
process.exitCode = failed ? 1 : 0;
