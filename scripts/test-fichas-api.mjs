// Fichas modulares (frente A) contra o Supabase local: Auth, PostgREST e API reais.
// Uso: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_SERVICE_ROLE_KEY no ambiente.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

import {
  ROLES, apiClient, createSheet, createTemplate, createWorld, environment, portraitPath, root, startApi, templateSchema,
} from "./lib/fichas-local.mjs";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { ringCases } from "../frontend/tests/one-ring-parity.mjs";

const config = environment();
const world = createWorld(config);
const results = [];
let api;
let server;
let vite;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 12).join("\n      ")]); }
}

/** As funções do aplicativo móvel, carregadas pelo Vite dele (resolve "@/" e TypeScript). */
async function mobileModules(paths) {
  const { createServer } = await import("../mobile/node_modules/vite/dist/node/index.js");
  vite = await createServer({
    root: join(root, "mobile"), configFile: false, appType: "custom", logLevel: "error",
    resolve: { alias: { "@": join(root, "mobile", "src") } },
    server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true },
  });
  return Object.assign({}, ...await Promise.all(paths.map((path) => vite.ssrLoadModule(path))));
}

async function main() {
  server = await startApi(config);
  api = apiClient(server.base);
  const accounts = await world.createAccounts();
  const { dono, mestre, jogador, convidado, fora } = accounts;
  const campaign = await world.createCampaign("mesa");
  const other = await world.createCampaign("outra", "fora", {});
  const template = await createTemplate(world, campaign.id, { name: "fica-modelo" });
  const pending = await createTemplate(world, campaign.id, { name: "fica-pendente", status: "needs_review" });
  const foreign = await createTemplate(world, other.id, { name: "fica-alheio", role: "fora" });

  const reread = async (sheetId) => (await world.must(dono.token, `character_sheets?id=eq.${sheetId}&select=*`))[0];
  const rereadTemplate = async (id) => (await world.must(dono.token, `system_templates?id=eq.${id}&select=*`))[0];
  const newSheet = (options) => createSheet(world, campaign.id, template.id, options);
  const ofPlayer = (options = {}) => newSheet({ role: "dono", owner: "jogador", ...options });
  const apiCreate = (account, body = {}) => api(account.token, `/api/v1/campaigns/${campaign.id}/sheets`, {
    method: "POST",
    body: { template_id: template.id, name: "fica-api", values: { forca: 1 }, portrait_path: portraitPath(campaign.id, account.id), ...body },
  });
  const apiPatch = (account, sheetId, version, values) => api(account.token, `/api/v1/sheets/${sheetId}`, { method: "PATCH", body: { expected_version: version, values } });

  // FIC-08 -------------------------------------------------------------------
  for (const role of ROLES) {
    await check(`FIC-08 ${role} ${["dono", "mestre"].includes(role) ? "salva" : "não salva"} modelo aprovado`, async () => {
      const name = `fica-modelo-${role}`;
      const result = await world.rest(accounts[role].token, "system_templates", {
        method: "POST",
        body: { campaign_id: campaign.id, owner_id: accounts[role].id, name, version: 1, status: "approved", approved_at: new Date().toISOString(), schema: templateSchema(name) },
      });
      const stored = await world.must(dono.token, `system_templates?campaign_id=eq.${campaign.id}&name=eq.${name}&select=id,status`);
      if (["dono", "mestre"].includes(role)) {
        assert.equal(result.status, 201);
        assert.deepEqual(stored.map((row) => row.status), ["approved"]);
      } else {
        assert.equal(result.status, 403);
        assert.deepEqual(stored, []);
      }
    });
  }
  await check("FIC-08 jogador, convidado e conta de fora não aprovam modelo pendente", async () => {
    for (const account of [jogador, convidado, fora]) {
      await world.rest(account.token, `system_templates?id=eq.${pending.id}`, { method: "PATCH", body: { status: "approved" } });
    }
    assert.equal((await rereadTemplate(pending.id)).status, "needs_review");
  });

  // FIC-09 -------------------------------------------------------------------
  await check("FIC-09 a API lista só modelos aprovados da campanha", async () => {
    const list = await api(jogador.token, `/api/v1/campaigns/${campaign.id}/templates`);
    assert.equal(list.status, 200);
    assert.ok(list.body.some((item) => item.id === template.id));
    assert.ok(list.body.every((item) => item.status === "approved" && item.campaign_id === campaign.id));
  });
  await check("FIC-09 a ficha criada aponta para o modelo escolhido", async () => {
    const created = await apiCreate(jogador);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal((await reread(created.body.id)).template_id, template.id);
  });
  for (const [label, chosen] of [["não aprovado", pending], ["de outra campanha", foreign]]) {
    await check(`FIC-09 modelo ${label} é recusado pela API e pelo banco`, async () => {
      const name = `fica-recusa-${chosen.id.slice(0, 8)}`;
      assert.equal((await apiCreate(dono, { template_id: chosen.id, name })).status, 404);
      const direct = await world.rest(dono.token, "character_sheets", { method: "POST", body: { campaign_id: campaign.id, template_id: chosen.id, owner_id: dono.id, name, values: { nome: name } } });
      assert.equal(direct.status, 400, JSON.stringify(direct.body));
      assert.match(direct.body.message, chosen === pending ? /approved template/ : /campaign/);
      assert.deepEqual(await world.must(dono.token, `character_sheets?name=eq.${name}&select=id`), []);
    });
  }

  // FIC-10 -------------------------------------------------------------------
  await check("FIC-10 criar, ler e atualizar com releitura; valor inválido mantém a versão", async () => {
    const created = await apiCreate(jogador, { name: "fica-crud", values: { forca: 3, cor: "azul", ativo: true, itens: ["corda"] } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.id;
    assert.equal((await api(jogador.token, `/api/v1/sheets/${id}`)).body.values.forca, 3);
    assert.equal((await apiPatch(jogador, id, 1, { nome: "fica-crud", forca: 4, cor: "verde", ativo: false, itens: ["faca"] })).status, 200);
    const stored = await reread(id);
    assert.equal(stored.version, 2);
    assert.deepEqual(stored.values, { nome: "fica-crud", forca: 4, cor: "verde", ativo: false, itens: ["faca"] });
    for (const bad of [{ forca: "muita" }, { forca: 99 }, { cor: "rosa" }, { ativo: "sim" }, { itens: "corda" }, { inexistente: 1 }]) {
      const refused = await apiPatch(jogador, id, 2, { nome: "fica-crud", ...bad });
      assert.equal(refused.status, 422, `${JSON.stringify(bad)} → ${refused.status}`);
      const direct = await world.rest(jogador.token, `character_sheets?id=eq.${id}`, { method: "PATCH", body: { values: { nome: "fica-crud", ...bad } } });
      assert.equal(direct.status, 400, `PostgREST ${JSON.stringify(bad)} → ${direct.status}`);
    }
    assert.deepEqual(await reread(id), stored);
  });
  await check("FIC-05 a API calcula o derivado do modelo", async () => {
    const result = await api(jogador.token, "/api/v1/sheets/calculate", { method: "POST", body: { template: templateSchema("fica-modelo"), values: { forca: 6 } } });
    assert.equal(result.body.values.dobro, 12);
  });

  // FIC-12 -------------------------------------------------------------------
  const writers = ["dono", "mestre", "jogador"];
  const managers = ["dono", "mestre"];
  for (const role of ROLES) {
    const account = accounts[role];
    const allowed = writers.includes(role);
    await check(`FIC-12 criar pela API: ${role} ${allowed ? "pode" : "é recusado"}`, async () => {
      const name = `fica-criar-api-${role}`;
      const result = await apiCreate(account, { name });
      const stored = await world.must(dono.token, `character_sheets?campaign_id=eq.${campaign.id}&name=eq.${name}&select=owner_id`);
      if (allowed) {
        assert.equal(result.status, 201, JSON.stringify(result.body));
        assert.deepEqual(stored, [{ owner_id: account.id }]);
      } else {
        // O convidado enxerga o modelo (403); a conta de fora nem isso (404).
        assert.equal(result.status, role === "convidado" ? 403 : 404, JSON.stringify(result.body));
        assert.deepEqual(stored, []);
      }
    });
    await check(`FIC-12 criar no PostgREST: ${role} ${allowed ? "pode" : "é recusado"}`, async () => {
      const name = `fica-criar-rest-${role}`;
      const result = await world.rest(account.token, "character_sheets", { method: "POST", body: { campaign_id: campaign.id, template_id: template.id, owner_id: account.id, name, values: { nome: name } } });
      const stored = await world.must(dono.token, `character_sheets?campaign_id=eq.${campaign.id}&name=eq.${name}&select=owner_id`);
      // Quem não é membro é barrado antes, pelo trigger de validação.
      if (role === "fora") assert.match(result.body.message, /member of its campaign/);
      assert.equal(result.status, allowed ? 201 : role === "fora" ? 400 : 403, JSON.stringify(result.body));
      assert.equal(stored.length, allowed ? 1 : 0);
    });
  }
  const target = await ofPlayer({ name: "fica-alvo" });
  for (const role of ROLES) {
    const account = accounts[role];
    const allowed = writers.includes(role);
    await check(`FIC-12 ler ficha do jogador: ${role} ${allowed ? "vê" : "não vê"} (tabela e API)`, async () => {
      const viaApi = await api(account.token, `/api/v1/sheets/${target.id}`);
      const direct = await world.rest(account.token, `character_sheets?id=eq.${target.id}&select=id`);
      assert.equal(viaApi.status, allowed ? 200 : 404);
      assert.equal(direct.body.length, allowed ? 1 : 0);
      assert.equal((await reread(target.id)).name, "fica-alvo");
    });
    for (const channel of ["API", "PostgREST"]) {
      await check(`FIC-12 atualizar ficha do jogador pelo ${channel}: ${role} ${allowed ? "pode" : "é recusado"}`, async () => {
        const before = await reread(target.id);
        const values = { nome: "fica-alvo", forca: (before.values.forca ?? 0) === 1 ? 2 : 1 };
        const result = channel === "API"
          ? await apiPatch(account, target.id, before.version, values)
          : await world.rest(account.token, `character_sheets?id=eq.${target.id}&version=eq.${before.version}`, { method: "PATCH", body: { values } });
        const after = await reread(target.id);
        if (allowed) {
          assert.equal(result.status, 200, JSON.stringify(result.body));
          assert.equal(after.version, before.version + 1);
          assert.deepEqual(after.values, values);
        } else {
          if (channel === "API") assert.ok([404, 409].includes(result.status), `status ${result.status}`);
          else assert.deepEqual(result.body, []);
          assert.deepEqual(after, before);
        }
      });
      await check(`FIC-12/11 excluir ficha do jogador pelo ${channel}: ${role} ${managers.includes(role) ? "pode" : "é recusado"}`, async () => {
        const sheet = await ofPlayer({ name: `fica-excluir-${role}-${channel}` });
        if (channel === "API") {
          const result = await api(account.token, `/api/v1/sheets/${sheet.id}?expected_version=1`, { method: "DELETE" });
          assert.equal(result.status, managers.includes(role) ? 204 : 409, JSON.stringify(result.body));
        } else {
          await world.rest(account.token, `character_sheets?id=eq.${sheet.id}`, { method: "DELETE" });
        }
        assert.equal(Boolean(await reread(sheet.id)), !managers.includes(role));
      });
    }
  }
  await check("FIC-12 convidado lê a própria ficha e não a grava nem exclui", async () => {
    const own = await newSheet({ role: "dono", owner: "convidado", name: "fica-convidado" });
    assert.equal((await api(convidado.token, `/api/v1/sheets/${own.id}`)).status, 200);
    assert.equal((await apiPatch(convidado, own.id, 1, { nome: "fica-convidado", forca: 2 })).status, 409);
    await world.rest(convidado.token, `character_sheets?id=eq.${own.id}`, { method: "PATCH", body: { values: { nome: "x" } } });
    await world.rest(convidado.token, `character_sheets?id=eq.${own.id}`, { method: "DELETE" });
    assert.deepEqual(await reread(own.id), own);
  });
  await check("FIC-11 versão desatualizada não exclui", async () => {
    const sheet = await ofPlayer({ name: "fica-velha" });
    await apiPatch(jogador, sheet.id, 1, { nome: "fica-velha", forca: 1 });
    const result = await api(dono.token, `/api/v1/sheets/${sheet.id}?expected_version=1`, { method: "DELETE" });
    assert.equal(result.status, 409);
    assert.equal((await reread(sheet.id)).version, 2);
  });

  // FIC-13 -------------------------------------------------------------------
  await check("FIC-13 segunda gravação da mesma versão recebe conflito e a primeira fica", async () => {
    const sheet = await ofPlayer({ name: "fica-conflito" });
    assert.equal((await apiPatch(jogador, sheet.id, 1, { nome: "fica-conflito", forca: 7 })).status, 200);
    assert.equal((await apiPatch(mestre, sheet.id, 1, { nome: "fica-conflito", forca: 2 })).status, 409);
    const stored = await reread(sheet.id);
    assert.deepEqual([stored.version, stored.values.forca], [2, 7]);
  });
  for (const channel of ["API", "PostgREST"]) {
    await check(`FIC-13 gravações simultâneas pelo ${channel} têm um vencedor`, async () => {
      for (let round = 0; round < 4; round += 1) {
        const sheet = await ofPlayer({ name: `fica-corrida-${channel}-${round}` });
        const attempts = await Promise.all([[jogador, 3], [mestre, 4], [dono, 5]].map(async ([account, forca]) => {
          const values = { nome: sheet.name, forca };
          if (channel === "API") return { forca, won: (await apiPatch(account, sheet.id, 1, values)).status === 200 };
          const result = await world.rest(account.token, `character_sheets?id=eq.${sheet.id}&version=eq.1`, { method: "PATCH", body: { values } });
          return { forca, won: result.status === 200 && result.body.length === 1 };
        }));
        const winners = attempts.filter((attempt) => attempt.won);
        assert.equal(winners.length, 1, `rodada ${round}: ${winners.length} vencedores`);
        const stored = await reread(sheet.id);
        assert.deepEqual([stored.version, stored.values.forca], [2, winners[0].forca]);
      }
    });
  }

  // FIC-18 -------------------------------------------------------------------
  const long = await ofPlayer({ name: "fica-historico" });
  const versionsOf = () => world.must(dono.token, `character_sheet_versions?sheet_id=eq.${long.id}&select=version,values,restored_from&order=version.desc`);
  await check("FIC-18 após 55 gravações restam as 50 versões mais novas", async () => {
    for (let write = 1; write <= 55; write += 1) {
      const saved = await world.must(jogador.token, `character_sheets?id=eq.${long.id}&version=eq.${write}`, { method: "PATCH", body: { values: { nome: long.name, forca: write % 11 } } });
      assert.equal(saved.length, 1, `gravação ${write}`);
    }
    const versions = await versionsOf();
    assert.deepEqual(versions.map((row) => row.version), Array.from({ length: 50 }, (_, index) => 56 - index));
    const listed = await api(jogador.token, `/api/v1/sheets/${long.id}/versions`);
    assert.deepEqual(listed.body.map((row) => row.version), versions.map((row) => row.version));
  });
  await check("FIC-18 convidado e conta de fora não veem nem restauram", async () => {
    const before = await reread(long.id);
    for (const account of [convidado, fora]) {
      assert.deepEqual((await api(account.token, `/api/v1/sheets/${long.id}/versions`)).body, []);
      const result = await api(account.token, `/api/v1/sheets/${long.id}/versions/10/restore`, { method: "POST", body: { expected_version: before.version } });
      assert.equal(result.status, 403, JSON.stringify(result.body));
    }
    assert.deepEqual(await reread(long.id), before);
  });
  await check("FIC-18 convidado não restaura nem a própria ficha", async () => {
    const own = await newSheet({ role: "dono", owner: "convidado", name: "fica-hist-convidado" });
    await world.must(dono.token, `character_sheets?id=eq.${own.id}`, { method: "PATCH", body: { values: { nome: own.name, forca: 9 } } });
    const result = await api(convidado.token, `/api/v1/sheets/${own.id}/versions/1/restore`, { method: "POST", body: { expected_version: 2 } });
    assert.equal(result.status, 403, JSON.stringify(result.body));
    assert.equal((await reread(own.id)).version, 2);
  });
  await check("FIC-18 restaurar cria versão nova e mantém o histórico", async () => {
    const before = await versionsOf();
    const old = before.find((row) => row.version === 20);
    assert.equal((await api(jogador.token, `/api/v1/sheets/${long.id}/versions/20/restore`, { method: "POST", body: { expected_version: 55 } })).status, 409);
    const result = await api(jogador.token, `/api/v1/sheets/${long.id}/versions/20/restore`, { method: "POST", body: { expected_version: 56 } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const after = await versionsOf();
    assert.deepEqual([after[0].version, after[0].restored_from], [57, 20]);
    assert.deepEqual(after[0].values, old.values);
    assert.deepEqual(after.slice(1), before.slice(0, 49));
    assert.deepEqual((await reread(long.id)).values, old.values);
  });

  // FIC-14 -------------------------------------------------------------------
  const linked = await createTemplate(world, campaign.id, { name: "fica-vinculado" });
  const linkedSheet = await createSheet(world, campaign.id, linked.id, { role: "jogador", name: "fica-antiga" });
  const mutations = {
    schema: { schema: templateSchema("fica-vinculado", 9) }, nome: { name: "fica-renomeado" },
    versão: { version: 7 }, status: { status: "needs_review" },
  };
  for (const [label, body] of Object.entries(mutations)) {
    await check(`FIC-14 ${label} de modelo com ficha falha com 23514 (dono, mestre, service_role)`, async () => {
      const before = await rereadTemplate(linked.id);
      for (const [who, token] of [["dono", dono.token], ["mestre", mestre.token], ["service_role", "service"]]) {
        const result = await world.rest(token, `system_templates?id=eq.${linked.id}`, { method: "PATCH", body });
        assert.equal(result.status, 400, `${who}: ${result.status} ${JSON.stringify(result.body)}`);
        assert.equal(result.body.code, "23514", `${who}: ${result.body.code}`);
      }
      assert.deepEqual(await rereadTemplate(linked.id), before);
    });
  }
  await check("FIC-14 sem ficha, a edição do modelo aprovado é aceita (regra atual)", async () => {
    const free = await createTemplate(world, campaign.id, { name: "fica-livre" });
    const result = await world.rest(dono.token, `system_templates?id=eq.${free.id}`, { method: "PATCH", body: { name: "fica-livre-2", version: 3, status: "needs_review" } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const stored = await rereadTemplate(free.id);
    assert.deepEqual([stored.name, stored.version, stored.status], ["fica-livre-2", 3, "needs_review"]);
    assert.equal((await world.rest(dono.token, `system_templates?id=eq.${free.id}`, { method: "DELETE" })).status, 200);
    assert.equal(await rereadTemplate(free.id), undefined);
  });
  await check("FIC-14 nova versão é criada e a ficha antiga segue na anterior", async () => {
    const next = await createTemplate(world, campaign.id, { name: "fica-vinculado", version: 2 });
    assert.notEqual(next.id, linked.id);
    assert.equal((await reread(linkedSheet.id)).template_id, linked.id);
    const saved = await apiPatch(jogador, linkedSheet.id, 1, { nome: "fica-antiga", forca: 2 });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
  });
  await check("FIC-14 modelo com ficha não é excluído, nem pelo service_role", async () => {
    for (const token of [dono.token, "service"]) {
      const result = await world.rest(token, `system_templates?id=eq.${linked.id}`, { method: "DELETE" });
      assert.equal(result.status, 409, JSON.stringify(result.body));
      assert.equal(result.body.code, "23503");
    }
    assert.ok(await rereadTemplate(linked.id));
    assert.equal((await reread(linkedSheet.id)).template_id, linked.id);
  });

  // FIC-07 -------------------------------------------------------------------
  const rolled = await ofPlayer({ name: "fica-rolagem" });
  const expected = { dono: "recorded", mestre: "recorded", jogador: "recorded", convidado: "not_allowed", fora: "not_in_campaign" };
  for (const role of ROLES) {
    await check(`FIC-07 rolagem de campo da ficha do jogador por ${role}: ${expected[role]}`, async () => {
      const count = async () => (await world.must("service", `chronicle_activity?sheet_id=eq.${rolled.id}&select=id`)).length;
      const before = await count();
      const result = await api(accounts[role].token, "/api/v1/dice/roll", {
        method: "POST",
        body: { expression: "1d20+2", chronicle: { sheet_id: rolled.id, campaign_id: campaign.id, trait_ids: [], roll_key: `field:ataque:${randomUUID()}`, roll_field_id: "ataque" } },
      });
      assert.equal(result.status, 200);
      assert.equal(result.body.total, result.body.rolls[0] + 2);
      assert.equal(result.headers.get("x-chronicle-activity"), expected[role]);
      assert.equal(await count(), before + (expected[role] === "recorded" ? 1 : 0));
    });
  }

  // Starters e restauração (pré-requisitos de FIC-08/09 e FIC-17) ------------
  const shelf = await world.createCampaign("starters");
  const approved = {};
  for (const starter of SYSTEM_STARTERS) {
    await check(`FIC-08/09 starter aprovado sem alteração: ${starter.id}`, async () => {
      const result = await world.rest(dono.token, "system_templates", {
        method: "POST",
        body: {
          campaign_id: shelf.id, owner_id: dono.id, name: starter.template.name, version: starter.template.version,
          status: "approved", approved_at: new Date().toISOString(), schema: starter.template,
        },
      });
      assert.equal(result.status, 201, JSON.stringify(result.body));
      approved[starter.id] = result.body[0];
    });
  }
  const itemsOf = async (sheetId) => world.must(dono.token, `character_inventory?sheet_id=eq.${sheetId}&select=*&order=sort_order`);
  const restore = (account, campaignId, templateId, backup) => world.rest(account.token, "rpc/restore_character_backup", {
    method: "POST", body: { p_campaign_id: campaignId, p_template_id: templateId, p_backup: backup },
  });
  const backupOf = (name, fields, values, inventory) => ({
    format: "rpg-nexus-sheet", format_version: 1, name, template: { name: "arquivo", version: 1, fields }, values, effects: [],
    ...(inventory ? { inventory } : {}),
  });
  await check("FIC-17 restaurar O Um Anel v3 mantém só os itens do arquivo", async () => {
    const ring = approved["one-ring"];
    const hero = ringCases()[0];
    const created = await world.must(dono.token, "rpc/create_one_ring_sheet", {
      method: "POST", body: { p_campaign_id: shelf.id, p_template_id: ring.id, p_name: hero.input.nome, p_values: hero.expected.values },
    });
    const sheet = [created].flat()[0];
    const items = await itemsOf(sheet.id);
    assert.ok(items.length > 0, "a criação não gerou inventário");
    const file = items.map(({ id, sheet_id, campaign_id, version, updated_at, one_ring_loadout, ...item }) => item);
    const result = await restore(dono, shelf.id, ring.id, backupOf("fica-copia", ring.schema.fields, sheet.values, file));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual((await itemsOf([result.body].flat()[0].id)).map((item) => item.name), items.map((item) => item.name));
  });
  await check("FIC-17 arquivo antigo sem limites é aceito; limite divergente é recusado", async () => {
    const old = template.schema.fields.map(({ min, max, ...field }) => field);
    const accepted = await restore(jogador, campaign.id, template.id, backupOf("fica-antigo", old, { nome: "fica-antigo", forca: 3 }));
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    const changed = old.map((field) => (field.id === "forca" ? { ...field, max: 99 } : field));
    const refused = await restore(jogador, campaign.id, template.id, backupOf("fica-divergente", changed, { nome: "x", forca: 3 }));
    assert.equal(refused.status, 400, JSON.stringify(refused.body));
    const above = await restore(jogador, campaign.id, template.id, backupOf("fica-acima", old, { nome: "x", forca: 11 }));
    assert.equal(above.status, 400, JSON.stringify(above.body));
  });
  await check("o cliente não liga a marca de restauração pela API do banco", async () => {
    for (const account of [jogador, dono]) {
      const result = await world.rest(account.token, "rpc/set_config", {
        method: "POST", body: { setting_name: "rpg.restoring_backup", new_value: "on", is_local: false },
      });
      assert.equal(result.status, 404, JSON.stringify(result.body));
    }
  });

  // A view da mesa roda como o dono do banco: só pode ser lida.
  await check("party_status_public não aceita escrita de nenhum papel", async () => {
    const victim = await newSheet({ role: "dono", name: "fica-intocada" });
    for (const role of ROLES) {
      for (const [method, body] of [["PATCH", { name: `tomada-${role}` }], ["DELETE", undefined]]) {
        const result = await world.rest(accounts[role].token, `party_status_public?id=eq.${victim.id}`, { method, body });
        assert.ok([401, 403].includes(result.status), `${role} ${method}: ${result.status} ${JSON.stringify(result.body)}`);
      }
    }
    assert.equal((await reread(victim.id)).name, "fica-intocada");
  });

  // FIC-12, decisão de produto: leitura da mesa pela view --------------------
  const table = await world.createCampaign("mesa-view");
  const veiled = templateSchema("fica-veu");
  veiled.fields.push({ id: "segredo", label: "Segredo", kind: "text", required: false, options: [], expression: null, private: true });
  const [veil] = await world.must(dono.token, "system_templates", {
    method: "POST",
    body: { campaign_id: table.id, owner_id: dono.id, name: "fica-veu", version: 1, status: "approved", approved_at: new Date().toISOString(), schema: veiled },
  });
  for (const role of ["dono", "mestre", "jogador", "convidado"]) {
    await createSheet(world, table.id, veil.id, { role: "dono", owner: role, name: `fica-de-${role}`, values: { segredo: `oculto-${role}` } });
  }
  const players = ["fica-de-convidado", "fica-de-jogador"];
  const everyone = ["fica-de-convidado", "fica-de-dono", "fica-de-jogador", "fica-de-mestre"];
  for (const [role, expected] of [["dono", everyone], ["mestre", everyone], ["jogador", players], ["convidado", players], ["fora", []]]) {
    await check(`FIC-12 pela view, ${role} vê ${expected.length} fichas, sem campo private`, async () => {
      const result = await world.rest(accounts[role].token, `party_status_public?campaign_id=eq.${table.id}&select=name,values&order=name`);
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.map((row) => row.name), expected);
      assert.ok(result.body.every((row) => !("segredo" in row.values)), JSON.stringify(result.body));
    });
  }

  // Caminhos que inserem direto no banco, com as regras de criação ligadas -----
  const gate = await world.createCampaign("portao", "dono", { mestre: "master", jogador: "player" });
  const plainField = (id, label, kind) => ({ id, label, kind, required: false, options: [], expression: null });
  // Sem min nem max: o sync do celular recusa modelo com essas chaves.
  const ruled = {
    name: "fica-regra", version: 1, system_key: null,
    fields: [{ ...plainField("nome", "Nome", "text"), character_name: true }, plainField("forca", "Força", "number")],
    creation_rules: [{ type: "points_budget", id: "forca", label: "Orçamento de Força", fields: ["forca"], costs: { 0: 0, 1: 1, 2: 2, 5: 5 }, budget: 2 }],
  };
  const [gated] = await world.must(dono.token, "system_templates", {
    method: "POST",
    body: { campaign_id: gate.id, owner_id: dono.id, name: ruled.name, version: 1, status: "approved", approved_at: new Date().toISOString(), schema: ruled },
  });
  const stored = (name) => world.must(dono.token, `character_sheets?campaign_id=eq.${gate.id}&name=eq.${name}&select=values`);

  // A mesma chamada da importação do celular (fila de sync, ação create).
  const mobileImport = async (name, forca) => {
    const set = (path, value) => ({ path: [path], before: { exists: false }, after: { exists: true, value } });
    const result = await world.rest(mestre.token, "rpc/mobile_sync_push", {
      method: "POST",
      body: {
        p_campaign_id: gate.id, p_device_id: randomUUID(),
        p_mutations: [{ operation_id: randomUUID(), entity_type: "character_sheets", entity_id: randomUUID(), action: "create", base_version: 0, depends_on: [],
          changes: [set("template_id", gated.id), set("name", name), set("values", { nome: name, forca })] }],
      },
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.results[0].status;
  };
  await check("celular: o mestre importa ficha válida pelo sync", async () => {
    assert.equal(await mobileImport("fica-valida", 2), "applied");
  });
  await check("celular: o sync recusa ficha evoluída, sem gravar", async () => {
    assert.equal(await mobileImport("fica-evoluida", 5), "invalid");
    assert.deepEqual(await stored("fica-evoluida"), []);
  });
  await check("a restauração pelo mestre aceita a mesma ficha evoluída", async () => {
    const result = await world.rest(mestre.token, "rpc/restore_character_backup", {
      method: "POST",
      body: { p_campaign_id: gate.id, p_template_id: gated.id, p_backup: {
        format: "rpg-nexus-sheet", format_version: "1", name: "fica-restaurada", values: { nome: "fica-restaurada", forca: 5 }, effects: [], template: ruled,
      } },
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal((await stored("fica-restaurada"))[0].values.forca, 5);
  });

  // FIC-17: a importação marcada como restauração, pelo caminho do aplicativo (FastAPI).
  const marked = (name, forca, restore) => ({
    operation_id: randomUUID(), entity_type: "character_sheets", entity_id: randomUUID(), action: "create", base_version: 0, depends_on: [],
    changes: Object.entries({ template_id: gated.id, name, values: { nome: name, forca }, ...(restore ? { restore: true } : {}) })
      .map(([key, value]) => ({ path: [key], before: { exists: false }, after: { exists: true, value } })),
  });
  const device = randomUUID();
  const sync = async (account, mutations) => {
    const result = await api(account.token, `/api/v1/campaigns/${gate.id}/sync/push`, { method: "POST", body: { protocol_version: 1, device_id: device, mutations } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.results.map((item) => item.status);
  };
  await check("FIC-17 celular: só quem administra recebe a marca nas capacidades", async () => {
    for (const [account, expected] of [[mestre, true], [dono, true], [jogador, false]]) {
      const result = await api(account.token, `/api/v1/campaigns/${gate.id}/sync/capabilities`);
      assert.equal(result.body.entity_fields.character_sheets.includes("restore"), expected, JSON.stringify(result.body));
    }
  });
  await check("FIC-17 celular: o mestre importa a ficha evoluída; a operação seguinte sem a marca é recusada", async () => {
    const restored = marked("fica-marcada", 5, true);
    assert.deepEqual(await sync(mestre, [restored, marked("fica-sem-marca", 5, false)]), ["applied", "invalid"]);
    assert.equal((await stored("fica-marcada"))[0].values.forca, 5);
    assert.deepEqual(await stored("fica-sem-marca"), []);
    assert.deepEqual(await sync(mestre, [restored]), ["duplicate"]);
  });
  await check("FIC-17 celular: jogador com a marca é recusado, sem gravar", async () => {
    const result = await api(jogador.token, `/api/v1/campaigns/${gate.id}/sync/push`, {
      method: "POST", body: { protocol_version: 1, device_id: device, mutations: [marked("fica-jogador", 5, true)] },
    });
    assert.deepEqual([result.body.results[0].status, result.body.results[0].message], ["invalid", "creation rules violated: forca"]);
    assert.deepEqual(await stored("fica-jogador"), []);
    assert.deepEqual(await sync(jogador, [marked("fica-jogador-valida", 2, true)]), ["applied"]);
  });

  // FIC-17: herói evoluído de O Um Anel v3 pelas funções que a tela do celular usa.
  const app = await mobileModules(["/src/lib/nexus/sheet-import.ts", "/src/lib/nexus/remote-adapter.ts", "/src/lib/nexus/records.ts", "/src/lib/nexus/sheets.ts", "/src/lib/sheet-backup.ts"]);
  const ring = SYSTEM_STARTERS.find((starter) => starter.id === "one-ring").template;
  await world.must(dono.token, "system_templates", {
    method: "POST",
    body: { campaign_id: gate.id, owner_id: dono.id, name: ring.name, version: ring.version, status: "approved", approved_at: new Date().toISOString(), schema: ring },
  });
  const born = ringCases()[0];
  const evolved = {
    ...born.expected.values, nome: "fica-veterano", awe: 6, travel: 5, scan: 4, machados: 5, valor: 5, sabedoria: 5,
    sombra: 4, cicatrizes: 2, pontos_aventura: 14, pontos_habilidade: 9, experiencia: 6, vigor_marcha: 20, esperanca: 3, tesouro: 120,
    pericias_favorecidas: ["Viagem", "Exploração", "Busca", "Caçada", "Enigma"],
    virtudes: ["Resiliência", "Maestria", "Confiança"], recompensas: ["Afiada", "Atroz", "Justa"],
  };
  const carried = [
    ...born.expected.inventory.map((item, index) => ({ ...item, sheet_id: "arquivo", resource_cost: 0, notes: "", sort_order: index })),
    { sheet_id: "arquivo", name: "fica-corda", category: "equipment", quantity: 3, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "achada em jogo", acquired: true, equipped: false, sort_order: 9 },
  ];
  const [veteran] = app.parseBackupText(JSON.stringify(app.exportSheet({
    name: "fica-veterano", system_key: "one-ring", template_name: ring.name, template_version: ring.version, values: evolved, effects: [],
  }, carried)));
  const templatesOf = async (account) => (await world.must(account.token, `system_templates?campaign_id=eq.${gate.id}&select=*`)).map((row) => ({ id: row.id, data: row }));
  const marksRestore = async (account) => (await api(account.token, `/api/v1/campaigns/${gate.id}/sync/capabilities`)).body.entity_fields.character_sheets.includes("restore");
  // Mesma montagem da fila: a ficha com a marca e os itens dependentes dela.
  const heroQueue = (input) => {
    const operation = (entity, data, depends_on) => {
      const remote = app.toRemoteCreate(entity, data);
      return {
        operation_id: randomUUID(), entity_type: remote.entityType, entity_id: randomUUID(), action: "create", base_version: 0, depends_on,
        changes: app.creationChanges(entity === "character_sheets" ? { ...remote.data, restore: true } : remote.data),
      };
    };
    const sheet = operation("character_sheets", input, []);
    return [sheet, ...veteran.inventory.map((item) => operation("character_inventory", { ...item, sheet_id: sheet.entity_id }, [sheet.operation_id]))];
  };
  const veteranStored = async () => {
    const sheets = await world.must(dono.token, `character_sheets?campaign_id=eq.${gate.id}&name=eq.fica-veterano&select=id,values`);
    const items = await world.must(dono.token, `character_inventory?campaign_id=eq.${gate.id}&select=*&order=sort_order`);
    return { sheets, items: items.filter((item) => sheets.some((sheet) => sheet.id === item.sheet_id)), all: items.length };
  };
  await check("FIC-17 celular: jogador não grava o herói evoluído, pela tela nem forçando a fila", async () => {
    assert.equal(await marksRestore(jogador), false);
    const templates = await templatesOf(jogador);
    assert.throws(() => app.importedSheetInput(veteran, "connected", templates, false), /quem mestra a campanha/);
    const before = await veteranStored();
    const forced = heroQueue(app.importedSheetInput(veteran, "connected", templates, true));
    const statuses = await sync(jogador, forced);
    assert.ok(!statuses.includes("applied"), JSON.stringify(statuses));
    assert.deepEqual(await veteranStored(), before);
    assert.deepEqual(before.sheets, []);
  });
  await check("FIC-17 celular: o mestre importa o herói evoluído de O Um Anel v3 igual ao arquivo, sem duplicar", async () => {
    const input = app.importedSheetInput(veteran, "connected", await templatesOf(mestre), await marksRestore(mestre));
    const queue = heroQueue(input);
    assert.deepEqual(await sync(mestre, queue), queue.map(() => "applied"));
    const check = async () => {
      const { sheets, items } = await veteranStored();
      assert.equal(sheets.length, 1);
      assert.deepEqual(sheets[0].values, veteran.values);
      assert.deepEqual(
        items.map((item) => Object.fromEntries(Object.keys(veteran.inventory[0]).map((key) => [key, item[key]]))),
        veteran.inventory.map((item) => ({ ...item, custom_values: item.custom_values ?? {} })),
      );
    };
    await check();
    assert.deepEqual(await sync(mestre, queue), queue.map(() => "duplicate"));
    await check();
  });

  // Pedido de IA já gerado: a geração precisa de provedor pago, a aprovação não.
  const hash = execFileSync(process.env.FICHAS_PYTHON || "python3", ["-c",
    "import json,sys; from app.application.ai.service import template_hash; print(template_hash(json.load(sys.stdin)))"],
  { cwd: join(root, "backend"), input: JSON.stringify({ id: gated.id, name: gated.name, version: gated.version, schema: gated.schema }) }).toString().trim();
  const snapshot = { id: gated.id, name: gated.name, version: gated.version, schema: gated.schema };
  const proposal = async (name) => {
    const id = randomUUID();
    await world.must("service", "ai_requests", { method: "POST", body: {
      id, campaign_id: gate.id, author_id: dono.id, kind: "sheet", status: "pending", version: 1, template_id: gated.id,
      brief: "fica", idempotency_key: randomUUID(), request_hash: randomUUID(),
    } });
    await world.must("service", "ai_proposal_contents", { method: "POST", body: {
      request_id: id, campaign_id: gate.id, context: { template_hash: hash }, result: {}, template_snapshot: snapshot,
    } });
    const approve = (forca) => api(mestre.token, `/api/v1/campaigns/${gate.id}/ai/proposals/${id}/approve`, {
      method: "POST", body: { expected_version: 1, result: { name, values: { nome: name, forca }, narrative: "", questions: [] } },
    });
    const state = async () => (await world.must(dono.token, `ai_requests?id=eq.${id}&select=status,version`))[0];
    return { approve, state };
  };
  await check("IA: proposta válida aprovada vira ficha", async () => {
    const order = await proposal("fica-ia-valida");
    const result = await order.approve(2);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal((await stored("fica-ia-valida"))[0].values.forca, 2);
  });
  await check("IA: proposta que viola a regra diz qual e continua pendente", async () => {
    const order = await proposal("fica-ia-evoluida");
    const refused = await order.approve(5);
    assert.equal(refused.status, 422, JSON.stringify(refused.body));
    assert.match(refused.body.detail, /Orçamento de Força/);
    assert.deepEqual(await order.state(), { status: "pending", version: 1 });
    assert.deepEqual(await stored("fica-ia-evoluida"), []);
    assert.equal((await order.approve(2)).status, 200, "o mesmo pedido aceita a ficha corrigida");
    assert.equal((await order.state()).status, "approved");
  });

  // FIC-10: criar ficha pelo celular conectado nos nove modelos base -------------
  const phone = await world.createCampaign("celular", "dono", { jogador: "player" });
  const set = (path, value) => ({ path: [path], before: { exists: false }, after: { exists: true, value } });
  const push = async (token, campaignId, entity, data) => {
    const result = await world.rest(token, "rpc/mobile_sync_push", {
      method: "POST",
      body: {
        p_campaign_id: campaignId, p_device_id: randomUUID(),
        p_mutations: [{ operation_id: randomUUID(), entity_type: entity, entity_id: randomUUID(), action: "create", base_version: 0, depends_on: [],
          changes: Object.entries(data).map(([key, value]) => set(key, value)) }],
      },
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.results[0];
  };
  const valid = JSON.parse(execFileSync(process.env.FICHAS_PYTHON || "python3", [join(root, "scripts", "lib", "valid-sheets.py")],
    { cwd: join(root, "backend"), env: { ...process.env, PYTHONPATH: join(root, "backend") } }).toString());
  valid["one-ring"] = ringCases()[0].expected.values;
  for (const starter of SYSTEM_STARTERS) {
    await check(`FIC-10 celular: jogador cria ${starter.id}; acima do limite é recusada`, async () => {
      const [made] = await world.must(dono.token, "system_templates", {
        method: "POST",
        body: { campaign_id: phone.id, owner_id: dono.id, name: starter.template.name, version: starter.template.version,
          status: "approved", approved_at: new Date().toISOString(), schema: starter.template },
      });
      const name = `fica-${starter.id}`;
      const values = { ...valid[starter.id] };
      const limited = starter.template.fields.find((field) => field.kind === "number" && typeof field.max === "number" && field.id in values);
      assert.ok(limited, "nenhum campo numérico com máximo");
      const above = await push(jogador.token, phone.id, "character_sheets", { template_id: made.id, name: `${name}-x`, values: { ...values, [limited.id]: limited.max + 1 } });
      assert.equal(above.status, "invalid", JSON.stringify(above));
      const result = await push(jogador.token, phone.id, "character_sheets", { template_id: made.id, name, values });
      assert.equal(result.status, "applied", JSON.stringify(result));
      const [sheet] = await world.must(jogador.token, `character_sheets?campaign_id=eq.${phone.id}&template_id=eq.${made.id}&select=name,values,owner_id`);
      assert.equal(sheet.name, name);
      assert.equal(sheet.owner_id, jogador.id);
      assert.equal(sheet.values[limited.id], values[limited.id]);
    });
  }
}

let crashed = null;
try { await main(); }
catch (error) { crashed = error; }
finally {
  const leftovers = await world.cleanup();
  server?.stop();
  await vite?.close();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FALHA"} ${label}${ok ? "" : `\n      ${detail}`}`);
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`\n${results.length - failed} passaram, ${failed} falharam.`);
  if (leftovers.length) console.error(`Limpeza incompleta:\n${leftovers.join("\n")}`);
  if (crashed) console.error(crashed);
  process.exitCode = crashed || failed || leftovers.length ? 1 : 0;
}
