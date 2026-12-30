// ATL-01 a ATL-03 direto no PostgREST e no Realtime, com cinco contas do Auth local.
// Uso: set -a; . env-a; set +a; node scripts/test-atl-a-api.mjs
import assert from "node:assert/strict";

import { createWorld, environment } from "./lib/fichas-local.mjs";
import { reporter } from "./lib/atl-a.mjs";

const config = environment();
const world = createWorld(config, "atla");
const { check, summary } = reporter();

const denied = (result) => result.status === 401 || result.status === 403 || (result.status < 300 && Array.isArray(result.body) && result.body.length === 0);

async function main() {
  const accounts = await world.createAccounts();
  const { dono, mestre, jogador, convidado, fora } = accounts;
  const campaign = await world.createCampaign("diario");
  const other = await world.createCampaign("outra", "fora", {});
  const scope = `campaign_id=eq.${campaign.id}`;
  const rows = (table) => world.must("service", `${table}?${scope}&select=*&order=created_at`);
  const insert = (token, table, body) => world.rest(token, table, { method: "POST", body: { campaign_id: campaign.id, ...body } });

  const [session] = await world.must(dono.token, "campaign_sessions", { method: "POST", body: { campaign_id: campaign.id, sequence: 1, title: "Primeira" } });
  const [faction] = await world.must(mestre.token, "campaign_factions", { method: "POST", body: { campaign_id: campaign.id, name: "Irmandade", tension: 1, limit: 4 } });
  const [event] = await world.must(mestre.token, "campaign_events", { method: "POST", body: { campaign_id: campaign.id, title: "Cerco", session_id: session.id, faction_id: faction.id, occurred_on: "2026-05-02" } });
  const tables = [
    ["campaign_sessions", session, { sequence: 90, title: "Invasão" }, { title: "Alterada" }],
    ["campaign_factions", faction, { name: "Intrusa" }, { goal: "Alterado" }],
    ["campaign_events", event, { title: "Falso" }, { title: "Alterado" }],
  ];

  await check("ATL-01 dono, mestre, jogador e convidado leem o diário; a conta de fora não", async () => {
    for (const [table, row] of tables) {
      for (const account of [dono, mestre, jogador, convidado]) {
        const result = await world.rest(account.token, `${table}?${scope}&select=id`);
        assert.deepEqual(result.body.map((item) => item.id), [row.id], `${table} ${account.email}`);
      }
      assert.deepEqual((await world.rest(fora.token, `${table}?${scope}&select=id`)).body, [], table);
    }
  });

  await check("ATL-01 jogador, convidado e conta de fora não criam, alteram nem excluem", async () => {
    for (const [table, row, extra, patch] of tables) {
      const before = await rows(table);
      for (const [name, account] of [["jogador", jogador], ["convidado", convidado], ["fora", fora]]) {
        assert.ok(denied(await insert(account.token, table, extra)), `${name} inseriu em ${table}`);
        assert.ok(denied(await world.rest(account.token, `${table}?id=eq.${row.id}`, { method: "PATCH", body: patch })), `${name} alterou ${table}`);
        assert.ok(denied(await world.rest(account.token, `${table}?id=eq.${row.id}`, { method: "DELETE" })), `${name} excluiu ${table}`);
      }
      assert.deepEqual(await rows(table), before, table);
    }
  });

  await check("ATL-01 sequência repetida devolve 23505 e o evento não aceita vínculo de outra campanha", async () => {
    const repeated = await insert(mestre.token, "campaign_sessions", { sequence: 1, title: "Outra" });
    assert.equal(repeated.body.code, "23505");
    assert.equal((await rows("campaign_sessions")).length, 1);
    const [foreign] = await world.must(fora.token, "campaign_sessions", { method: "POST", body: { campaign_id: other.id, sequence: 1, title: "Alheia" } });
    const crossed = await insert(mestre.token, "campaign_events", { title: "Cruzado", session_id: foreign.id });
    assert.equal(crossed.body.code, "23503");
    assert.equal((await rows("campaign_events")).length, 1);
  });

  await check("ATL-01 duas gravações sobre a mesma versão da sessão produzem um vencedor", async () => {
    const guard = `campaign_sessions?id=eq.${session.id}&sync_version=eq.${session.sync_version}`;
    const [first, second] = await Promise.all([
      world.rest(dono.token, guard, { method: "PATCH", body: { title: "Versão do dono" } }),
      world.rest(mestre.token, guard, { method: "PATCH", body: { summary: "Versão do mestre" } }),
    ]);
    assert.equal([first, second].filter((result) => result.body.length === 1).length, 1);
    const [stored] = await rows("campaign_sessions");
    assert.equal(stored.sync_version, session.sync_version + 1);
    assert.deepEqual([stored.title, stored.summary], first.body.length ? ["Versão do dono", ""] : ["Primeira", "Versão do mestre"]);
  });
}

try { await main(); } catch (error) { await check("preparação", () => { throw error; }); }
summary(await world.cleanup());
