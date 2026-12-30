// ATL-01 a ATL-03 na interface: Next real, login por link de e-mail e banco local.
// Uso: set -a; . env-a; set +a; node scripts/test-atl-a-ui.mjs (ATL_ONLY filtra, ATL_SHOTS grava telas).
import assert from "node:assert/strict";

import { createWorld, environment } from "./lib/fichas-local.mjs";
import { login, openArea, playwright, reporter, startWeb } from "./lib/atl-a.mjs";

const config = environment();
const world = createWorld(config, "atla");
const { check, summary } = reporter();
let web;
let browser;
let master;
let owner;

const section = (page, name) => page.locator(`section[aria-labelledby$="${name}-title"]`);
const field = (page, name) => page.locator(`[id$="-${name}"]`);
const notice = (page, text) => page.locator('[role="status"]', { hasText: text }).waitFor();

async function createSession(page, { sequence, title, date }) {
  await page.getByRole("button", { name: "Nova sessão" }).click();
  await field(page, "session-sequence").fill(String(sequence));
  await field(page, "session-title").fill(title);
  if (date) await field(page, "session-date").fill(date);
  await page.getByRole("button", { name: "Criar sessão" }).click();
}

async function createEvent(page, { title, date, session, faction }) {
  await page.getByRole("button", { name: "Novo evento" }).click();
  await field(page, "event-title").fill(title);
  await field(page, "event-date").fill(date);
  if (session) await field(page, "event-session").selectOption(session);
  if (faction) await field(page, "event-faction").selectOption(faction);
  await page.getByRole("button", { name: "Criar evento" }).click();
  await section(page, "events").locator("h4", { hasText: title }).waitFor();
}

async function main() {
  web = await startWeb(config, "http://127.0.0.1:1");
  browser = await playwright().chromium.launch();
  const { dono, mestre } = await world.createAccounts(["dono", "mestre", "jogador", "convidado"]);
  const campaign = await world.createCampaign("tela");
  const rows = (table) => world.must("service", `${table}?campaign_id=eq.${campaign.id}&select=*`);
  master = await login(browser, config, mestre);
  owner = await login(browser, config, dono);

  await check("ATL-01 o mestre cria sessões, facção e eventos ligados, recarrega e vê a ordem cronológica", async () => {
    await openArea(master, campaign.id, "Diário");
    await createSession(master, { sequence: 2, title: "Descida", date: "2026-03-10" });
    await section(master, "sessions").locator("h4", { hasText: "Descida" }).waitFor();
    await createSession(master, { sequence: 1, title: "Chegada", date: "2026-02-01" });
    await section(master, "sessions").locator("h4", { hasText: "Chegada" }).waitFor();
    await master.getByRole("button", { name: "Nova facção" }).click();
    await field(master, "faction-name").fill("Irmandade");
    await master.getByRole("button", { name: "Criar facção" }).click();
    await section(master, "factions").locator("h4", { hasText: "Irmandade" }).waitFor();
    const sessions = await rows("campaign_sessions");
    const [faction] = await rows("campaign_factions");
    const first = sessions.find((item) => item.sequence === 1);
    const second = sessions.find((item) => item.sequence === 2);
    await createEvent(master, { title: "Terceiro fato", date: "2026-03-12", session: second.id, faction: faction.id });
    await createEvent(master, { title: "Primeiro fato", date: "2026-02-01", session: first.id });
    await createEvent(master, { title: "Segundo fato", date: "2026-02-20", faction: faction.id });
    await openArea(master, campaign.id, "Diário");
    const events = section(master, "events").locator("li h4");
    await events.first().waitFor();
    assert.deepEqual(await events.allTextContents(), ["Primeiro fato", "Segundo fato", "Terceiro fato"]);
    assert.deepEqual(await section(master, "sessions").locator("li h4").allTextContents(), ["Chegada", "Descida"]);
    const last = section(master, "events").locator("li").filter({ has: master.locator("h4", { hasText: "Terceiro fato" }) });
    await last.getByText("Sessão: Sessão 2: Descida · Facção: Irmandade").waitFor();
    const stored = (await rows("campaign_events")).find((item) => item.title === "Terceiro fato");
    assert.deepEqual([stored.session_id, stored.faction_id], [second.id, faction.id]);
  });

  await check("ATL-01 sequência repetida mostra mensagem clara e não grava", async () => {
    await openArea(master, campaign.id, "Diário");
    await section(master, "sessions").locator("h4", { hasText: "Chegada" }).waitFor();
    await createSession(master, { sequence: 1, title: "Repetida" });
    await notice(master, "Já existe uma sessão com a sequência 1");
    assert.equal(await field(master, "session-title").inputValue(), "Repetida", "o rascunho sumiu");
    assert.equal((await rows("campaign_sessions")).length, 2);
  });

  // Duas pessoas abrem o mesmo registro; a segunda só grava depois de ver a gravação da primeira.
  async function dispute({ kind, table, listName, title, fieldName, save, other }) {
    for (const page of [master, owner]) {
      await openArea(page, campaign.id, "Diário");
      await section(page, listName).locator("h4", { hasText: title }).waitFor();
      await section(page, listName).locator("li").filter({ has: page.locator("h4", { hasText: title }) }).getByRole("button", { name: "Editar" }).click();
    }
    // A inscrição precisa estar ativa antes da primeira gravação, senão B nunca a veria.
    await notice(owner, "Sincronização: Ao vivo");
    await owner.waitForTimeout(1000);
    await field(master, fieldName).fill(`${title} revisto`);
    await master.getByRole("button", { name: save }).click();
    await section(owner, listName).locator("h4", { hasText: `${title} revisto` }).waitFor();
    await field(owner, other).fill("Texto de quem abriu antes");
    await owner.getByRole("button", { name: save }).click();
    await notice(owner, `mudou ou excluiu ${kind}`);
    assert.equal(await field(owner, other).inputValue(), "Texto de quem abriu antes", "o rascunho sumiu");
    const stored = (await rows(table)).find((item) => (item.title ?? item.name) === `${title} revisto`);
    assert.ok(stored, "a primeira gravação foi apagada");
    return stored;
  }

  await check("ATL-01 a segunda edição da mesma sessão recebe conflito e a primeira fica", async () => {
    const stored = await dispute({ kind: "esta sessão", table: "campaign_sessions", listName: "sessions", title: "Chegada", fieldName: "session-title", save: "Salvar sessão", other: "session-summary" });
    assert.equal(stored.summary, "");
  });
  await check("ATL-01 a segunda edição do mesmo evento recebe conflito e a primeira fica", async () => {
    const stored = await dispute({ kind: "este evento", table: "campaign_events", listName: "events", title: "Primeiro fato", fieldName: "event-title", save: "Salvar evento", other: "event-description" });
    assert.equal(stored.description, "");
  });
  await check("ATL-01 a segunda edição da mesma facção recebe conflito e a primeira fica", async () => {
    const stored = await dispute({ kind: "esta facção", table: "campaign_factions", listName: "factions", title: "Irmandade", fieldName: "faction-name", save: "Salvar facção", other: "faction-goal" });
    assert.equal(stored.goal, "");
  });

  await ruptureCases(campaign, rows);
}

/** Conta os tons gerados pelo Web Audio, sem depender de saída de som na máquina. */
const countTones = () => {
  window.tones = 0;
  const start = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (...args) { window.tones += 1; return start.apply(this, args); };
};

async function ruptureCases(campaign, rows) {
  const { jogador } = world.accounts;
  const player = await login(browser, config, jogador);
  await player.context().addInitScript(countTones);
  await master.context().addInitScript(countTones);
  const [faction] = await world.must(world.accounts.mestre.token, "campaign_factions", {
    method: "POST", body: { campaign_id: campaign.id, name: "Cabala", tension: 3, limit: 4 },
  });
  const card = (page) => section(page, "factions").locator("li").filter({ has: page.locator("h4", { hasText: "Cabala" }) });
  const alert = (page) => page.getByTestId("rupture-alert");
  const tones = (page) => page.evaluate(() => window.tones);
  const sound = (page) => page.getByRole("checkbox", { name: "Som" });
  const highlight = (page) => page.getByRole("checkbox", { name: "Destaque visual" });
  const open = async (page) => {
    await openArea(page, campaign.id, "Diário");
    await card(page).waitFor();
    await notice(page, "Sincronização: Ao vivo");
    await page.waitForTimeout(1000);
  };
  const tension = async (direction, value) => {
    await master.getByRole("button", { name: `${direction} tensão de Cabala` }).click();
    await card(master).getByText(`${value}/4`).waitFor();
    await card(player).getByText(`${value}/4`).waitFor();
  };
  const stored = () => rows("campaign_alert_preferences");

  await check("ATL-02 a preferência começa com som desligado, destaque ligado, e persiste só para quem escolheu", async () => {
    await open(master);
    await open(player);
    assert.deepEqual([await sound(player).isChecked(), await highlight(player).isChecked()], [false, true]);
    assert.equal(await tones(player), 0);
    await sound(player).check();
    await player.waitForFunction(() => window.tones === 1); // amostra ao ligar
    await open(player);
    assert.equal(await sound(player).isChecked(), true);
    assert.deepEqual((await stored()).map((row) => [row.user_id, row.sound, row.highlight]), [[jogador.id, true, true]]);
    assert.equal(await sound(master).isChecked(), false);
  });

  await check("ATL-02 a ruptura avisa uma vez por cruzamento, na edição local e pelo tempo real", async () => {
    await open(master);
    await open(player);
    assert.equal(await alert(player).textContent(), "");
    await tension("Aumentar", 4);
    for (const page of [master, player]) {
      await alert(page).getByText("Alerta de ruptura: Cabala.").waitFor();
      await page.waitForFunction(() => document.querySelector('li[data-alerted="true"] h4')?.textContent === "Cabala");
    }
    await player.waitForFunction(() => window.tones === 1);
    await tension("Aumentar", 5);
    await player.waitForTimeout(1500);
    assert.deepEqual([await tones(player), await tones(master)], [1, 0], "o som repetiu ou tocou para quem não ligou");
    await tension("Reduzir", 4);
    await tension("Reduzir", 3);
    assert.equal(await card(player).getAttribute("data-alerted"), "false");
    await tension("Aumentar", 4);
    await player.waitForFunction(() => window.tones === 2);
    await player.waitForTimeout(1500);
    assert.equal(await tones(player), 2);
    const [row] = await rows("campaign_factions").then((list) => list.filter((item) => item.id === faction.id));
    assert.deepEqual([row.tension, row.limit], [4, 4]);
  });

  await check("ATL-02 o carregamento com a ruptura já feita não avisa nem toca", async () => {
    await open(player);
    assert.equal(await card(player).getByText("Ruptura", { exact: true }).count(), 1);
    assert.equal(await alert(player).textContent(), "");
    assert.equal(await card(player).getAttribute("data-alerted"), "false");
    await player.locator("h2").first().click();
    assert.equal(await tones(player), 0);
  });

  await check("ATL-02 movimento reduzido tira o pulso e mantém o contorno; destaque desligado tira os dois", async () => {
    const style = () => card(player).evaluate((node) => [getComputedStyle(node).animationName !== "none", getComputedStyle(node).outlineStyle]);
    await open(master);
    await open(player);
    await tension("Reduzir", 3);
    await tension("Aumentar", 4);
    await alert(player).getByText("Alerta de ruptura").waitFor();
    assert.deepEqual(await style(), [true, "solid"]);
    await player.emulateMedia({ reducedMotion: "reduce" });
    assert.deepEqual(await style(), [false, "solid"]);
    await player.emulateMedia({ reducedMotion: "no-preference" });
    await highlight(player).uncheck();
    assert.deepEqual(await style(), [false, "none"]);
    await open(player);
    assert.equal(await highlight(player).isChecked(), false);
    await tension("Reduzir", 3);
    await tension("Aumentar", 4);
    await alert(player).getByText("Alerta de ruptura").waitFor();
    assert.deepEqual(await style(), [false, "none"]);
  });
}

try { await main(); }
catch (error) { await check("preparação", () => { throw error; }); }
finally { await browser?.close(); web?.stop(); }
summary(await world.cleanup());
