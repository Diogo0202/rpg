// ATL-04 e ATL-05: células e rolagens de Caçador com contas reais, na API e na tela.
// Uso: set -a; . env-a; set +a; FICHAS_API_PORT=8111 node scripts/test-atl-a-cacador.mjs
// O container do banco sai de DB_URL (ou SUPABASE_URL); ATL_DB_CONTAINER força outro.
// (ATL_ONLY filtra pelo rótulo, ATL_SHOTS grava telas).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

import { apiClient, createWorld, dbContainer, environment, startApi } from "./lib/fichas-local.mjs";
import { login, openArea, playwright, reporter, startWeb, webBase } from "./lib/atl-a.mjs";

const config = environment();
const database = dbContainer();
const world = createWorld(config, "atlc");
const { check, summary } = reporter();
const AREA = "Outros roladores";
let api;
let web;
let apiServer;
let browser;
let accounts;
let campaign;
let other;
const sheets = {};
const pages = {};

const schema = (name) => ({
  name, version: 1, system_key: "hunter",
  fields: [
    ...["nome", "impulso", "redencao", "credo"].map((id) => ({ id, label: id, kind: "text", required: false, options: [], expression: null })),
    { id: "em_desespero", label: "Em Aflição", kind: "checkbox", required: false, options: [], expression: null },
    { id: "triunfos", label: "Triunfos", kind: "collection", required: false, options: [], expression: null },
    ...["forca", "autocontrole", "resolucao", "vontade_superficial", "vontade_agravada"].map((id) => ({ id, label: id, kind: "number", required: false, options: [], expression: null })),
    { id: "vontade_max", label: "Vontade máxima", kind: "formula", required: false, options: [], expression: "autocontrole + resolucao" },
  ],
  meta_currencies: [{ id: "vontade", label: "Vontade", field: "vontade_superficial", mode: "track", max_field: "vontade_max" }],
});

async function template(campaignId, role) {
  const account = accounts[role];
  const [saved] = await world.must(account.token, "system_templates", {
    method: "POST",
    body: { campaign_id: campaignId, owner_id: account.id, name: `Caçador ${campaignId.slice(0, 8)}`, version: 1, status: "approved", schema: schema(`Caçador ${campaignId.slice(0, 8)}`), approved_at: new Date().toISOString() },
  });
  return saved;
}

async function sheet(campaignId, templateId, creator, owner, name) {
  const [saved] = await world.must(accounts[creator].token, "character_sheets", {
    method: "POST",
    body: {
      campaign_id: campaignId, template_id: templateId, owner_id: accounts[owner].id, name,
      values: { nome: name, forca: 5, autocontrole: 4, resolucao: 4, vontade_superficial: 0, vontade_agravada: 0, em_desespero: false, impulso: "Curiosidade", triunfos: ["Arsenal"] },
    },
  });
  return saved;
}

const service = (path) => world.must("service", path);
const one = async (path) => (await service(path))[0];
const cellRow = (id) => one(`hunter_cells?id=eq.${id}&select=*`);
const notesOf = async (id) => (await one(`hunter_cell_secrets?cell_id=eq.${id}&select=notes`))?.notes ?? "";
const targetRows = () => service(`hunter_cell_targets?campaign_id=eq.${campaign.id}&select=id,name,status,updated_at,hunter_target_secrets(threat,notes)`);
const targetNotes = async () => [(await targetRows())[0].hunter_target_secrets].flat()[0]?.notes;
const saveCell = async (token, id, patch) => world.must(token, "rpc/save_hunter_cell", { method: "POST", body: { p_cell_id: id, p_version: (await cellRow(id)).version, p_patch: patch } });
/** Grava as notas do alvo como outra pessoa faria, com a versão atual. */
const saveTarget = async (token, threat, notes) => {
  const [target] = await targetRows();
  const stored = await one(`hunter_cell_targets?id=eq.${target.id}&select=kind`);
  return world.must(token, "rpc/save_hunter_target", { method: "POST", body: { p_target_id: target.id, p_updated_at: target.updated_at, p_name: target.name, p_kind: stored.kind, p_threat: threat, p_notes: notes } });
};
const sheetValues = async (id) => (await one(`character_sheets?id=eq.${id}&select=values`)).values;
const roll = (role, sheetId, body) => api(accounts[role].token, `/api/v1/hunter/sheets/${sheetId}/rolls`, { method: "POST", body });
const post = (role, path, body) => api(accounts[role].token, `/api/v1/hunter/${path}`, { method: "POST", body });

/** Os dados são do servidor: rola até sair o caso pedido. */
async function rollUntil(role, sheetId, body, wanted) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const result = await roll(role, sheetId, body);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    if (wanted(result.body)) return result.body;
  }
  throw new Error("o caso não saiu em 80 rolagens");
}

/** Célula com dois membros, um alvo e um vínculo, criada pelo mestre pelo PostgREST. */
async function makeCell(name, extra = {}) {
  const { mestre } = accounts;
  const id = randomUUID();
  await world.must(mestre.token, "hunter_cells", { method: "POST", body: { id, campaign_id: campaign.id, name, ...extra } });
  await saveCell(mestre.token, id, { notes: "inicial" });
  return id;
}

async function apiCases() {
  const { dono, mestre } = accounts;
  const tables = ["hunter_cells", "hunter_cell_members", "hunter_cell_targets", "hunter_cell_bonds"];
  let cellId;
  const columns = { hunter_cells: "*,notes", hunter_cell_targets: "*,notes,threat" };
  const read = async (role) => Promise.all(tables.map(async (table) => (await world.rest(accounts[role].token, `${table}?${table === "hunter_cells" ? "id" : "cell_id"}=eq.${cellId}&select=${columns[table] ?? "*"}`)).body));

  await check("ATL-04 API célula completa criada pelo mestre, editada pelo dono e relida pelos cinco com conta", async () => {
    cellId = await makeCell("Vigília", { desperation: 1 });
    await world.must(mestre.token, "hunter_cell_members", { method: "POST", body: [{ cell_id: cellId, campaign_id: campaign.id, sheet_id: sheets.jogador.id, role: "líder" }, { cell_id: cellId, campaign_id: campaign.id, sheet_id: sheets.jogador2.id, role: "" }] });
    const [target] = await world.must(mestre.token, "hunter_cell_targets", { method: "POST", body: { cell_id: cellId, campaign_id: campaign.id, name: "O Vizinho" } });
    await world.must(mestre.token, "hunter_cell_bonds", { method: "POST", body: { cell_id: cellId, campaign_id: campaign.id, from_sheet_id: sheets.jogador.id, to_target_id: target.id, kind: "suspeita" } });
    const patch = (path, body) => world.must(dono.token, path, { method: "PATCH", body });
    await saveCell(dono.token, cellId, { notes: "editada pelo dono" });
    await patch(`hunter_cell_members?cell_id=eq.${cellId}&sheet_id=eq.${sheets.jogador2.id}`, { role: "batedor" });
    await saveTarget(dono.token, 4, "visto na ponte");
    await patch(`hunter_cell_bonds?cell_id=eq.${cellId}`, { description: "sumiu à noite" });
    for (const role of ["dono", "mestre", "jogador", "jogador2", "convidado"]) {
      const [cells, members, targets, bonds] = await read(role);
      const manager = role === "dono" || role === "mestre";
      assert.equal(cells[0].notes, manager ? "editada pelo dono" : null, role);
      assert.deepEqual(members.map((item) => item.role).sort(), ["batedor", "líder"], role);
      assert.deepEqual([targets[0].threat, targets[0].notes], manager ? [4, "visto na ponte"] : [null, null], role);
      assert.equal(bonds[0].description, "sumiu à noite", role);
    }
    assert.deepEqual(await read("fora"), [[], [], [], []]);
  });

  await check("ATL-04 API jogador, segundo jogador, convidado e conta de fora não criam, mudam nem apagam", async () => {
    const before = await read("dono");
    for (const role of ["jogador", "jogador2", "convidado", "fora"]) {
      const token = accounts[role].token;
      const created = await world.rest(token, "hunter_cells", { method: "POST", body: { campaign_id: campaign.id, name: `Invasão ${role}` } });
      assert.equal(created.status, 403, role);
      for (const table of tables) {
        const filter = `${table}?${table === "hunter_cells" ? "id" : "cell_id"}=eq.${cellId}`;
        const changed = await world.rest(token, filter, { method: "PATCH", body: table === "hunter_cell_members" ? { role } : table === "hunter_cell_bonds" ? { description: role } : { name: role } });
        assert.deepEqual(changed.body, [], `${role} alterou ${table}`);
        const removed = await world.rest(token, filter, { method: "DELETE" });
        assert.deepEqual(removed.body, [], `${role} apagou ${table}`);
      }
    }
    assert.deepEqual(await read("dono"), before);
    assert.equal((await service(`hunter_cells?campaign_id=eq.${campaign.id}&select=id`)).length, 1);
  });

  await check("ATL-04 API o banco recusa ficha, célula e alvo de outra campanha", async () => {
    const otherCell = randomUUID();
    await world.must(accounts.fora.token, "hunter_cells", { method: "POST", body: { id: otherCell, campaign_id: other.id, name: "Alheia" } });
    const [otherTarget] = await world.must(accounts.fora.token, "hunter_cell_targets", { method: "POST", body: { cell_id: otherCell, campaign_id: other.id, name: "Alvo alheio" } });
    const attempts = [
      ["hunter_cell_members", { sheet_id: sheets.fora.id }],
      ["hunter_cell_bonds", { from_sheet_id: sheets.jogador.id, to_sheet_id: sheets.fora.id, kind: "divida" }],
      ["hunter_cell_bonds", { from_sheet_id: sheets.fora.id, to_sheet_id: sheets.jogador.id, kind: "divida" }],
      ["hunter_cell_bonds", { from_sheet_id: sheets.jogador.id, to_target_id: otherTarget.id, kind: "divida" }],
    ];
    for (const [table, body] of attempts) {
      const result = await world.rest(mestre.token, table, { method: "POST", body: { cell_id: cellId, campaign_id: campaign.id, ...body } });
      assert.equal(result.body.code, "23503", `${table} ${JSON.stringify(body)}: ${JSON.stringify(result.body)}`);
    }
    assert.equal((await service(`hunter_cell_members?cell_id=eq.${cellId}&select=sheet_id`)).length, 2);
    assert.equal((await service(`hunter_cell_bonds?cell_id=eq.${cellId}&select=id`)).length, 1);
  });

  await check("ATL-04 API gravação com versão vencida não toca a célula", async () => {
    const stored = await cellRow(cellId);
    const notes = await notesOf(cellId);
    const stale = await world.must(mestre.token, "rpc/save_hunter_cell", { method: "POST", body: { p_cell_id: cellId, p_version: stored.version - 1, p_patch: { notes: "vencida" } } });
    assert.deepEqual(stale, []);
    assert.equal(await notesOf(cellId), notes);
  });

  const mine = () => sheets.jogador.id;
  const danger = async () => (await cellRow(cellId)).danger;

  await check("ATL-05 API sucesso com 1 em Desesperação, Forçar a Barra sobe o Perigo uma vez só", async () => {
    await world.must(mestre.token, `hunter_cells?id=eq.${cellId}`, { method: "PATCH", body: { desperation: 5, danger: 0 } });
    const result = await rollUntil("jogador", mine(), { base_pool: 10, difficulty: 1, use_desperation: true }, (body) => body.success && body.desperation_ones > 0);
    assert.equal(result.desperation_dice.length, 5, "os dados de Desesperação vêm da célula");
    assert.deepEqual(result.choices, ["overreach", "despair"]);
    for (const role of ["jogador2", "dono", "mestre", "convidado", "fora"]) {
      const refused = await post(role, `rolls/${result.roll_id}/resolve`, { choice: "overreach" });
      assert.equal(refused.status, 403, `${role} resolveu a rolagem de outra pessoa`);
    }
    const before = await danger();
    const first = await post("jogador", `rolls/${result.roll_id}/resolve`, { choice: "overreach" });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const expected = Math.min(5, before + result.desperation_ones);
    assert.equal(await danger(), expected);
    assert.equal((await post("jogador", `rolls/${result.roll_id}/resolve`, { choice: "overreach" })).status, 200);
    assert.equal(await danger(), expected, "a repetição subiu o Perigo");
    assert.equal((await post("jogador", `rolls/${result.roll_id}/resolve`, { choice: "despair" })).status, 409);
    assert.equal((await service(`hunter_events?roll_id=eq.${result.roll_id}&select=id`)).length, 1);
  });

  await check("ATL-05 API falha com 1 entra em Aflição na hora; Triunfo continua; Redenção aprovada encerra", async () => {
    const before = await danger();
    const result = await rollUntil("jogador", mine(), { base_pool: 1, difficulty: 69, use_desperation: true }, (body) => body.desperation_ones > 0);
    assert.equal(result.resolution, "despair");
    assert.deepEqual(result.choices, []);
    assert.equal(result.can_reroll, false);
    assert.equal((await sheetValues(mine())).em_desespero, true);
    assert.equal(await danger(), before);
    const blocked = await roll("jogador", mine(), { base_pool: 2, difficulty: 1, use_desperation: true });
    assert.equal(blocked.status, 409, JSON.stringify(blocked.body));
    const edge = await roll("jogador", mine(), { base_pool: 2, difficulty: 1, use_desperation: false, edge: "Arsenal" });
    assert.equal(edge.status, 200, JSON.stringify(edge.body));
    const asked = await post("jogador", `sheets/${mine()}/redemption`, { note: "cumpri o Ímpeto" });
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    const redemption = await one(`hunter_redemptions?sheet_id=eq.${mine()}&status=eq.pending&select=id`);
    assert.equal((await post("jogador", `redemptions/${redemption.id}/decision`, { approve: true, note: "" })).status, 403);
    assert.equal((await post("mestre", `redemptions/${redemption.id}/decision`, { approve: true, note: "" })).status, 200);
    assert.equal((await sheetValues(mine())).em_desespero, false);
  });

  await check("ATL-05 API rerrolagem gasta 1 de Força de Vontade uma vez, mesmo repetida", async () => {
    const result = await rollUntil("jogador", mine(), { base_pool: 4, difficulty: 1, use_desperation: false }, () => true);
    const spent = (await sheetValues(mine())).vontade_superficial;
    for (const role of ["jogador2", "mestre", "fora"]) {
      assert.equal((await post(role, `rolls/${result.roll_id}/reroll`, { indices: [0] })).status, 403, role);
    }
    const [first, second] = await Promise.all([0, 1].map(() => post("jogador", `rolls/${result.roll_id}/reroll`, { indices: [0, 1] })));
    assert.deepEqual([first.status, second.status].sort(), [200, 409]);
    assert.equal((await post("jogador", `rolls/${result.roll_id}/reroll`, { indices: [2] })).status, 409);
    assert.equal((await sheetValues(mine())).vontade_superficial, spent + 1);
  });

  await check("ATL-05 API ajuste de Perigo repetido com a mesma operação vale uma vez", async () => {
    await world.must(mestre.token, `hunter_cells?id=eq.${cellId}`, { method: "PATCH", body: { danger: 1 } });
    const body = { operation_id: randomUUID(), danger_delta: 1, desperation_delta: 0 };
    assert.equal((await post("jogador", `cells/${cellId}/adjust`, body)).status, 403);
    for (let i = 0; i < 2; i += 1) assert.equal((await post("mestre", `cells/${cellId}/adjust`, body)).status, 200);
    assert.equal(await danger(), 2);
  });

  const pendingOf = async (role, sheetId) => api(accounts[role].token, `/api/v1/hunter/sheets/${sheetId}/pending`);
  const calm = async (sheetId) => {
    await world.must(mestre.token, `character_sheets?id=eq.${sheetId}`, { method: "PATCH", body: { values: { ...(await sheetValues(sheetId)), em_desespero: false } } });
    await world.must(mestre.token, `hunter_cells?id=eq.${cellId}`, { method: "PATCH", body: { desperation: 5, danger: 0 } });
  };

  await check("ATL-05 API escolha pendente: o banco recusa nova rolagem, quem não rolou não decide, repetir não sobe o Perigo", async () => {
    await calm(mine());
    assert.deepEqual((await pendingOf("jogador", mine())).body, { pending: null });
    const result = await openChoice("jogador", mine());
    const found = (await pendingOf("jogador", mine())).body.pending;
    assert.deepEqual([found.roll_id, found.choices, found.can_reroll], [result.roll_id, ["overreach", "despair"], true]);
    for (const role of ["jogador", "mestre", "dono"]) {
      const refused = await roll(role, mine(), { base_pool: 2, difficulty: 1, use_desperation: false });
      assert.equal(refused.status, 409, `${role}: ${JSON.stringify(refused.body)}`);
      assert.match(refused.body.detail, /pendente/);
    }
    const direct = await world.rest(accounts.jogador.token, "rpc/record_hunter_roll", { method: "POST", body: { p_sheet_id: mine(), p_base_pool: 2, p_difficulty: 1 } });
    assert.equal(direct.body.code, "HU001", JSON.stringify(direct.body));
    const seen = (await pendingOf("mestre", mine())).body.pending;
    assert.deepEqual([seen.roll_id, seen.choices, seen.can_reroll], [result.roll_id, [], false]);
    for (const role of ["jogador2", "convidado", "fora"]) assert.equal((await pendingOf(role, mine())).status, 403, role);
    for (const role of ["mestre", "dono", "jogador2", "convidado", "fora"]) {
      assert.equal((await post(role, `rolls/${result.roll_id}/resolve`, { choice: "despair" })).status, 403, role);
    }
    for (let i = 0; i < 2; i += 1) assert.equal((await post("jogador", `rolls/${result.roll_id}/resolve`, { choice: "overreach" })).status, 200);
    assert.equal(await danger(), Math.min(5, result.desperation_ones));
    assert.deepEqual((await pendingOf("jogador", mine())).body, { pending: null });
    assert.equal((await roll("jogador", mine(), { base_pool: 2, difficulty: 1, use_desperation: false })).status, 200);
  });

  await check("ATL-05 API rolagem simultânea espera a primeira e é recusada", async () => {
    await calm(mine());
    const first = holdFirstRoll(accounts.jogador.id, mine());
    await first.started;
    const second = await roll("jogador", mine(), { base_pool: 2, difficulty: 1, use_desperation: false });
    await first.done;
    assert.equal(second.status, 409, `a segunda rolagem passou: ${JSON.stringify(second.body)}`);
    const found = (await pendingOf("jogador", mine())).body.pending;
    assert.equal((await post("jogador", `rolls/${found.roll_id}/resolve`, { choice: "overreach" })).status, 200);
    for (let round = 0; round < 5; round += 1) {
      await calm(mine());
      const before = (await service(`hunter_roll_records?sheet_id=eq.${mine()}&select=id&resolution=is.null&blocks_until_resolved=is.true`)).length;
      await Promise.all(Array.from({ length: 6 }, () => roll("jogador", mine(), { base_pool: 8, difficulty: 1, use_desperation: true })));
      const open = (await service(`hunter_roll_records?sheet_id=eq.${mine()}&select=id,outcome&resolution=is.null&blocks_until_resolved=is.true`))
        .filter((row) => row.outcome.desperation_ones > 0);
      assert.ok(open.length <= 1, `${open.length} escolhas abertas (antes: ${before})`);
      for (const row of open) await post("jogador", `rolls/${row.id}/resolve`, { choice: "overreach" });
    }
  });

  await world.must(mestre.token, `hunter_cells?id=eq.${cellId}`, { method: "DELETE" });
}

/** Rola até abrir uma escolha; para no primeiro sucesso com 1. */
const openChoice = (role, sheetId) => rollUntil(role, sheetId, { base_pool: 10, difficulty: 1, use_desperation: true }, (body) => body.success && body.desperation_ones > 0);

/**
 * Uma transação do próprio banco rola até abrir a escolha e só grava 3 s depois, como uma rolagem lenta.
 * `started` resolve quando a rolagem já está feita e ainda não gravada.
 */
function holdFirstRoll(userId, sheetId) {
  const sql = `begin;
select set_config('request.jwt.claim.sub', '${userId}', true);
do $$ begin
  for attempt in 1..80 loop
    perform public.record_hunter_roll('${sheetId}', 10, 1, true);
    exit when private.hunter_pending_roll_id('${sheetId}') is not null;
  end loop;
end $$;
\\echo rolled
select pg_sleep(3);
commit;
`;
  const child = spawn("docker", ["exec", "-i", database, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"]);
  let out = "";
  let errors = "";
  let begun;
  const started = new Promise((resolve) => { begun = resolve; });
  child.stdout.on("data", (chunk) => { out += chunk; if (out.includes("rolled")) begun(); });
  child.stderr.on("data", (chunk) => { errors += chunk; });
  const done = new Promise((resolve, reject) => child.on("close", (code) => { begun(); if (code) reject(new Error(errors)); else resolve(); }));
  child.stdin.end(sql);
  return { started, done };
}

const panel = (page) => page.locator('section[aria-label="Células de caçadores"]');
const status = (page, text) => panel(page).locator('[role="status"]', { hasText: text }).waitFor();
const cellForm = (page) => panel(page).locator('form[aria-label="Editar célula"]');
const shot = async (page, name) => { if (process.env.ATL_SHOTS) await page.screenshot({ path: `${process.env.ATL_SHOTS}/${name}.png`, fullPage: true }); };

async function openCells(page, name) {
  await openArea(page, campaign.id, AREA);
  if (name) await panel(page).locator("button[aria-pressed]", { hasText: name }).click();
  else await panel(page).getByRole("heading", { name: "Células da campanha" }).waitFor();
}

async function uiCases() {
  const { mestre, dono } = accounts;
  const master = pages.mestre = await login(browser, config, mestre, { reducedMotion: "reduce" });
  const cellName = "Plantão";
  const stored = async () => one(`hunter_cells?campaign_id=eq.${campaign.id}&select=*`);
  const rows = (table) => service(`${table}?campaign_id=eq.${campaign.id}&select=*`);

  await check("ATL-04 tela o mestre cria a célula com membros, alvo e vínculo, edita tudo e relê", async () => {
    await openCells(master);
    await panel(master).getByLabel("Nova célula").fill(cellName);
    await panel(master).getByRole("button", { name: "Criar", exact: true }).click();
    await status(master, "Célula criada.");
    for (const role of ["jogador", "jogador2"]) {
      await panel(master).getByLabel("Ficha").selectOption(sheets[role].id);
      await panel(master).getByRole("button", { name: "Incluir" }).click();
      await panel(master).getByRole("button", { name: `editar ${sheets[role].name}` }).waitFor();
    }
    const targetForm = panel(master).locator("form").filter({ has: master.getByRole("button", { name: "Registrar alvo" }) });
    await targetForm.getByLabel("Nome").fill("A Síndica");
    await targetForm.getByRole("button", { name: "Registrar alvo" }).click();
    await panel(master).getByRole("button", { name: "editar A Síndica" }).waitFor();
    const [target] = await rows("hunter_cell_targets");
    const bondForm = panel(master).locator("form").filter({ has: master.getByRole("button", { name: "Registrar vínculo" }) });
    await bondForm.locator("select").nth(0).selectOption(sheets.jogador.id);
    await bondForm.locator("select").nth(1).selectOption(`target:${target.id}`);
    await panel(master).getByRole("button", { name: "Registrar vínculo" }).click();
    await status(master, "Vínculo registrado.");

    await cellForm(master).getByLabel("Nome da célula").fill(`${cellName} da Ponte`);
    await cellForm(master).getByLabel("Notas").fill("rondas às terças");
    await cellForm(master).getByRole("button", { name: "Salvar célula" }).click();
    await status(master, "Célula atualizada.");
    await panel(master).getByRole("button", { name: `editar ${sheets.jogador.name}` }).click();
    await panel(master).getByLabel(`Papel de ${sheets.jogador.name}`).fill("rastreadora");
    await panel(master).getByRole("button", { name: "Salvar alteração" }).click();
    await panel(master).getByText(`${sheets.jogador.name} · rastreadora`).waitFor();
    await panel(master).getByRole("button", { name: "editar A Síndica" }).click();
    await panel(master).getByLabel("Nome do alvo").fill("A Síndica do 4º");
    await panel(master).getByLabel("Ameaça do alvo").fill("3");
    await panel(master).getByLabel("Notas do alvo").fill("tem as chaves");
    await panel(master).getByRole("button", { name: "Salvar alteração" }).click();
    await panel(master).getByRole("button", { name: "editar A Síndica do 4º" }).waitFor();
    await panel(master).getByRole("button", { name: /^editar vínculo/ }).click();
    await panel(master).getByLabel("Tipo do vínculo").selectOption("divida");
    await panel(master).getByLabel("Descrição do vínculo").fill("deve um favor");
    await panel(master).getByRole("button", { name: "Salvar alteração" }).click();
    await panel(master).getByText("Dívida · deve um favor").waitFor();

    await openCells(master, `${cellName} da Ponte`);
    await panel(master).getByText("A Síndica do 4º · Antagonista · ameaça 3").waitFor();
    assert.equal(await cellForm(master).getByLabel("Notas").inputValue(), "rondas às terças");
    assert.deepEqual([(await stored()).name, await targetNotes(), (await rows("hunter_cell_bonds"))[0].kind], [`${cellName} da Ponte`, "tem as chaves", "divida"]);
    await shot(master, "atl04-mestre");
  });

  await check("ATL-04 tela conflito na célula preserva o texto e não desfaz a gravação da outra pessoa", async () => {
    await openCells(master, "da Ponte");
    await cellForm(master).getByLabel("Notas").fill("texto do mestre");
    const current = await stored();
    await saveCell(dono.token, current.id, { danger: 3, notes: "texto do dono" });
    await cellForm(master).getByRole("button", { name: "Salvar célula" }).click();
    await status(master, "Nada foi sobrescrito");
    await cellForm(master).getByRole("alert").getByText("texto do dono").waitFor();
    assert.equal(await cellForm(master).getByLabel("Notas").inputValue(), "texto do mestre", "o rascunho sumiu");
    assert.equal(await notesOf(current.id), "texto do dono");
    await cellForm(master).getByRole("button", { name: "Salvar o que mudei por cima" }).click();
    await status(master, "Célula atualizada.");
    const after = await stored();
    assert.deepEqual([await notesOf(after.id), after.danger], ["texto do mestre", 3], "o Perigo do dono foi desfeito");
  });

  await check("ATL-04 tela conflito no alvo preserva o formulário", async () => {
    await openCells(master, "da Ponte");
    await panel(master).getByRole("button", { name: "editar A Síndica do 4º" }).click();
    await panel(master).getByLabel("Notas do alvo").fill("anotação do mestre");
    await saveTarget(dono.token, 3, "anotação do dono");
    await panel(master).getByRole("button", { name: "Salvar alteração" }).click();
    await status(master, "Nada foi sobrescrito");
    assert.equal(await panel(master).getByLabel("Notas do alvo").inputValue(), "anotação do mestre");
    assert.equal(await targetNotes(), "anotação do dono");
    await panel(master).getByRole("button", { name: "Salvar por cima" }).click();
    await status(master, "Alteração salva.");
    assert.equal(await targetNotes(), "anotação do mestre");
  });

  await check("ATL-04 tela nome de célula repetido não apaga o que foi digitado", async () => {
    await openCells(master, "da Ponte");
    await panel(master).getByLabel("Nova célula").fill(`${cellName} da Ponte`);
    await panel(master).getByRole("button", { name: "Criar", exact: true }).click();
    await status(master, "Já existe um registro assim");
    assert.equal(await panel(master).getByLabel("Nova célula").inputValue(), `${cellName} da Ponte`);
  });

  await check("ATL-04 tela dono e mestre editam; jogador, segundo jogador e convidado só leem; fora não vê", async () => {
    for (const role of ["jogador", "jogador2", "convidado"]) {
      const page = pages[role] = await login(browser, config, accounts[role], { reducedMotion: "reduce" });
      await openCells(page, "da Ponte");
      await panel(page).getByText("A Síndica do 4º").first().waitFor();
      assert.equal(await panel(page).getByText("texto do mestre").count(), 0, `${role} vê as notas`);
      assert.equal(await panel(page).getByRole("button", { name: /Salvar|editar|remover|Excluir|Criar|Incluir|Registrar|Perigo|Desesperação [+−]/ }).count()
        - await panel(page).locator("button[aria-pressed]").count(), 0, `${role} vê botões de edição`);
    }
    const owner = pages.dono = await login(browser, config, dono);
    await openCells(owner, "da Ponte");
    await cellForm(owner).getByRole("button", { name: "Salvar célula" }).waitFor();
    const outsider = await login(browser, config, accounts.fora);
    await outsider.goto(`${webBase()}/app/campaign/${campaign.id}`, { waitUntil: "networkidle" });
    assert.equal(await outsider.getByText("da Ponte").count(), 0);
    assert.equal(await outsider.getByText("A Síndica do 4º").count(), 0);
  });

  const player = () => pages.jogador;
  const rollerPage = async () => {
    await openArea(player(), campaign.id, AREA);
    await player().getByLabel("Personagem da sessão").selectOption(sheets.jogador.id);
    await player().getByRole("heading", { name: "Célula e consequências" }).waitFor();
    await player().getByText(/Célula .*da Ponte/).first().waitFor();
  };
  const card = () => player().locator('article[aria-label="Consequências do Caçador"]');
  const rollOnScreen = async (difficulty, wanted) => {
    await player().getByLabel("Dificuldade").fill(String(difficulty));
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const answered = player().waitForResponse((response) => /\/sheets\/[^/]+\/rolls$/.test(response.url()) && response.request().method() === "POST");
      await player().getByRole("button", { name: "Rolar", exact: true }).click();
      const body = await (await answered).json();
      await player().getByRole("button", { name: "Rolar", exact: true }).waitFor();
      const tray = player().getByRole("dialog", { name: "Rolagem de dados" });
      if (await tray.count()) { await player().keyboard.press("Escape"); await tray.waitFor({ state: "detached" }); }
      if (wanted(body)) return body;
    }
    throw new Error("o caso não saiu em 80 rolagens");
  };

  await check("ATL-05 tela Forçar a Barra sobe o Perigo no cartão e no painel; rerrolagem gasta Vontade", async () => {
    const current = await stored();
    await world.must(mestre.token, `hunter_cells?id=eq.${current.id}`, { method: "PATCH", body: { danger: 0, desperation: 5 } });
    await world.must(mestre.token, `character_sheets?id=eq.${sheets.jogador.id}`, {
      method: "PATCH", body: { values: { ...(await sheetValues(sheets.jogador.id)), forca: 10, vontade_superficial: 0 } },
    });
    await rollerPage();
    await player().getByLabel(/Somar 5 dado/).check();
    const result = await rollOnScreen(1, (body) => body.success && body.desperation_ones > 0);
    await card().getByRole("button", { name: /Forçar a Barra/ }).click();
    const expected = Math.min(5, result.desperation_ones);
    await card().getByText("Jogador escolheu Forçar a Barra.").waitFor();
    await card().getByText(new RegExp(`Perigo ${expected}`)).waitFor();
    await panel(player()).locator("button[aria-pressed]", { hasText: `Perigo ${expected}` }).waitFor();
    assert.equal((await stored()).danger, expected);

    await player().getByLabel(/Somar 5 dado/).uncheck();
    await rollOnScreen(1, () => true);
    await card().getByRole("checkbox").first().check();
    await card().getByRole("button", { name: /Rerrolar 1 dado/ }).click();
    await card().getByRole("button", { name: /Rerrolar/ }).waitFor({ state: "detached" });
    assert.equal((await sheetValues(sheets.jogador.id)).vontade_superficial, 1);
    await shot(player(), "atl05-jogador");
  });

  const resolveButton = () => card().getByRole("button", { name: /Forçar a Barra/ });
  const rollButton = () => player().getByRole("button", { name: "Rolar", exact: true });
  const openRows = async (sheetId) => (await service(`hunter_roll_records?sheet_id=eq.${sheetId}&resolution=is.null&blocks_until_resolved=is.true&select=id,outcome`))
    .filter((row) => row.outcome.desperation_ones > 0);

  await check("ATL-05 tela a pendência volta ao recarregar, ao trocar de ficha e em outra aba; repetir não sobe o Perigo", async () => {
    const extra = await sheet(campaign.id, (await one(`character_sheets?id=eq.${sheets.jogador.id}&select=template_id`)).template_id, "mestre", "jogador", "Mara reserva");
    const current = await stored();
    await world.must(mestre.token, `hunter_cells?id=eq.${current.id}`, { method: "PATCH", body: { danger: 0, desperation: 5 } });
    const result = await openChoice("jogador", sheets.jogador.id);
    await rollerPage();
    await resolveButton().waitFor();
    await player().reload({ waitUntil: "networkidle" });
    await rollerPage();
    await resolveButton().waitFor();
    await card().getByText("Escolha pendente:").waitFor();
    await player().getByLabel("Personagem da sessão").selectOption(extra.id);
    await resolveButton().waitFor({ state: "detached" });
    await player().getByLabel("Personagem da sessão").selectOption(sheets.jogador.id);
    await resolveButton().waitFor();
    const tab = await player().context().newPage();
    await openArea(tab, campaign.id, AREA);
    await tab.getByLabel("Personagem da sessão").selectOption(sheets.jogador.id);
    const tabButton = tab.locator('article[aria-label="Consequências do Caçador"]').getByRole("button", { name: /Forçar a Barra/ });
    await tabButton.waitFor();
    await resolveButton().click();
    await card().getByText("Jogador escolheu Forçar a Barra.").waitFor();
    await tabButton.click();
    await tabButton.waitFor({ state: "detached" });
    await tab.close();
    assert.equal((await stored()).danger, Math.min(5, result.desperation_ones), "a repetição subiu o Perigo");
    assert.equal((await openRows(sheets.jogador.id)).length, 0);
  });

  await check("ATL-05 tela rolagem recusada explica e leva à pendência; o mestre vê sem decidir", async () => {
    await rollerPage();
    await resolveButton().waitFor({ state: "detached" });
    await openChoice("jogador", sheets.jogador.id);
    await rollButton().click();
    await player().getByText("Há uma escolha de Desesperação pendente nesta ficha. Decida").waitFor();
    await resolveButton().waitFor();
    await player().waitForFunction(() => document.activeElement?.id === "hunter-consequences");
    await player().getByRole("button", { name: "Ir para a pendência" }).click();
    assert.equal((await openRows(sheets.jogador.id)).length, 1, "a recusa gravou rolagem");
    await openArea(master, campaign.id, AREA);
    await master.getByLabel("Personagem da sessão").selectOption(sheets.jogador.id);
    const seen = master.locator('article[aria-label="Consequências do Caçador"]');
    await seen.getByText("Outra pessoa rolou e ainda não escolheu.").waitFor();
    assert.equal(await seen.getByRole("button", { name: /Forçar a Barra|Falhar|Rerrolar/ }).count(), 0);
    await resolveButton().click();
    await card().getByText("Jogador escolheu Forçar a Barra.").waitFor();
  });

  await check("ATL-05 tela falha com 1 leva à Aflição e o texto não nega os Triunfos", async () => {
    await rollerPage();
    await player().getByLabel(/Somar 5 dado/).check();
    await rollOnScreen(69, (body) => body.desperation_ones > 0);
    await card().getByText("O caçador entrou em Aflição.").waitFor();
    await card().getByText("Em Aflição: sem dados de Desesperação").waitFor();
    assert.equal(await card().locator("li", { hasText: "Triunfos: Arsenal" }).getAttribute("data-on"), "true");
    await player().getByText("Triunfos e Distinções continuam disponíveis").waitFor();
    assert.equal(await player().getByLabel(/Somar 5 dado/).isDisabled(), true);
    assert.equal((await sheetValues(sheets.jogador.id)).em_desespero, true);
  });

  await check("ATL-04 tela o mestre remove vínculo, alvo, membro e exclui a célula", async () => {
    await openCells(master, "da Ponte");
    await panel(master).getByRole("button", { name: /^remover vínculo/ }).click();
    await status(master, "Vínculo removido.");
    await panel(master).getByRole("button", { name: "remover A Síndica do 4º" }).click();
    await status(master, "Alvo removido.");
    await panel(master).getByRole("button", { name: `remover ${sheets.jogador2.name}` }).click();
    await status(master, "Membro removido.");
    assert.deepEqual([(await rows("hunter_cell_bonds")).length, (await rows("hunter_cell_targets")).length, (await rows("hunter_cell_members")).length], [0, 0, 1]);
    master.once("dialog", (dialog) => void dialog.accept());
    await panel(master).getByRole("button", { name: "Excluir célula" }).click();
    await status(master, "Célula excluída.");
    await panel(master).getByText("Nenhuma célula registrada.").waitFor();
    assert.equal((await rows("hunter_cells")).length, 0);
  });
}

async function main() {
  apiServer = await startApi(config, { webOrigin: webBase() });
  api = apiClient(apiServer.base);
  web = await startWeb(config, apiServer.base);
  browser = await playwright().chromium.launch();
  accounts = await world.createAccounts(["dono", "mestre", "jogador", "jogador2", "convidado", "fora"]);
  campaign = await world.createCampaign("celulas", "dono", { mestre: "master", jogador: "player", jogador2: "player", convidado: "guest" });
  other = await world.createCampaign("alheia", "fora", {});
  const own = await template(campaign.id, "dono");
  for (const [role, name] of [["jogador", "Mara"], ["jogador2", "Davi"]]) sheets[role] = await sheet(campaign.id, own.id, "dono", role, name);
  sheets.fora = await sheet(other.id, (await template(other.id, "fora")).id, "fora", "fora", "Alheia");
  await apiCases();
  await uiCases();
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
