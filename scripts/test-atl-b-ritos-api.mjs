// ATL-09 contra o Supabase local: ritos da campanha e favoritos com login real.
import assert from "node:assert/strict";

import { ROLES, createWorld, environment } from "./lib/fichas-local.mjs";

const config = environment();
const world = createWorld(config, "rito");
const results = [];

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 10).join("\n      ")]); }
}

async function main() {
  const accounts = await world.createAccounts();
  const { dono, mestre, jogador, convidado, fora } = accounts;
  const campaign = await world.createCampaign("mesa");
  const other = await world.createCampaign("outra", "fora", {});
  const body = (name) => ({ campaign_id: campaign.id, name, discipline: "abrigo", test: "t", effect: "e", cost: "c", source: "Caderno, p. 1" });
  const rites = () => world.must(dono.token, `one_ring_campaign_rites?campaign_id=eq.${campaign.id}&select=*&order=name`);
  const favorites = (account) => world.must(account.token, `one_ring_rite_favorites?campaign_id=eq.${campaign.id}&select=user_id,catalog_rite_id,campaign_rite_id`);
  const post = (account, table, value) => world.rest(account.token, table, { method: "POST", body: value });

  for (const role of ROLES) {
    const narrator = role === "dono" || role === "mestre";
    await check(`ATL-09 ${role} ${narrator ? "acrescenta" : "não acrescenta"} rito`, async () => {
      const result = await post(accounts[role], "one_ring_campaign_rites", body(`rito-${role}`));
      assert.equal(result.status, narrator ? 201 : 403, JSON.stringify(result.body));
      assert.equal((await rites()).some((row) => row.name === `rito-${role}`), narrator);
    });
  }
  const rite = (await rites()).find((row) => row.name === "rito-mestre");

  await check("ATL-09 fonte em branco é recusada", async () => {
    const result = await post(mestre, "one_ring_campaign_rites", { ...body("sem-fonte"), source: "  " });
    assert.equal(result.body.code, "23514");
  });
  await check("ATL-09 edição com versão antiga não apaga a mais nova", async () => {
    const path = `one_ring_campaign_rites?id=eq.${rite.id}&version=eq.${rite.version}`;
    const first = await world.rest(mestre.token, path, { method: "PATCH", body: { effect: "primeira" } });
    const second = await world.rest(dono.token, path, { method: "PATCH", body: { effect: "segunda" } });
    assert.equal(first.body.length, 1);
    assert.equal(second.body.length, 0);
    const stored = (await rites()).find((row) => row.id === rite.id);
    assert.deepEqual([stored.effect, stored.version], ["primeira", rite.version + 1]);
  });
  await check("ATL-09 cada pessoa favorita rito do catálogo e da campanha, e só vê os seus", async () => {
    for (const account of [dono, jogador]) {
      assert.equal((await post(account, "one_ring_rite_favorites", { campaign_id: campaign.id, catalog_rite_id: "selo-de-bronze" })).status, 201);
      assert.equal((await post(account, "one_ring_rite_favorites", { campaign_id: campaign.id, campaign_rite_id: rite.id })).status, 201);
    }
    for (const account of [dono, jogador]) {
      const rows = await favorites(account);
      assert.equal(rows.length, 2);
      assert.ok(rows.every((row) => row.user_id === account.id));
    }
    assert.deepEqual(await favorites(mestre), []);
  });
  await check("ATL-09 convidado e conta de fora não gravam favorito", async () => {
    for (const account of [convidado, fora]) {
      const result = await post(account, "one_ring_rite_favorites", { campaign_id: campaign.id, catalog_rite_id: "selo-de-bronze" });
      assert.equal(result.status, 403, JSON.stringify(result.body));
    }
    assert.deepEqual(await world.must("service", `one_ring_rite_favorites?user_id=in.(${convidado.id},${fora.id})&select=id`), []);
  });
  await check("ATL-09 rito de outra campanha não vira favorito e conta de fora não lê ritos", async () => {
    const result = await post(fora, "one_ring_rite_favorites", { campaign_id: other.id, campaign_rite_id: rite.id });
    assert.equal(result.body.code, "23503", JSON.stringify(result.body));
    assert.deepEqual(await world.must(fora.token, `one_ring_campaign_rites?campaign_id=eq.${campaign.id}&select=id`), []);
    assert.ok((await world.must(convidado.token, `one_ring_campaign_rites?campaign_id=eq.${campaign.id}&select=id`)).length > 0);
  });
}

try { await main(); }
finally {
  const failures = await world.cleanup();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok " : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
  if (failures.length) console.log("limpeza:", failures.join("\n"));
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações aprovadas`);
  process.exitCode = failed || failures.length || !results.length ? 1 : 0;
}
