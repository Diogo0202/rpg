// ATL-07 contra o Supabase local: o que cada papel lê e grava no mapa narrativo, com login real.
import assert from "node:assert/strict";

import { ROLES, createWorld, environment } from "./lib/fichas-local.mjs";

const config = environment();
const world = createWorld(config, "mapa");
const results = [];

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}

async function main() {
  const accounts = await world.createAccounts();
  const { dono, mestre, jogador, convidado, fora } = accounts;
  const campaign = await world.createCampaign("mesa");
  const post = async (account, table, value, status = 201) => {
    const result = await world.rest(account.token, table, { method: "POST", body: { campaign_id: campaign.id, ...value } });
    assert.equal(result.status, status, `${table}: ${JSON.stringify(result.body)}`);
    return result.body?.[0];
  };
  const read = (account, table) => world.must(account.token, `${table}?campaign_id=eq.${campaign.id}&select=*`);
  const view = (account) => world.rest(account.token, "rpc/narrative_map_player_view", { method: "POST", body: { p_campaign: campaign.id } });

  const map = await post(mestre, "narrative_maps", { title: "Mapa de teste", narrator_notes: "SEGREDO-mapa", tension_limit: 3 });
  const open = await post(dono, "narrative_map_regions", { map_id: map.id, name: "Aberta", narrator_notes: "SEGREDO-regiao", revealed: true });
  const closed = await post(dono, "narrative_map_regions", { map_id: map.id, name: "Fechada" });
  await post(mestre, "narrative_map_routes", { map_id: map.id, from_region_id: open.id, to_region_id: closed.id, label: "atalho", revealed: true });
  const blessing = await post(mestre, "narrative_map_blessings", { map_id: map.id, name: "Escondida" });
  const [npc] = await world.must(dono.token, "world_entities", { method: "POST", body: { campaign_id: campaign.id, kind: "npc", name: "Vigia do teste", created_by: dono.id } });
  await post(mestre, "narrative_map_encounters", { map_id: map.id, region_id: open.id, name: "Emboscada", entity_id: npc.id, blessing_id: blessing.id, revealed: true });

  await check("ATL-07 mapa não revelado chega vazio ao jogador", async () => {
    const { body } = await view(jogador);
    assert.equal(body.map, null);
    assert.deepEqual(body.regions, []);
  });
  await world.must(mestre.token, `narrative_maps?id=eq.${map.id}`, { method: "PATCH", body: { revealed: true } });

  for (const role of ROLES) {
    const account = accounts[role];
    await check(`ATL-07 ${role} lê somente o permitido`, async () => {
      const result = await view(account);
      if (role === "fora") {
        assert.equal(result.status, 403, JSON.stringify(result.body));
        assert.deepEqual(await read(account, "narrative_map_regions"), []);
        return;
      }
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.deepEqual(result.body.regions.map((region) => region.name), ["Aberta"]);
      assert.deepEqual(result.body.routes, [], "rota com uma ponta oculta apareceu");
      assert.deepEqual(result.body.blessings, []);
      assert.deepEqual(result.body.encounters.map((item) => [item.name, item.entity_name, item.blessing_id]), [["Emboscada", "Vigia do teste", null]]);
      assert.doesNotMatch(JSON.stringify(result.body), /SEGREDO|narrator_notes|Fechada|Escondida/);
      const direct = await read(account, "narrative_map_regions");
      assert.equal(direct.length, role === "dono" || role === "mestre" ? 2 : 0);
    });
  }
  await check("ATL-07 jogador e convidado não gravam; a releitura do mestre não muda", async () => {
    for (const account of [jogador, convidado, fora]) {
      await post(account, "narrative_map_regions", { map_id: map.id, name: "invasora" }, 403);
      const patched = await world.rest(account.token, `narrative_maps?id=eq.${map.id}`, { method: "PATCH", body: { tension: 2 } });
      assert.deepEqual(patched.body, []);
    }
    const [stored] = await read(mestre, "narrative_maps");
    assert.equal(stored.tension, 0);
    assert.equal((await read(mestre, "narrative_map_regions")).length, 2);
  });
  await check("ATL-07 tensão respeita o limite e revelar a segunda região mostra a rota", async () => {
    const over = await world.rest(mestre.token, `narrative_maps?id=eq.${map.id}`, { method: "PATCH", body: { tension: 4 } });
    assert.equal(over.body.code, "23514");
    await world.must(dono.token, `narrative_maps?id=eq.${map.id}`, { method: "PATCH", body: { tension: 3 } });
    await world.must(mestre.token, `narrative_map_regions?id=eq.${closed.id}`, { method: "PATCH", body: { revealed: true } });
    const { body } = await view(jogador);
    assert.equal(body.map.tension, 3);
    assert.deepEqual(body.routes.map((route) => route.label), ["atalho"]);
  });
}

try { await main(); }
catch (error) { results.push([false, "preparo", error.message]); }
finally {
  const failures = await world.cleanup();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok " : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
  if (failures.length) console.log("limpeza:", failures.join("\n"));
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações aprovadas`);
  process.exitCode = failed || failures.length || !results.length ? 1 : 0;
}
