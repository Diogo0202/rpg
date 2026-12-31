// ATL-04: notas da célula, notas do alvo e ameaça só para dono e mestres, com contas reais, por todas as vias.
// Uso: set -a; . env-a; set +a; FICHAS_API_PORT=8111 node scripts/test-atl-a-celulas.mjs
// (ATL_SHOTS grava telas).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

import { apiClient, createWorld, environment, root, startApi } from "./lib/fichas-local.mjs";
import { login, openArea, playwright, reporter, startWeb, webBase } from "./lib/atl-a.mjs";

const { createClient } = createRequire(`${root}/frontend/package.json`)("@supabase/supabase-js");
const config = environment();
const world = createWorld(config, "atls");
const { check, summary } = reporter();
const SECRETS = { cell: "SIGILO-CELULA-esconderijo", target: "SIGILO-ALVO-ponto-fraco" };
const READERS = ["jogador", "convidado", "fora"];
const PUBLISHED = {
  cells: "hunter_cells?select=id,name,danger,desperation,notes,version&order=name",
  targets: "hunter_cell_targets?select=id,cell_id,name,kind,status,threat,notes&order=threat.desc",
};
let apiServer;
let api;
let web;
let browser;
let accounts;
let campaign;
let cellId;
let targetId;
let sheetId;

const rest = (role, path, options) => world.rest(accounts[role].token, path, options);
const must = (role, path, options) => world.must(accounts[role].token, path, options);
const rpc = (role, name, body) => rest(role, `rpc/${name}`, { method: "POST", body });
/** Nada do que voltou pode carregar o texto sigiloso nem um valor de ameaça. */
const clean = (value, label) => {
  const text = JSON.stringify(value ?? null);
  assert.ok(!text.includes("SIGILO"), `${label} vazou texto: ${text.slice(0, 300)}`);
  assert.ok(!/"threat":\s*\d/.test(text), `${label} vazou ameaça: ${text.slice(0, 300)}`);
};
const stored = async () => ({
  cell: (await world.must("service", `hunter_cell_secrets?cell_id=eq.${cellId}&select=notes`))[0]?.notes,
  target: (await world.must("service", `hunter_target_secrets?target_id=eq.${targetId}&select=threat,notes`))[0],
  version: (await world.must("service", `hunter_cells?id=eq.${cellId}&select=version`))[0].version,
});

async function seed() {
  const { dono } = accounts;
  const schema = { name: "Caçador", version: 1, system_key: "hunter", fields: [{ id: "nome", label: "nome", kind: "text", required: false, options: [], expression: null }, { id: "em_desespero", label: "Em Aflição", kind: "checkbox", required: false, options: [], expression: null }] };
  const [template] = await must("dono", "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: "Caçador", version: 1, status: "approved", schema, approved_at: new Date().toISOString() } });
  const [sheet] = await must("dono", "character_sheets", { method: "POST", body: { campaign_id: campaign.id, template_id: template.id, owner_id: accounts.jogador.id, name: "Mara", values: { nome: "Mara" } } });
  sheetId = sheet.id;
  cellId = randomUUID();
  await must("dono", "hunter_cells", { method: "POST", body: { id: cellId, campaign_id: campaign.id, name: "Vigília", desperation: 2 } });
  await must("mestre", "hunter_cell_members", { method: "POST", body: { cell_id: cellId, campaign_id: campaign.id, sheet_id: sheetId } });
  assert.equal((await rpc("dono", "save_hunter_cell", { p_cell_id: cellId, p_version: 1, p_patch: { notes: SECRETS.cell } })).status, 200);
  const added = await rpc("mestre", "add_hunter_target", { p_cell_id: cellId, p_name: "O Vizinho", p_kind: "alvo", p_threat: 4, p_notes: SECRETS.target });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  targetId = added.body;
}

async function databaseCases() {
  await check("PostgREST dono e mestre leem pelas consultas da tela publicada", async () => {
    for (const role of ["dono", "mestre"]) {
      const cells = (await rest(role, `${PUBLISHED.cells}&campaign_id=eq.${campaign.id}`)).body;
      const targets = (await rest(role, `${PUBLISHED.targets}&campaign_id=eq.${campaign.id}`)).body;
      assert.equal(cells[0].notes, SECRETS.cell, role);
      assert.deepEqual([targets[0].threat, targets[0].notes], [4, SECRETS.target], role);
    }
  });

  await check("PostgREST jogador e convidado abrem as mesmas consultas com nulo; select *, embutido, filtro e tabela não vazam", async () => {
    for (const role of READERS) {
      const cells = await rest(role, `${PUBLISHED.cells}&campaign_id=eq.${campaign.id}`);
      const targets = await rest(role, `${PUBLISHED.targets}&campaign_id=eq.${campaign.id}`);
      assert.deepEqual([cells.status, targets.status, cells.body.length, targets.body.length], role === "fora" ? [200, 200, 0, 0] : [200, 200, 1, 1], role);
      if (role !== "fora") {
        assert.deepEqual([cells.body[0].notes, targets.body[0].threat, targets.body[0].notes], [null, null, null], role);
        assert.equal(cells.body[0].name, "Vigília");
        assert.equal(cells.body[0].desperation, 2);
      }
      const paths = [
        "hunter_cells?select=*", "hunter_cell_targets?select=*", "hunter_cells?select=*,hunter_cell_secrets(*),hunter_cell_targets(*,hunter_target_secrets(*))",
        "hunter_cell_secrets?select=*", "hunter_target_secrets?select=*", `hunter_cells?select=id&notes=like.*SIGILO*`, "hunter_cell_targets?select=id&threat=eq.4",
      ];
      for (const path of paths) {
        const result = await rest(role, path);
        clean(result.body, `${role} ${path}`);
        if (path.includes("notes=like") || path.includes("threat=eq")) assert.deepEqual(result.body, [], `${role} descobre pelo filtro: ${path}`);
      }
      for (const name of ["notes", "threat"]) clean((await rpc(role, name, { "": { id: cellId, campaign_id: campaign.id } })).body, `${role} rpc ${name}`);
      clean((await rpc(role, "hunter_sheet_state", { p_sheet_id: sheetId })).body, `${role} estado`);
      const graphql = await fetch(`${config.url}/graphql/v1`, {
        method: "POST", headers: { apikey: config.publishable, Authorization: `Bearer ${accounts[role].token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query: "{ hunter_cell_secretsCollection { edges { node { notes } } } hunter_target_secretsCollection { edges { node { notes threat } } } hunter_cellsCollection { edges { node { name } } } }" }),
      });
      clean(await graphql.json(), `${role} graphql`);
    }
  });

  await check("RPC e tabela: jogador, convidado e fora não gravam notas nem ameaça, nem direto nem pelas funções", async () => {
    const before = await stored();
    const target = (await world.must("service", `hunter_cell_targets?id=eq.${targetId}&select=updated_at`))[0];
    for (const role of READERS) {
      const attempts = [
        await rpc(role, "save_hunter_cell", { p_cell_id: cellId, p_version: before.version, p_patch: { notes: "invasão" } }),
        await rpc(role, "add_hunter_target", { p_cell_id: cellId, p_name: "Intruso", p_kind: "alvo", p_threat: 0, p_notes: "x" }),
        await rpc(role, "save_hunter_target", { p_target_id: targetId, p_updated_at: target.updated_at, p_name: "Trocado", p_kind: "alvo", p_threat: 0, p_notes: "" }),
        await rest(role, `hunter_cell_secrets?cell_id=eq.${cellId}`, { method: "PATCH", body: { notes: "invasão" } }),
        await rest(role, `hunter_target_secrets?target_id=eq.${targetId}`, { method: "DELETE" }),
      ];
      for (const result of attempts) {
        assert.equal(result.status, 403, `${role}: ${result.status} ${JSON.stringify(result.body)}`);
        clean(result.body, `${role} recusa`);
      }
      // O que a pessoa ainda pode tentar na linha comum não mexe no que ela não vê.
      await rest(role, `hunter_cells?id=eq.${cellId}`, { method: "PATCH", body: { name: "Trocada" } });
      await rest(role, `hunter_cells?id=eq.${cellId}`, { method: "DELETE" });
    }
    assert.deepEqual(await stored(), before);
  });

  await check("RPC conflito de versão não grava e não devolve o conteúdo", async () => {
    const before = await stored();
    const stale = await rpc("mestre", "save_hunter_cell", { p_cell_id: cellId, p_version: before.version - 1, p_patch: { notes: "vencida" } });
    assert.deepEqual([stale.status, stale.body], [200, []]);
    assert.deepEqual(await stored(), before);
  });

  await check("API e sincronização do celular não levam notas nem ameaça; o histórico não as copia", async () => {
    for (const role of ["jogador", "convidado", "fora"]) {
      for (const path of [`/api/v1/hunter/sheets/${sheetId}/state`, `/api/v1/hunter/sheets/${sheetId}/pending`]) {
        clean((await api(accounts[role].token, path)).body, `${role} ${path}`);
      }
    }
    clean((await api(accounts.jogador.token, `/api/v1/hunter/sheets/${sheetId}/rolls`, { method: "POST", body: { base_pool: 3, difficulty: 1, use_desperation: true } })).body, "rolagem");
    const adjusted = await api(accounts.mestre.token, `/api/v1/hunter/cells/${cellId}/adjust`, { method: "POST", body: { operation_id: randomUUID(), danger_delta: 1, desperation_delta: 0 } });
    assert.equal(adjusted.status, 200, JSON.stringify(adjusted.body));
    clean(adjusted.body, "ajuste do mestre");
    for (const role of ["jogador", "convidado"]) {
      for (const entity of [null, "character", "campaign"]) {
        const snapshot = await rpc(role, "mobile_sync_snapshot", { p_campaign_id: campaign.id, p_entity_type: entity, p_after_id: null, p_limit: 200 });
        clean(snapshot.body, `${role} snapshot ${entity}`);
      }
      const changes = await rpc(role, "mobile_sync_changes", { p_campaign_id: campaign.id, p_cursor: 0, p_limit: 500 });
      assert.equal(changes.status, 200, JSON.stringify(changes.body));
      clean(changes.body, `${role} changes`);
      for (const table of ["hunter_events", "hunter_roll_records"]) clean((await rest(role, `${table}?select=*`)).body, `${role} ${table}`);
    }
  });

  await check("Realtime jogador inscrito em todo o schema não recebe notas nem ameaça", async () => {
    const client = createClient(config.url, config.publishable, { auth: { persistSession: false } });
    await client.realtime.setAuth(accounts.jogador.token);
    const received = [];
    const channel = client.channel(`sigilo-${randomUUID()}`).on("postgres_changes", { event: "*", schema: "public" }, (payload) => received.push(payload));
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("o Realtime não confirmou a inscrição")), 15000);
      channel.subscribe((status) => { if (status === "SUBSCRIBED") { clearTimeout(timer); resolve(); } });
    });
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const before = await stored();
    await rpc("mestre", "save_hunter_cell", { p_cell_id: cellId, p_version: before.version, p_patch: { notes: `${SECRETS.cell} de novo` } });
    // Controle: uma tabela publicada precisa chegar, senão o silêncio não prova nada.
    await must("mestre", "campaign_sessions", { method: "POST", body: { campaign_id: campaign.id, sequence: 1, title: "Controle", status: "planned" } });
    for (let attempt = 0; attempt < 60 && !received.length; attempt += 1) await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await client.removeAllChannels();
    client.realtime.disconnect();
    assert.ok(received.some((payload) => payload.table === "campaign_sessions"), "o controle não chegou pelo Realtime");
    clean(received, "realtime");
    assert.ok(!received.some((payload) => payload.table.startsWith("hunter_")));
  });

  await check("Tela publicada: o que abre e o que deixa de gravar depois da migration", async () => {
    const version = (await stored()).version;
    const save = await rest("mestre", `hunter_cells?id=eq.${cellId}&version=eq.${version}`, { method: "PATCH", body: { danger: 2, desperation: 2, notes: "" } });
    assert.equal(save.body.code, "PGRST204", JSON.stringify(save.body));
    const add = await rest("mestre", "hunter_cell_targets", { method: "POST", body: { cell_id: cellId, campaign_id: campaign.id, name: "Antigo", kind: "alvo", threat: 1, notes: "" } });
    assert.equal(add.body.code, "PGRST204", JSON.stringify(add.body));
    const status = await rest("mestre", `hunter_cell_targets?id=eq.${targetId}`, { method: "PATCH", body: { status: "vigiado" } });
    assert.equal(status.status, 200, JSON.stringify(status.body));
    assert.equal((await stored()).version, version, "a gravação recusada mudou a célula");
  });
}

const panel = (page) => page.locator('section[aria-label="Células de caçadores"]');
const open = async (role) => {
  const page = await login(browser, config, accounts[role], { reducedMotion: "reduce" });
  await openArea(page, campaign.id, "Outros roladores");
  await panel(page).locator("button[aria-pressed]", { hasText: "Vigília" }).click();
  await panel(page).getByText("O Vizinho").first().waitFor();
  return page;
};
const shot = async (page, name) => { if (process.env.ATL_SHOTS) await page.screenshot({ path: `${process.env.ATL_SHOTS}/${name}.png`, fullPage: true }); };

async function screenCases() {
  await check("Tela jogador e convidado veem a célula sem notas, sem ameaça e sem aviso de narrador", async () => {
    for (const role of ["jogador", "convidado"]) {
      const page = await login(browser, config, accounts[role], { reducedMotion: "reduce" });
      const bodies = [];
      page.on("response", (response) => { if (response.url().startsWith(config.url)) bodies.push(response.text().catch(() => "")); });
      await openArea(page, campaign.id, "Outros roladores");
      await panel(page).getByText("O Vizinho").first().waitFor();
      const text = await panel(page).innerText();
      assert.ok(!/SIGILO|ameaça|Notas|só você/i.test(text), `${role}: ${text}`);
      assert.ok(text.includes("Desesperação 2"), role);
      assert.equal(await panel(page).locator("textarea").count(), 0, role);
      for (const body of await Promise.all(bodies)) assert.ok(!body.includes("SIGILO"), `${role} recebeu o texto na rede`);
      await shot(page, `atl04-sigilo-${role}`);
    }
  });

  await check("Tela narrador vê o aviso, lê, grava notas e ameaça, e o conflito preserva o texto", async () => {
    const page = await open("mestre");
    await panel(page).getByText("Notas e ameaça: só você e os mestres leem.").waitFor();
    const form = panel(page).locator('form[aria-label="Editar célula"]');
    assert.ok((await form.getByLabel("Notas").inputValue()).includes(SECRETS.cell));
    await panel(page).getByText("ameaça 4").waitFor();
    await form.getByLabel("Notas").fill("texto do mestre");
    const current = await stored();
    await rpc("dono", "save_hunter_cell", { p_cell_id: cellId, p_version: current.version, p_patch: { notes: "texto do dono" } });
    await form.getByRole("button", { name: "Salvar célula" }).click();
    await panel(page).locator('[role="status"]', { hasText: "Nada foi sobrescrito" }).waitFor();
    await form.getByRole("alert").getByText("texto do dono").waitFor();
    assert.equal(await form.getByLabel("Notas").inputValue(), "texto do mestre");
    await form.getByRole("button", { name: "Salvar o que mudei por cima" }).click();
    await panel(page).locator('[role="status"]', { hasText: "Célula atualizada." }).waitFor();
    assert.equal((await stored()).cell, "texto do mestre");
    await panel(page).getByRole("button", { name: "editar O Vizinho" }).click();
    await panel(page).getByLabel("Ameaça do alvo").fill("2");
    await panel(page).getByLabel("Notas do alvo").fill("nova anotação");
    await panel(page).getByRole("button", { name: "Salvar alteração" }).click();
    await panel(page).locator('[role="status"]', { hasText: "Alteração salva." }).waitFor();
    assert.deepEqual((await stored()).target, { threat: 2, notes: "nova anotação" });
    const addForm = panel(page).locator("form").filter({ has: page.getByRole("button", { name: "Registrar alvo" }) });
    await addForm.getByLabel("Nome").fill("A Síndica");
    await addForm.getByLabel("Ameaça").fill("5");
    await addForm.getByRole("button", { name: "Registrar alvo" }).click();
    await panel(page).getByText("A Síndica · Antagonista · ameaça 5").waitFor();
    await shot(page, "atl04-sigilo-mestre");
  });
}

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase() });
  api = apiClient(apiServer.base);
  web = await startWeb(config, apiServer.base);
  browser = await playwright().chromium.launch();
  accounts = await world.createAccounts(["dono", "mestre", "jogador", "convidado", "fora"]);
  campaign = await world.createCampaign("Sigilo", "dono", { mestre: "master", jogador: "player", convidado: "guest" });
  await seed();
  await databaseCases();
  await screenCases();
}

let failures = [];
try {
  await main();
} catch (error) {
  console.error(error);
  if (apiServer?.log) console.error(apiServer.log());
  process.exitCode = 1;
} finally {
  await browser?.close();
  web?.stop();
  apiServer?.stop();
  failures = await world.cleanup();
  summary(failures);
}
