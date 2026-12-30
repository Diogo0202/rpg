// ATL-01 a ATL-03 direto no PostgREST e no Realtime, com cinco contas do Auth local.
// Uso: set -a; . env-a; set +a; node scripts/test-atl-a-api.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";

import { createWorld, environment, root } from "./lib/fichas-local.mjs";
import { reporter } from "./lib/atl-a.mjs";

const { createClient } = createRequire(join(root, "frontend", "package.json"))("@supabase/supabase-js");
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
  const rows = (table) => world.must("service", `${table}?${scope}&select=*&order=${table === "campaign_alert_preferences" ? "user_id" : "created_at"}`);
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

  await check("ATL-02 cada pessoa grava e lê só a própria preferência de alerta", async () => {
    const path = `campaign_alert_preferences?${scope}&select=user_id,sound,highlight`;
    const save = (account, body) => world.rest(account.token, "campaign_alert_preferences?on_conflict=campaign_id,user_id", {
      method: "POST", prefer: "resolution=merge-duplicates,return=representation", body: { campaign_id: campaign.id, ...body },
    });
    for (const account of [dono, mestre, jogador, convidado]) assert.equal((await save(account, {})).status, 201, account.email);
    assert.equal((await save(jogador, { sound: true, highlight: false })).status, 200);
    for (const account of [dono, mestre, convidado]) {
      assert.deepEqual((await world.rest(account.token, path)).body, [{ user_id: account.id, sound: false, highlight: true }]);
    }
    assert.deepEqual((await world.rest(jogador.token, path)).body, [{ user_id: jogador.id, sound: true, highlight: false }]);
    const before = await rows("campaign_alert_preferences");
    assert.ok(denied(await save(fora, {})), "conta de fora gravou preferência");
    assert.ok(denied(await save(mestre, { user_id: jogador.id, sound: false })), "mestre gravou pela jogadora");
    assert.ok(denied(await world.rest(mestre.token, `campaign_alert_preferences?user_id=eq.${jogador.id}`, { method: "PATCH", body: { sound: false } })));
    assert.deepEqual((await world.rest(fora.token, path)).body, []);
    assert.deepEqual(await rows("campaign_alert_preferences"), before);
  });

  await check("ATL-02 o tempo real entrega a facção ao membro e nada à conta de fora", async () => {
    const listen = async (account) => {
      const client = createClient(config.url, config.publishable, { auth: { persistSession: false } });
      await client.realtime.setAuth(account.token);
      const received = [];
      await new Promise((resolve, reject) => {
        client.channel(`atl02-${account.id}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "campaign_factions", filter: scope }, (payload) => received.push(payload.new))
          .subscribe((status) => { if (status === "SUBSCRIBED") resolve(); else if (status !== "CLOSED") reject(new Error(status)); });
      });
      return { client, received };
    };
    const member = await listen(convidado);
    const outsider = await listen(fora);
    try {
      // A inscrição no banco leva um instante depois do SUBSCRIBED; repete até o membro ouvir.
      for (let attempt = 0; attempt < 10 && !member.received.length; attempt += 1) {
        await world.must(mestre.token, `campaign_factions?id=eq.${faction.id}`, { method: "PATCH", body: { tension: 2 + (attempt % 3) } });
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      assert.ok(member.received.length, "o membro não recebeu a mudança");
      assert.equal(member.received[0].name, "Irmandade");
      await new Promise((resolve) => setTimeout(resolve, 1000));
      assert.deepEqual(outsider.received, []);
    } finally {
      await member.client.removeAllChannels();
      await outsider.client.removeAllChannels();
      member.client.realtime.disconnect();
      outsider.client.realtime.disconnect();
    }
  });

  await check("ATL-03 membros leem a cue, só dono e mestre gravam, e o banco recusa endereço sem HTTPS", async () => {
    const body = { title: "Portão", scene_type: "arrival", duration_seconds: 90, audio_url: "https://audio.example.test/a.mp3" };
    const [cue] = await world.must(mestre.token, "campaign_music_cues", { method: "POST", body: { campaign_id: campaign.id, ...body } });
    for (const account of [dono, mestre, jogador, convidado]) {
      assert.deepEqual((await world.rest(account.token, `campaign_music_cues?${scope}&select=id`)).body, [{ id: cue.id }]);
    }
    assert.deepEqual((await world.rest(fora.token, `campaign_music_cues?${scope}&select=id`)).body, []);
    const before = await rows("campaign_music_cues");
    for (const account of [jogador, convidado, fora]) {
      assert.ok(denied(await insert(account.token, "campaign_music_cues", body)));
      assert.ok(denied(await world.rest(account.token, `campaign_music_cues?id=eq.${cue.id}`, { method: "PATCH", body: { title: "Tomada" } })));
      assert.ok(denied(await world.rest(account.token, `campaign_music_cues?id=eq.${cue.id}`, { method: "DELETE" })));
    }
    for (const audio_url of ["http://audio.example.test/a.mp3", "ftp://audio.example.test/a.mp3", "//audio.example.test/a.mp3", "javascript:alert(1)", "https://pessoa:senha@audio.example.test/a.mp3"]) {
      const inserted = await insert(mestre.token, "campaign_music_cues", { ...body, audio_url });
      assert.equal(inserted.body.code, "23514", audio_url);
      const patched = await world.rest(dono.token, `campaign_music_cues?id=eq.${cue.id}`, { method: "PATCH", body: { audio_url } });
      assert.equal(patched.body.code, "23514", audio_url);
    }
    assert.deepEqual(await rows("campaign_music_cues"), before);
    const stale = await world.rest(dono.token, `campaign_music_cues?id=eq.${cue.id}&version=eq.${cue.version + 1}`, { method: "PATCH", body: { title: "Atrasada" } });
    assert.deepEqual(stale.body, []);
  });
}

try { await main(); } catch (error) { await check("preparação", () => { throw error; }); }
summary(await world.cleanup());
