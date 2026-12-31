// ATL-10, SIS-09 e SIS-10 nas telas: Next real, login real, Supabase local e provedores falsos.
// Uso: as mesmas variáveis de test:fichas:api. ATL_SHOTS grava capturas.
import assert from "node:assert/strict";
import { join } from "node:path";

import { createWorld, environment } from "./lib/fichas-local.mjs";
import { loginWeb, startStack, webBase } from "./lib/atl-c-ui.mjs";
import { startFake } from "./lib/atl-c-fake.mjs";
import { png } from "./lib/atl-c-png.mjs";

const config = environment();
const world = createWorld(config, "atlc-prov");
const results = [];
const shots = process.env.ATL_SHOTS;
const GUILD = "111111111111111111";
let stack;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}
const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); };

const fake = await startFake((call) => {
  if (call.path === "/generate") return { headers: { "content-type": "image/png" }, body: png(320, 240) };
  if (call.path === "/v1/responses") return { body: { status: "completed", usage: { input_tokens: 10, output_tokens: 10 },
    output: [{ content: [{ type: "output_text", text: JSON.stringify({ explanation: "- Multiplique o vigor por 2.\n- Some a força." }) }] }] } };
  if (call.path === `/api/v10/guilds/${GUILD}/channels`) return { body: { id: "222222222222222222" } };
  if (call.path.endsWith("/invites")) return { body: { code: "AbCd123", expires_at: new Date(Date.now() + 3_600_000).toISOString() } };
  return { body: {} };
});

const nav = (page, label) => page.locator("nav button", { hasText: new RegExp(`^${label}`) }).click();
const images = (page) => page.getByRole("region", { name: "Imagens da campanha" });
const card = (page, title) => images(page).getByRole("listitem", { name: title });

async function main() {
  await world.createAccounts(["dono", "jogador"]);
  const { dono, jogador } = world.accounts;
  const campaign = await world.createCampaign("mesa", "dono", { jogador: "player" });
  const document = { version: 2, width: 4000, height: 3000, system_key: "one-ring", grid: { kind: "square", size: 250, visible: true }, background: "grass", structures: [
    { id: "piso", type: "area", material: "wood_planks", points: [[500, 500], [1800, 500], [1800, 1500], [500, 1500]] },
    { id: "lago", type: "area", material: "water", points: [[2200, 1500], [3500, 1500], [3500, 2500], [2200, 2500]] },
  ], pins: [] };
  await world.must(dono.token, "maps", { method: "POST", body: { campaign_id: campaign.id, name: "Porão", created_by: dono.id, system_key: "one-ring", document, shared_with_players: true } });

  stack = await startStack(config, { apiEnv: {
    SUPABASE_SERVICE_ROLE_KEY: config.service,
    IMAGE_GEN_ENABLED: "true", IMAGE_GEN_URL: `${fake.base}/generate`, IMAGE_GEN_API_KEY: "chave-falsa", IMAGE_GEN_MODEL: "modelo-falso",
    IMAGE_GEN_PROVIDER: "falso", IMAGE_GEN_COST_MICRO_USD: "1000",
    AI_ENABLED: "true", AI_API_URL: `${fake.base}/v1/responses`, OPENAI_API_KEY: "chave-falsa", AI_INPUT_USD_PER_MILLION: "0.75", AI_OUTPUT_USD_PER_MILLION: "4.50",
    DISCORD_BOT_TOKEN: "token-falso", DISCORD_GUILD_ID: GUILD, DISCORD_API_URL: `${fake.base}/api/v10`,
  } });
  const master = await loginWeb(stack.browser, config, dono);
  master.on("dialog", (dialog) => dialog.accept());
  const player = await loginWeb(stack.browser, config, jogador, { width: 390, height: 844 });
  const errors = [];
  for (const page of [master, player]) {
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${webBase}/app/campaign/${campaign.id}`, { waitUntil: "networkidle", timeout: 90000 });
  }

  await check("imagens: enviar pelo formulário e ver a procedência", async () => {
    await nav(master, "Imagens");
    const form = images(master).getByRole("form", { name: "Enviar imagem" });
    await form.getByLabel("Arquivo").setInputFiles({ name: "planta.png", mimeType: "image/png", buffer: png(200, 120) });
    await form.getByLabel("Título da imagem").fill("Planta baixa");
    await form.getByLabel("Licença ou autoria").fill("desenho próprio");
    await form.getByRole("button", { name: "Enviar imagem" }).click();
    await images(master).getByText("Imagem enviada.").waitFor();
    const item = card(master, "Planta baixa");
    await item.getByText("Procedência").click();
    await item.getByText("Você", { exact: true }).waitFor();
    await item.locator("img").evaluate((img) => img.decode());
  });

  await check("imagens: gerar pelo provedor falso e liberar aos jogadores", async () => {
    const form = images(master).getByRole("form", { name: "Gerar imagem" });
    await form.getByText("Provedor falso, modelo modelo-falso.", { exact: false }).waitFor();
    await form.getByLabel("Descrição para o provedor").fill("Uma cripta úmida");
    await form.getByLabel("Título da imagem gerada").fill("Cripta");
    await form.getByRole("button", { name: "Gerar imagem" }).click();
    await images(master).getByText("Imagem gerada.").waitFor();
    const item = card(master, "Cripta");
    await item.getByText("Procedência").click();
    await item.getByText("Uma cripta úmida").waitFor();
    await item.getByLabel("Visível aos jogadores").check();
    await images(master).getByText("Imagem visível aos jogadores.").waitFor();
    await shot(master, "imagens-narrador");
  });

  /** Fundo de imagem e texturas juntos: a imagem sobre o piso base, e as áreas texturizadas por cima dela. */
  const backgroundAndTextures = async (page) => {
    const image = page.getByTestId("map-background");
    await image.waitFor();
    const map = image.locator("xpath=..");
    const layers = await map.evaluate((svg) => {
      const nodes = [...svg.children];
      const picture = nodes.findIndex((node) => node.getAttribute("data-testid") === "map-background");
      const areas = [...svg.querySelectorAll('polygon[fill^="url("]')].map((polygon) => {
        const id = polygon.getAttribute("fill").slice(5, -1);
        return { floor: id.split("-floor-")[1], shapes: svg.querySelector(`[id="${id}"]`)?.childElementCount ?? 0,
          aboveImage: Boolean(svg.children[picture].compareDocumentPosition(polygon) & Node.DOCUMENT_POSITION_FOLLOWING) };
      });
      return { base: nodes[picture - 1]?.getAttribute("fill") ?? "", areas };
    });
    assert.match(layers.base, /-floor-grass\)$/);
    assert.deepEqual(layers.areas.map((area) => [area.floor, area.aboveImage, area.shapes > 1]), [["wood_planks", true, true], ["water", true, true]]);
    const href = await image.getAttribute("href");
    assert.equal(await page.evaluate(async (url) => { const picture = new Image(); picture.src = url; await picture.decode(); return picture.naturalWidth; }, href), 200);
  };

  await check("imagens: usar como fundo aparece no editor e no mapa do jogador", async () => {
    await card(master, "Planta baixa").getByLabel("Usar como fundo do mapa").selectOption({ label: "Porão" });
    await images(master).getByText("Imagem usada no mapa Porão.").waitFor();
    await card(master, "Planta baixa").getByText("Fundo de Porão").waitFor();
    await nav(master, "Mapas");
    await backgroundAndTextures(master);
    await shot(master, "mapa-fundo-narrador");
    await nav(player, "Mapas");
    await backgroundAndTextures(player);
    await shot(player, "mapa-fundo-jogador");
  });

  await check("imagens: o jogador vê só a liberada, sem procedência nem controles", async () => {
    await nav(player, "Imagens");
    await card(player, "Cripta").locator("img").waitFor();
    assert.equal(await images(player).getByRole("listitem").count(), 1);
    assert.equal(await images(player).getByText("Procedência").count(), 0);
    assert.equal(await images(player).getByRole("button").count(), 0);
  });

  await check("imagens: tirar do mapa e apagar", async () => {
    await nav(master, "Imagens");
    await card(master, "Planta baixa").getByRole("button", { name: "Tirar do mapa Porão" }).click();
    await images(master).getByText("Imagem retirada do mapa Porão.").waitFor();
    await card(master, "Planta baixa").getByRole("button", { name: "Apagar imagem" }).click();
    await images(master).getByText("Imagem apagada.").waitFor();
    await card(master, "Planta baixa").waitFor({ state: "detached" });
  });

  await check("imagens: geração desligada deixa o aviso e mantém o envio", async () => {
    await master.route("**/images/config", (route) => route.fulfill({ json: { upload: true, generation: false }, headers: { "access-control-allow-origin": "*" } }));
    await nav(master, "Fichas");
    await nav(master, "Imagens");
    await images(master).getByText("A geração está desligada neste servidor.", { exact: false }).waitFor();
    assert.ok(await images(master).getByRole("button", { name: "Gerar imagem" }).isDisabled());
    assert.ok(await images(master).getByLabel("Arquivo").isEnabled());
    await master.unroute("**/images/config");
  });

  await check("tutor: calcular e pedir a explicação ao provedor falso", async () => {
    await nav(master, "Assistente IA");
    await master.getByRole("button", { name: "Calcular sem IA" }).click();
    await master.getByText("Resultado:").waitFor();
    await master.getByRole("button", { name: "Explicar com IA" }).click();
    await master.getByText("Multiplique o vigor por 2.").waitFor();
    await shot(master, "tutor");
  });

  await check("voz: criar, entrar pelo convite, encerrar e poder criar de novo", async () => {
    await nav(master, "Mesa");
    await master.getByRole("button", { name: "Criar sala de voz" }).click();
    await master.getByRole("link", { name: "Entrar na voz" }).waitFor();
    assert.equal(await master.getByRole("link", { name: "Entrar na voz" }).getAttribute("href"), "https://discord.gg/AbCd123");
    await nav(player, "Mesa");
    await player.getByRole("link", { name: "Entrar na voz" }).waitFor();
    assert.equal(await player.getByRole("button", { name: "Encerrar sala" }).count(), 0);
    await shot(master, "voz");
    await master.getByRole("button", { name: "Encerrar sala" }).click();
    await master.getByText("Sala encerrada.").waitFor();
    await master.getByRole("button", { name: "Criar sala de voz" }).waitFor();
    await player.getByRole("link", { name: "Entrar na voz" }).waitFor({ state: "detached" });
    assert.ok(fake.calls.some((call) => call.method === "DELETE" && call.path === "/api/v10/channels/222222222222222222"));
  });

  await check("nenhum erro de script nas telas", async () => assert.deepEqual(errors, []));
}

try { await main(); }
finally {
  if (world.campaigns.length) {
    const rows = await world.must("service", `campaign_images?campaign_id=in.(${world.campaigns.join(",")})&select=storage_path`).catch(() => []);
    if (rows.length) await fetch(`${config.url}/storage/v1/object/campaign-images`, {
      method: "DELETE", headers: { apikey: config.service, Authorization: `Bearer ${config.service}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: rows.map((row) => row.storage_path) }),
    });
  }
  stack?.stop(); await fake.stop();
  const failures = await world.cleanup();
  if (failures.length) console.log("limpeza:", failures.join("; "));
}
for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? `\n      ${detail}` : ""}`);
console.log(`${results.filter(([ok]) => ok).length}/${results.length}`);
process.exit(results.every(([ok]) => ok) ? 0 : 1);
