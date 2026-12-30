// SIS-10: tutor matemático com login real, Supabase local e provedor falso na própria máquina.
// Uso: as mesmas variáveis de test:fichas:api. Portas: FICHAS_API_PORT e a seguinte.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { apiClient, createWorld, environment, startApi } from "./lib/fichas-local.mjs";
import { startFake } from "./lib/atl-c-fake.mjs";

const config = environment();
const world = createWorld(config, "atlc-tutor");
const results = [];
const PORT = Number(process.env.FICHAS_API_PORT || 8131);
const KEY = "chave-falsa-do-teste";
const SECRET = "o-barao-e-o-traidor";

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 8).join("\n      ")]); }
}

let mode = "ok";
const answer = (text) => ({ body: { status: "completed", usage: { input_tokens: 100, output_tokens: 20 },
  output: [{ content: [{ type: "output_text", text: JSON.stringify({ explanation: text }) }] }] } });
const fake = await startFake(() => mode === "ok" ? answer("- O modelo afirma que o resultado é 999.")
  : mode === "prose" ? answer("Era uma vez um conto.") : { status: Number(mode), body: { error: "falso" } });

const providerEnv = {
  AI_ENABLED: "true", AI_API_URL: `${fake.base}/v1/responses`, OPENAI_API_KEY: KEY,
  AI_INPUT_USD_PER_MILLION: "0.75", AI_OUTPUT_USD_PER_MILLION: "4.50",
};
let off, on, budgetBefore;

const service = (path, options) => world.must("service", path, options);
const budget = async () => (await service("ai_budget_state?select=reserved_micro,spent_micro,month_start"))[0];
const operations = (campaignId) => service(`ai_budget_operations?campaign_id=eq.${campaignId}&select=status,actual_micro,reserve_micro&order=created_at`);
/** Zera a cota por pessoa (2 por minuto) entre cenários que repetem o mesmo usuário. */
const resetRate = () => service("ai_budget_rate_events?created_at=gte.2000-01-01", { method: "DELETE" });

async function main() {
  await world.createAccounts(["dono", "mestre", "jogador", "convidado", "fora"]);
  const campaign = await world.createCampaign("mesa");
  const other = await world.createCampaign("outra", "fora", {});
  await world.must(world.accounts.dono.token, "campaign_sessions", { method: "POST", body: { campaign_id: campaign.id, sequence: 1, title: SECRET, summary: SECRET } });
  off = await startApi(config, { env: { SUPABASE_SERVICE_ROLE_KEY: config.service, AI_ENABLED: "" } });
  process.env.FICHAS_API_PORT = String(PORT + 1);
  on = await startApi(config, { env: { SUPABASE_SERVICE_ROLE_KEY: config.service, ...providerEnv } });
  budgetBefore = await budget();

  const ask = (base, role, body, campaignId = campaign.id) => apiClient(base)(world.accounts[role].token,
    `/api/v1/campaigns/${campaignId}/ai/tutor`, { method: "POST", body });
  const explain = (role, extra = {}, campaignId) => ask(on.base, role,
    { expression: "forca + vigor * 2", values: { forca: 3, vigor: 2 }, explain: true, idempotency_key: randomUUID(), ...extra }, campaignId);

  await check("desligado por padrão: a conta sai, a explicação não e o provedor não é chamado", async () => {
    const config_ = await apiClient(off.base)(world.accounts.dono.token, `/api/v1/campaigns/${campaign.id}/ai/config`);
    assert.equal(config_.body.tutor_enabled, false);
    const calc = await ask(off.base, "jogador", { expression: "2 + 3" });
    assert.equal(calc.body.result, 5);
    const paid = await ask(off.base, "dono", { expression: "2 + 3", explain: true, idempotency_key: randomUUID() });
    assert.equal(paid.status, 503);
    assert.equal(fake.calls.length, 0);
  });

  await check("papéis: dono, mestre e jogador calculam; convidado e estranho não", async () => {
    const statuses = {};
    for (const role of ["dono", "mestre", "jogador", "convidado", "fora"]) statuses[role] = (await ask(on.base, role, { expression: "1 + 1" })).status;
    assert.deepEqual(statuses, { dono: 200, mestre: 200, jogador: 200, convidado: 403, fora: 404 });
  });

  await check("o resultado vem do servidor e o pedido ao provedor não leva dados da campanha", async () => {
    const reply = await explain("jogador", { question: "Quantos dados entram?" });
    assert.equal(reply.status, 200, JSON.stringify(reply.body));
    assert.equal(reply.body.result, 7);
    const sent = JSON.parse(fake.calls.at(-1).body);
    assert.deepEqual(JSON.parse(sent.input[0].content[0].text), { context: { expression: "forca + vigor * 2", values: { forca: 3, vigor: 2 }, server_result: 7, question: "Quantos dados entram?" } });
    for (const forbidden of [SECRET, campaign.id, world.accounts.jogador.id, world.accounts.jogador.email]) assert.ok(!fake.calls.at(-1).body.includes(forbidden), forbidden);
    assert.equal(fake.calls.at(-1).headers.authorization, `Bearer ${KEY}`);
    assert.equal((await operations(campaign.id)).at(-1).actual_micro, 165);
  });

  for (const status of ["429", "400", "401"]) {
    await check(`recusa ${status} do provedor devolve a reserva inteira`, async () => {
      await resetRate();
      const before = await budget();
      mode = status;
      assert.equal((await explain("dono")).status, 502);
      mode = "ok";
      const after = await budget();
      assert.equal(after.spent_micro, before.spent_micro);
      assert.equal(after.reserved_micro, before.reserved_micro);
      assert.deepEqual([(await operations(campaign.id)).at(-1).status, (await operations(campaign.id)).at(-1).actual_micro], ["settled", 0]);
    });
  }

  await check("erro 500 deixa a cobrança incerta e mantém a reserva", async () => {
    await resetRate();
    const before = await budget();
    mode = "500";
    assert.equal((await explain("dono")).status, 502);
    mode = "ok";
    assert.equal((await operations(campaign.id)).at(-1).status, "uncertain");
    assert.equal((await budget()).reserved_micro, before.reserved_micro + 318432);
  });

  await check("resposta em prosa é descartada e cobrada pelo consumo informado", async () => {
    await resetRate();
    mode = "prose";
    assert.equal((await explain("dono")).status, 502);
    mode = "ok";
    assert.deepEqual([(await operations(campaign.id)).at(-1).status, (await operations(campaign.id)).at(-1).actual_micro], ["settled", 165]);
  });

  await check("repetir a mesma operação não chama nem cobra de novo", async () => {
    await resetRate();
    const key = randomUUID();
    assert.equal((await explain("mestre", { idempotency_key: key })).status, 200);
    const calls = fake.calls.length;
    const before = await budget();
    assert.equal((await explain("mestre", { idempotency_key: key })).status, 409);
    assert.equal(fake.calls.length, calls);
    assert.deepEqual(await budget(), before);
  });

  await check("limite por pessoa: a terceira explicação no mesmo minuto é recusada", async () => {
    await resetRate();
    const calls = fake.calls.length;
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await explain("jogador")).status);
    assert.deepEqual(statuses, [200, 200, 429]);
    assert.equal(fake.calls.length, calls + 2);
    assert.equal((await explain("mestre")).status, 200, "o limite é de cada pessoa");
  });

  await check("orçamento mensal: com saldo para um pedido, dois simultâneos admitem um só", async () => {
    await resetRate();
    await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: { reserved_micro: 0, spent_micro: 30_000_000 - 318432 - 100 } });
    const calls = fake.calls.length;
    const replies = await Promise.all([explain("dono"), explain("fora", {}, other.id)]);
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 429], JSON.stringify(replies.map((reply) => reply.body)));
    assert.equal(fake.calls.length, calls + 1);
    assert.ok((await budget()).spent_micro <= 30_000_000);
  });

  await check("o registro da API não traz a chave do provedor", async () => {
    assert.ok(!on.log().includes(KEY));
  });
}

try { await main(); }
finally {
  if (budgetBefore) await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: budgetBefore });
  off?.stop(); on?.stop(); await fake.stop();
  const failures = await world.cleanup();
  if (failures.length) console.log("limpeza:", failures.join("; "));
}
for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? `\n      ${detail}` : ""}`);
console.log(`${results.filter(([ok]) => ok).length}/${results.length}`);
process.exit(results.every(([ok]) => ok) ? 0 : 1);
