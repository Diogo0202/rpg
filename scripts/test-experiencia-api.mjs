// EXP-02: compra de avanço com XP em V5, V3 e Caçador, com contas reais, API local e o
// banco relido por outra requisição. Mesmas variáveis de test:fichas:api.
import assert from "node:assert/strict";

import { apiClient, createSheet, createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { fieldOptions } from "../shared/rules/sheet-creation.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";

const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
const results = [];
let apiServer;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, String(error.message).split("\n").slice(0, 10).join("\n      ")]); }
  console.log(`${results.at(-1)[0] ? "ok" : "FALHOU"} - ${label}`);
}

// Custos esperados de Força 2 → 3, 2 → 5 e de uma Habilidade nova.
const SYSTEMS = [
  { id: "vampire-v5", one: 15, three: 60, skills: ["briga", "atletismo"], skill: 3 },
  { id: "vampire-v3", one: 8, three: 36, skills: ["briga", "esportes"], skill: 3 },
  { id: "hunter", one: 15, three: 60, skills: ["briga", "atletismo"], skill: 3, extra: { triunfos: ["Arsenal", "Frota"], distincoes: [] } },
];

function values(starter, extra) {
  const merged = { ...starter.values, ...extra };
  for (const field of starter.template.fields) {
    const current = merged[field.id];
    const empty = current === undefined || current === "" || current === false || (Array.isArray(current) && !current.length);
    if (!field.required || ["formula", "roll"].includes(field.kind) || !empty) continue;
    merged[field.id] = field.kind === "select" ? fieldOptions(starter.template, field, merged)[0] : field.kind === "collection" ? ["Item"] : field.kind === "checkbox" ? true : field.kind === "number" ? field.min ?? 1 : "Texto";
  }
  return Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== ""));
}

async function main() {
  const port = Number(process.env.FICHAS_API_PORT || 8101);
  let api;
  // O limite de requisições da API fica em memória: cada sistema usa um processo novo,
  // em porta própria, para não herdar a contagem do anterior.
  const restartApi = async (index) => {
    apiServer?.stop();
    process.env.FICHAS_API_PORT = String(port + index);
    apiServer = await startApi(config);
    api = apiClient(apiServer.base);
  };
  const { dono, jogador, outro } = await world.createAccounts(["dono", "jogador", "outro"]);
  const campaign = await world.createCampaign("experiencia", "dono", { jogador: "player", outro: "player" });
  const settings = (requires_approval) => api(dono.token, `/api/v1/campaigns/${campaign.id}/experience-settings`, { method: "POST", body: { requires_approval } });

  for (const [index, system] of SYSTEMS.entries()) {
    await restartApi(index);
    const starter = SYSTEM_STARTERS.find((item) => item.id === system.id);
    // As regras de distribuição de criação não são o assunto deste teste.
    const schema = { ...starter.template, creation_rules: undefined };
    const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: { campaign_id: campaign.id, owner_id: dono.id, name: schema.name, version: schema.version, status: "approved", schema, approved_at: new Date().toISOString() } });
    const name = `ficc-${system.id}`;
    const zero = Object.fromEntries(system.skills.map((id) => [id, 0]));
    const sheet = await createSheet(world, campaign.id, model.id, { owner: "jogador", name, values: values(starter, { nome: name, forca: 2, experiencia: 30, ...zero, ...system.extra }) });
    const state = async () => ({
      sheet: (await world.must(dono.token, `character_sheets?id=eq.${sheet.id}&select=values,version`))[0],
      advances: await world.must(dono.token, `character_advances?sheet_id=eq.${sheet.id}&select=id,trait,status,cost,xp_before,xp_after&order=created_at`),
    });
    const current = async () => (await state()).sheet;
    const reset = async (patch) => {
      const now = await current();
      await world.must(dono.token, `character_sheets?id=eq.${sheet.id}`, { method: "PATCH", body: { values: { ...now.values, ...patch } } });
      return current();
    };
    const path = `/api/v1/sheets/${sheet.id}/advances`;
    const strength = { trait: "forca", target_level: 3 };
    const buy = async (who, body, version = null) => api(who.token, path, { method: "POST", body: { expected_version: version ?? (await current()).version, operation_id: crypto.randomUUID(), ...body } });
    const review = (who, id, approve) => api(who.token, `/api/v1/advances/${id}/review`, { method: "POST", body: { approve } });
    const refused = async (label, call) => {
      const before = await state();
      const response = await call();
      assert.ok(response.status >= 400, `${label}: ${response.status} ${JSON.stringify(response.body)}`);
      assert.deepEqual(await state(), before, `${label}: algo mudou`);
      return response;
    };
    const label = (text) => `${system.id}: ${text}`;
    let pendingId;

    await settings(true);
    await check(label("o custo vem do servidor; custo forjado, XP insuficiente e versão velha são recusados"), async () => {
      const quote = await api(jogador.token, `${path}/quote`, { method: "POST", body: strength });
      assert.equal(quote.status, 200, JSON.stringify(quote.body));
      assert.equal(quote.body.cost, system.one);
      await refused("cotação com custo", () => api(jogador.token, `${path}/quote`, { method: "POST", body: { ...strength, cost: 1 } }));
      await refused("compra com custo", () => buy(jogador, { ...strength, cost: 1 }));
      const version = (await current()).version;
      await refused("RPC com custo", () => world.rest(jogador.token, "rpc/purchase_advance", { method: "POST", body: { p_sheet_id: sheet.id, p_trait: "forca", p_target_level: 3, p_expected_version: version, p_operation_id: crypto.randomUUID(), p_cost: 1 } }));
      await refused("XP insuficiente", () => buy(jogador, { trait: "forca", target_level: 5 }));
      assert.equal((await api(jogador.token, `${path}/quote`, { method: "POST", body: { trait: "forca", target_level: 5 } })).body.cost, system.three);
      await reset({ experiencia: 30 });
      await refused("versão velha", () => buy(jogador, strength, version));
      await refused("outro jogador", () => buy(outro, strength));
    });

    await check(label("pedido fica pendente e o jogador não aprova"), async () => {
      const before = await current();
      const request = await buy(jogador, strength);
      assert.equal(request.status, 200, JSON.stringify(request.body));
      assert.equal(request.body.advance.status, "pending");
      pendingId = request.body.advance.id;
      assert.deepEqual(await current(), before, "pedido pendente não mexe na ficha");
      await refused("jogador aprova", () => review(jogador, pendingId, true));
      await refused("outro jogador aprova", () => review(outro, pendingId, true));
    });

    await check(label("duas aprovações simultâneas debitam uma vez"), async () => {
      const responses = await Promise.all([review(dono, pendingId, true), review(dono, pendingId, true)]);
      assert.equal(responses.filter((response) => response.status === 200).length, 1, JSON.stringify(responses.map((response) => response.body)));
      const after = await state();
      assert.equal(after.sheet.values.forca, 3);
      assert.equal(after.sheet.values.experiencia, 30 - system.one);
      assert.deepEqual(after.advances.map((advance) => [advance.trait, advance.status, advance.cost, advance.xp_before, advance.xp_after]),
        [["forca", "applied", system.one, 30, 30 - system.one]]);
      await refused("aprovar de novo", () => review(dono, pendingId, true));
    });

    await check(label("recusa não mexe na ficha e fica no histórico"), async () => {
      const request = await buy(jogador, { trait: system.skills[0], target_level: 1 });
      assert.equal(request.status, 200, JSON.stringify(request.body));
      const before = await current();
      const rejected = await review(dono, request.body.advance.id, false);
      assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
      assert.deepEqual(await current(), before);
      assert.equal((await state()).advances.at(-1).status, "rejected");
    });

    await check(label("estorno devolve o XP e o traço; o jogador não estorna"), async () => {
      const refund = (who) => api(who.token, `/api/v1/advances/${pendingId}/refund`, { method: "POST", body: {} });
      await refused("jogador estorna", () => refund(jogador));
      const response = await refund(dono);
      assert.equal(response.status, 200, JSON.stringify(response.body));
      const after = await state();
      assert.equal(after.sheet.values.forca, 2);
      assert.equal(after.sheet.values.experiencia, 30);
      assert.equal(after.advances[0].status, "refunded");
      await refused("estornar de novo", () => refund(dono));
    });

    await check(label("10 vezes: dois pedidos simultâneos não reservam o mesmo XP"), async () => {
      for (let round = 0; round < 10; round += 1) {
        const before = await reset({ experiencia: system.skill, ...zero });
        const responses = await Promise.all(system.skills.map((trait) => buy(jogador, { trait, target_level: 1 }, before.version)));
        const won = responses.filter((response) => response.status === 200);
        assert.equal(won.length, 1, `rodada ${round}: ${JSON.stringify(responses.map((response) => response.body))}`);
        const pending = (await state()).advances.filter((advance) => advance.status === "pending");
        assert.equal(pending.length, 1, `rodada ${round}`);
        assert.equal((await review(dono, pending[0].id, false)).status, 200);
      }
    });

    await settings(false);
    await check(label("10 vezes: duas compras diretas simultâneas gastam o XP uma vez"), async () => {
      for (let round = 0; round < 10; round += 1) {
        const before = await reset({ experiencia: system.skill, ...zero });
        const responses = await Promise.all(system.skills.map((trait) => buy(jogador, { trait, target_level: 1 }, before.version)));
        assert.equal(responses.filter((response) => response.status === 200).length, 1, `rodada ${round}: ${JSON.stringify(responses.map((response) => response.body))}`);
        const after = await current();
        assert.equal(after.values.experiencia, 0);
        assert.equal(system.skills.filter((id) => after.values[id] === 1).length, 1);
      }
    });

    await check(label("repetir o mesmo pedido não cobra duas vezes; só dono e narrador leem o histórico"), async () => {
      const before = await reset({ experiencia: 30, forca: 2 });
      const body = { ...strength, expected_version: before.version, operation_id: crypto.randomUUID() };
      const first = await api(jogador.token, path, { method: "POST", body });
      const second = await api(jogador.token, path, { method: "POST", body });
      assert.deepEqual([first.status, second.status, second.body.replayed], [200, 200, true], JSON.stringify(second.body));
      assert.equal((await current()).values.experiencia, 30 - system.one);
      const history = (who) => api(who.token, path);
      const total = (await state()).advances.length;
      assert.equal((await history(jogador)).body.length, total);
      assert.equal((await history(dono)).body.length, total);
      const foreign = await history(outro);
      assert.ok(foreign.status >= 400 || foreign.body.length === 0, JSON.stringify(foreign.body));
    });
  }
}

try {
  await main();
} catch (error) {
  results.push([false, "preparação", error.stack]);
} finally {
  apiServer?.stop();
  const failures = await world.cleanup();
  if (failures.length) console.log("Limpeza incompleta:", failures);
}
for (const [passed, label, detail] of results) if (!passed) console.log(`FALHOU ${label}\n      ${detail}`);
console.log(`${results.filter(([passed]) => passed).length} de ${results.length} verificações passaram.`);
process.exitCode = results.length && results.every(([passed]) => passed) ? 0 : 1;
