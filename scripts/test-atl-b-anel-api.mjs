// ATL-06 contra o Supabase local: ficha v2 gravada, rolagem, Sombra e jornada com login real.
// Uso: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SUPABASE_SERVICE_ROLE_KEY no ambiente.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

import { apiClient, createWorld, environment, root, startApi } from "./lib/fichas-local.mjs";
import { oneRingDerived } from "../shared/rules/one-ring-rules.ts";

const config = environment();
const world = createWorld(config, "anel");
const results = [];
let server;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 12).join("\n      ")]); }
}

async function main() {
  server = await startApi(config);
  const api = apiClient(server.base);
  const { dono, mestre, jogador, convidado, fora } = await world.createAccounts();
  const campaign = await world.createCampaign("mesa");
  const schema = JSON.parse(readFileSync(join(root, "backend", "tests", "fixtures", "one_ring_starter.json"), "utf8"));
  const [template] = await world.must(dono.token, "system_templates", {
    method: "POST",
    body: { campaign_id: campaign.id, owner_id: dono.id, name: schema.name, version: 2, status: "approved", approved_at: new Date().toISOString(), schema },
  });
  const [sheet] = await world.must(dono.token, "character_sheets", {
    method: "POST",
    body: {
      campaign_id: campaign.id, template_id: template.id, owner_id: jogador.id, name: "anel-heroi",
      values: {
        nome: "anel-heroi", linhagem: "Bardeses", corpo: 5, coracao: 5, astucia: 4, base_vigor: 20, base_esperanca: 8, base_aparar: 12,
        athletics: 3, valor: 2, sabedoria: 1, vigor_marcha: 20, carga: 5, esperanca: 9, sombra: 10, cicatrizes: 3,
      },
    },
  });
  const stored = (await world.must(jogador.token, `character_sheets?id=eq.${sheet.id}&select=values`))[0].values;
  const derived = oneRingDerived(stored);
  const activity = () => world.must("service", `chronicle_activity?sheet_id=eq.${sheet.id}&select=id,used_trait_ids,created_by`);
  const body = {
    target: derived.tn_corpo, skill_dice: stored.athletics, endurance: stored.vigor_marcha, load: derived.carga_total,
    hope: stored.esperanca, shadow: derived.sombra_total, max_hope: derived.esperanca_max,
  };

  await check("ATL-06 a ficha relida dá TN 15 e Sombra na Esperança máxima", () => {
    assert.equal(derived.tn_corpo, 15);
    assert.deepEqual([derived.sombra_total, derived.esperanca_max], [13, 13]);
  });
  await check("ATL-06 a jogada do herói é desfavorecida, entra na crônica e é relida", async () => {
    const before = (await activity()).length;
    const rolled = await api(jogador.token, "/api/v1/system-rolls/one-ring", {
      method: "POST",
      body: { ...body, chronicle: { sheet_id: sheet.id, campaign_id: campaign.id, trait_ids: ["corpo", "athletics"], roll_key: `one-ring:${randomUUID()}` } },
    });
    assert.equal(rolled.status, 200, JSON.stringify(rolled.body));
    assert.equal(rolled.body.feat_dice.length, 2);
    assert.equal(rolled.body.success_dice.length, 3);
    assert.equal(rolled.headers.get("x-chronicle-activity"), "recorded");
    const rows = await activity();
    assert.equal(rows.length, before + 1);
    assert.ok(rows.some((row) => row.created_by === jogador.id && row.used_trait_ids.includes("athletics")));
  });
  await check("ATL-06 favorecida anula a desvantagem e rola um dado de Feito", async () => {
    const rolled = await api(jogador.token, "/api/v1/system-rolls/one-ring", { method: "POST", body: { ...body, favored: true } });
    assert.equal(rolled.status, 200, JSON.stringify(rolled.body));
    assert.equal(rolled.body.feat_dice.length, 1);
  });
  await check("ATL-06 teste de Sombra de Pavor usa Valor e soma os pontos só na falha", async () => {
    const tested = await api(jogador.token, "/api/v1/system-rolls/one-ring/shadow-test", {
      method: "POST",
      body: { source: "pavor", points: 2, rating: stored.valor, ...body, target: derived.tn_coracao, skill_dice: undefined },
    });
    assert.equal(tested.status, 200, JSON.stringify(tested.body));
    assert.equal(tested.body.trait, "valor");
    assert.equal(tested.body.roll.success_dice.length, 2);
    assert.equal(tested.body.shadow_gained, tested.body.roll.success ? 0 : 2);
    assert.equal(tested.body.shadow_after, 13 + tested.body.shadow_gained);
  });
  await check("ATL-06 o evento de jornada aponta Batedor, Vigia ou Caçador", async () => {
    const roles = { 1: "batedor", 2: "batedor", 3: "vigia", 4: "vigia", 5: "cacador", 6: "cacador" };
    for (let turn = 0; turn < 12; turn += 1) {
      const event = await api(mestre.token, "/api/v1/system-rolls/one-ring/journey-event", { method: "POST", body: { region: "selvagem" } });
      assert.equal(event.status, 200, JSON.stringify(event.body));
      assert.equal(event.body.role, roles[event.body.role_die]);
    }
  });
  for (const [label, account] of [["convidado", convidado], ["conta de fora", fora]]) {
    await check(`ATL-06 ${label} não registra rolagem na ficha alheia`, async () => {
      const before = (await activity()).length;
      const rolled = await api(account.token, "/api/v1/system-rolls/one-ring", {
        method: "POST",
        body: { ...body, chronicle: { sheet_id: sheet.id, campaign_id: campaign.id, trait_ids: ["corpo"], roll_key: `one-ring:${randomUUID()}` } },
      });
      assert.notEqual(rolled.headers.get("x-chronicle-activity"), "recorded");
      assert.equal((await activity()).length, before);
    });
  }
  await check("ATL-06 sem sessão as três rotas recusam", async () => {
    for (const path of ["one-ring", "one-ring/shadow-test", "one-ring/journey-event"]) {
      assert.equal((await api(null, `/api/v1/system-rolls/${path}`, { method: "POST", body: {} })).status, 401, path);
    }
  });
}

try { await main(); }
finally {
  const failures = await world.cleanup();
  server?.stop();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok " : "FALHOU"} ${label}${detail ? `\n      ${detail}` : ""}`);
  if (failures.length) console.log("limpeza:", failures.join("\n"));
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações aprovadas`);
  process.exitCode = failed || failures.length || !results.length ? 1 : 0;
}
