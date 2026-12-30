// SIS-07 (MÖRK BORG) com os cinco papéis, contra o Supabase local: Auth, PostgREST, sync do celular e API reais.
// Uso: as mesmas variáveis de test:fichas:api.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { ROLES, apiClient, createWorld, environment, portraitPath, startApi } from "./lib/fichas-local.mjs";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";

const config = environment();
const world = createWorld(config, "atlc-mb");
const results = [];
let server;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 14).join("\n      ")]); }
}

const system = SYSTEM_STARTERS.find((item) => item.id === "mork-borg");
const HERO = { ...system.values, classe: "Sem classe" };
const mayWrite = ["dono", "mestre", "jogador"];
const chronicled = { dono: "recorded", mestre: "recorded", jogador: "recorded", convidado: "not_allowed", fora: "not_in_campaign" };

async function main() {
  server = await startApi(config);
  const api = apiClient(server.base);
  const accounts = await world.createAccounts();
  const { dono, mestre, jogador } = accounts;
  const campaign = await world.createCampaign("mesa");
  const [template] = await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name: "atlc-mb", version: system.template.version ?? 1, status: "approved",
    approved_at: new Date().toISOString(), schema: { ...system.template, name: "atlc-mb" },
  } });
  const byName = (name) => world.must(dono.token, `character_sheets?name=eq.${name}&select=*`);
  const reread = async (id) => (await world.must(dono.token, `character_sheets?id=eq.${id}&select=*`))[0];

  for (const role of ROLES) {
    const allowed = mayWrite.includes(role);
    await check(`criar pela API: ${role} ${allowed ? "pode" : "é recusado"}`, async () => {
      const name = `atlc-api-${role}`;
      const result = await api(accounts[role].token, `/api/v1/campaigns/${campaign.id}/sheets`, { method: "POST", body: {
        template_id: template.id, name, values: { ...HERO, nome: name }, portrait_path: portraitPath(campaign.id, accounts[role].id),
      } });
      if (allowed) assert.equal(result.status, 201, JSON.stringify(result.body));
      else assert.ok(result.status === 403 || result.status === 404, `${result.status} ${JSON.stringify(result.body)}`);
      assert.deepEqual((await byName(name)).map((row) => row.owner_id), allowed ? [accounts[role].id] : []);
    });
    await check(`criar pelo PostgREST: ${role} ${allowed ? "pode" : "é recusado"}`, async () => {
      const name = `atlc-rest-${role}`;
      const result = await world.rest(accounts[role].token, "character_sheets", { method: "POST", body: {
        campaign_id: campaign.id, template_id: template.id, owner_id: accounts[role].id, name, values: { ...HERO, nome: name },
      } });
      // Conta de fora esbarra antes no gatilho de dono (400); o convidado, na RLS (403).
      assert.equal(result.status, allowed ? 201 : role === "fora" ? 400 : 403, JSON.stringify(result.body));
      assert.equal((await byName(name)).length, allowed ? 1 : 0);
    });
  }
  await check("o banco recusa habilidade acima do limite na criação", async () => {
    const result = await world.rest(jogador.token, "character_sheets", { method: "POST", body: {
      campaign_id: campaign.id, template_id: template.id, owner_id: jogador.id, name: "atlc-limite", values: { ...HERO, nome: "atlc-limite", presenca: 9 },
    } });
    assert.equal(result.status, 400, JSON.stringify(result.body));
    assert.deepEqual(await byName("atlc-limite"), []);
  });

  const [target] = await byName("atlc-api-jogador");
  for (const role of ROLES) {
    const allowed = mayWrite.includes(role);
    await check(`ler a ficha do jogador: ${role} ${allowed ? "lê" : "não lê"}`, async () => {
      const rest = await world.must(accounts[role].token, `character_sheets?id=eq.${target.id}&select=id`);
      assert.equal(rest.length, allowed ? 1 : 0);
      const result = await api(accounts[role].token, `/api/v1/sheets/${target.id}`);
      assert.equal(result.status === 200, allowed, `${result.status} ${JSON.stringify(result.body)}`);
    });
    await check(`gravar pelo PostgREST: ${role} ${allowed ? "grava" : "não grava"}`, async () => {
      const before = await reread(target.id);
      await world.rest(accounts[role].token, `character_sheets?id=eq.${target.id}`, { method: "PATCH", body: { values: { ...before.values, prata: before.values.prata + 1 } } });
      assert.equal((await reread(target.id)).values.prata, before.values.prata + (allowed ? 1 : 0));
    });
    await check(`gravar pela API: ${role} ${allowed ? "grava" : "não grava"}`, async () => {
      const before = await reread(target.id);
      const result = await api(accounts[role].token, `/api/v1/sheets/${target.id}`, { method: "PATCH", body: { expected_version: before.version, values: { ...before.values, prata: before.values.prata + 1 } } });
      assert.equal(result.status === 200, allowed, `${result.status} ${JSON.stringify(result.body)}`);
      assert.equal((await reread(target.id)).values.prata, before.values.prata + (allowed ? 1 : 0));
    });
    await check(`sync do celular: ${role} ${allowed ? "grava" : "não grava"}`, async () => {
      const before = await reread(target.id);
      const result = await world.rest(accounts[role].token, "rpc/mobile_sync_push", { method: "POST", body: {
        p_campaign_id: campaign.id, p_device_id: randomUUID(),
        p_mutations: [{ operation_id: randomUUID(), entity_type: "character_sheets", entity_id: target.id, action: "update", depends_on: [],
          base_version: before.sync_version,
          changes: [{ path: ["values", "prata"], before: { exists: true, value: before.values.prata }, after: { exists: true, value: before.values.prata + 1 } }] }],
      } });
      assert.equal(result.body?.results?.[0]?.status === "applied", allowed, `${result.status} ${JSON.stringify(result.body)}`);
      assert.equal((await reread(target.id)).values.prata, before.values.prata + (allowed ? 1 : 0));
    });
    await check(`rolar pela API: ${role}, crônica ${chronicled[role]}`, async () => {
      const key = `mork-borg:${randomUUID()}`;
      const result = await api(accounts[role].token, "/api/v1/system-rolls/mork-borg", { method: "POST", body: {
        chronicle: { sheet_id: target.id, campaign_id: campaign.id, trait_ids: ["presenca"], roll_key: key },
      } });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.ok(result.body.dice["20"].length > 0, JSON.stringify(result.body).slice(0, 200));
      assert.equal(result.headers.get("x-chronicle-activity"), chronicled[role]);
      const reader = role === "mestre" ? dono : mestre;
      const stored = await world.must(reader.token, `chronicle_activity?roll_key=eq.${key}&select=sheet_id,created_by`);
      assert.deepEqual(stored.map((row) => [row.sheet_id, row.created_by]), chronicled[role] === "recorded" ? [[target.id, accounts[role].id]] : []);
      assert.deepEqual(await world.must(jogador.token, `chronicle_activity?roll_key=eq.${key}&select=id`), []);
    });
  }
  await check("sem sessão ninguém rola nem lê", async () => {
    assert.equal((await api(null, "/api/v1/system-rolls/mork-borg", { method: "POST", body: {} })).status, 401);
    assert.equal((await api(null, `/api/v1/sheets/${target.id}`)).status, 401);
  });
}

try { await main(); }
catch (error) { results.push([false, "preparação", error.stack]); }
finally {
  const failures = await world.cleanup();
  server?.stop();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `\n      ${detail}`}`);
  if (failures.length) console.log("limpeza:", failures);
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações`);
  process.exit(failed || failures.length ? 1 : 0);
}
