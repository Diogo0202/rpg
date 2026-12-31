// ATL-10: imagens com login real, Storage local e provedor de imagens falso na própria máquina.
// Uso: as mesmas variáveis de test:fichas:api. Portas: FICHAS_API_PORT e a seguinte.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

import { createWorld, dbContainer, environment, startApi } from "./lib/fichas-local.mjs";
import { startFake } from "./lib/atl-c-fake.mjs";
import { png } from "./lib/atl-c-png.mjs";

const config = environment();
const world = createWorld(config, "atlc-img");
const results = [];
const PORT = Number(process.env.FICHAS_API_PORT || 8131);
const KEY = "chave-falsa-de-imagem";
const COST = 40_000;
const ROLES = ["dono", "mestre", "jogador", "convidado", "fora"];

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 8).join("\n      ")]); }
}

let mode = "ok";
const generated = png(64, 48);
const geminiReply = (body) => ({ body });
const inline = (extra = {}) => ({ inlineData: { mimeType: "image/png", data: generated.toString("base64") }, ...extra });
const fake = await startFake(() => ({
  gemini: geminiReply({
    candidates: [{ finishReason: "STOP", content: { parts: [inline({ thought: true }), { text: "Aqui está." }, inline()] } }],
    usageMetadata: {
      promptTokenCount: 12, candidatesTokenCount: 1160, thoughtsTokenCount: 500, totalTokenCount: 1672,
      candidatesTokensDetails: [{ modality: "IMAGE", tokenCount: 1120 }, { modality: "TEXT", tokenCount: 40 }],
    },
  }),
  "gemini-blocked": geminiReply({ candidates: [{ finishReason: "IMAGE_SAFETY" }], usageMetadata: { promptTokenCount: 10, thoughtsTokenCount: 100 } }),
  ok: { headers: { "content-type": "image/png" }, body: generated },
  429: { status: 429, headers: { "retry-after": "7" }, body: {} },
  500: { status: 500, body: {} },
  text: { headers: { "content-type": "image/png" }, body: "<html>nao e imagem</html>" },
  big: { headers: { "content-type": "image/png" }, body: Buffer.alloc(8 * 1024 * 1024) },
  redirect: { status: 302, headers: { location: `${config.url}/rest/v1/` }, body: "" },
  url: { body: { url: `${config.url}/rest/v1/` } },
}[mode] ?? null));

const providerEnv = {
  IMAGE_GEN_ENABLED: "true", IMAGE_GEN_URL: `${fake.base}/generate`, IMAGE_GEN_API_KEY: KEY, IMAGE_GEN_MODEL: "modelo-falso",
  IMAGE_GEN_PROVIDER: "falso", IMAGE_GEN_COST_MICRO_USD: String(COST), IMAGE_GEN_TIMEOUT_SECONDS: "2",
};
let off, on, budgetBefore, campaign, other;

const service = (path, options) => world.must("service", path, options);
const rpcCall = (name, body) => service(`rpc/${name}`, { method: "POST", body });
const budget = async () => (await service("ai_budget_state?select=image_reserved_micro,image_spent_micro,reserved_micro,spent_micro,month_start"))[0];
const resetRate = () => service("ai_budget_rate_events?created_at=gte.2000-01-01", { method: "DELETE" });
const images = () => service(`campaign_images?campaign_id=eq.${campaign.id}&select=*&order=created_at`);
let nextPort = PORT + 1;
/** O limite de taxa fica na memória do processo: cada bloco começa com uma API nova. */
async function fresh(extra = {}) {
  on?.stop();
  process.env.FICHAS_API_PORT = String((nextPort += 1));
  on = await startApi(config, { env: { SUPABASE_SERVICE_ROLE_KEY: config.service, ...providerEnv, ...extra } });
  logs.push(on.log);
}
const logs = [];
const lastOperation = async () => (await service(`ai_budget_operations?campaign_id=eq.${campaign.id}&select=status,actual_micro&order=created_at.desc&limit=1`))[0];
const as = (role) => world.accounts[role].token;

async function api(base, role, path, { method = "GET", body, raw, type } = {}) {
  const response = await fetch(`${base}${path}`, {
    method, signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${as(role)}`, ...(body ? { "Content-Type": "application/json" } : {}), ...(type ? { "Content-Type": type } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
}
const root = (campaignId = campaign.id) => `/api/v1/campaigns/${campaignId}/images`;
const upload = (role, data = png(32, 16), { type = "image/png", title = "Planta", base = on.base, campaignId } = {}) =>
  api(base, role, `${root(campaignId)}?title=${encodeURIComponent(title)}&license=CC0`, { method: "POST", raw: data, type });
const generate = (role, extra = {}, campaignId) => api(on.base, role, `${root(campaignId)}/generate`,
  { method: "POST", body: { prompt: "Uma cripta úmida", title: "Cripta", idempotency_key: randomUUID(), ...extra } });

/** Baixa o arquivo pelo Storage com o token da pessoa: é o que as políticas liberam. */
const file = async (role, path) => (await fetch(`${config.url}/storage/v1/object/authenticated/campaign-images/${path}`,
  { headers: { apikey: config.publishable, Authorization: `Bearer ${as(role)}` } }));
const readers = async (path) => {
  const seen = [];
  for (const role of ROLES) if ((await file(role, path)).status === 200) seen.push(role);
  return seen;
};

async function main() {
  await world.createAccounts(ROLES);
  campaign = await world.createCampaign("mesa");
  other = await world.createCampaign("outra", "fora", {});
  off = await startApi(config, { env: { SUPABASE_SERVICE_ROLE_KEY: config.service, IMAGE_GEN_ENABLED: "" } });
  await fresh();
  budgetBefore = await budget();
  let uploaded;

  await check("desligada por padrão: o envio funciona e a geração não chama ninguém", async () => {
    const { upload: stored, generation, usage: used } = (await api(off.base, "dono", `${root()}/config`)).body;
    assert.deepEqual([stored, generation, used.images, used.max_images], [true, false, 0, 200]);
    const refused = await api(off.base, "dono", `${root()}/generate`, { method: "POST", body: { prompt: "abc", title: "x", idempotency_key: randomUUID() } });
    assert.equal(refused.status, 503);
    assert.equal((await upload("dono", png(8, 8), { base: off.base })).status, 201);
    assert.equal(fake.calls.length, 0);
  });

  await check("papéis no envio: só dono e mestre", async () => {
    const statuses = {};
    for (const role of ROLES) statuses[role] = (await upload(role, undefined, { title: `de ${role}` })).status;
    assert.deepEqual(statuses, { dono: 201, mestre: 201, jogador: 403, convidado: 403, fora: 404 });
    uploaded = (await images()).find((row) => row.title === "de dono");
    assert.deepEqual([uploaded.origin, uploaded.author_id, uploaded.license, uploaded.width, uploaded.height], ["upload", world.accounts.dono.id, "CC0", 32, 16]);
  });

  await check("o Storage não aceita envio direto de nenhum papel", async () => {
    for (const role of ROLES) {
      const response = await fetch(`${config.url}/storage/v1/object/campaign-images/${campaign.id}/${randomUUID()}.png`, {
        method: "POST", headers: { apikey: config.publishable, Authorization: `Bearer ${as(role)}`, "Content-Type": "image/png" }, body: png(4, 4),
      });
      assert.ok(response.status >= 400, `${role}: ${response.status}`);
    }
  });

  await check("tipo pelos bytes e tamanho: texto disfarçado, tipo trocado, lado grande e mais de 5 MB são recusados", async () => {
    assert.equal((await upload("dono", Buffer.from("<svg/>"))).status, 422);
    assert.equal((await upload("dono", png(8, 8), { type: "image/jpeg" })).status, 422);
    assert.equal((await upload("dono", png(5000, 2))).status, 413);
    assert.equal((await upload("dono", Buffer.alloc(6 * 1024 * 1024))).status, 413);
    const large = png(1500, 1200, { noise: true });
    assert.ok(large.length > 1_048_576, "o caso precisa passar de 1 MB");
    assert.equal((await upload("dono", large, { title: "grande" })).status, 201);
  });

  await check("imagem privada: só narradores leem o arquivo e a procedência", async () => {
    assert.deepEqual(await readers(uploaded.storage_path), ["dono", "mestre"]);
    for (const role of ["jogador", "convidado", "fora"]) {
      assert.deepEqual((await world.rest(as(role), "campaign_images?select=id")).body, [], role);
      const list = await world.rest(as(role), "rpc/list_shared_campaign_images", { method: "POST", body: { p_campaign_id: campaign.id } });
      assert.deepEqual(list.body, [], role);
      const signed = await fetch(`${config.url}/storage/v1/object/sign/campaign-images/${uploaded.storage_path}`, {
        method: "POST", headers: { apikey: config.publishable, Authorization: `Bearer ${as(role)}`, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 60 }),
      });
      assert.ok(signed.status >= 400, `${role} assinou: ${signed.status}`);
    }
  });

  await check("fundo de mapa: jogador e convidado leem só com mapa compartilhado e sem névoa", async () => {
    const document = { version: 2, width: 4000, height: 3000, system_key: null, grid: { kind: "square", size: 250, visible: true }, background: "grass", structures: [], pins: [] };
    const [map] = await world.must(as("dono"), "maps", { method: "POST", body: { campaign_id: campaign.id, name: "porão", created_by: world.accounts.dono.id, document, background_image_id: uploaded.id } });
    const patch = (body) => world.must(as("dono"), `maps?id=eq.${map.id}`, { method: "PATCH", body });
    const playerMap = async () => (await world.rest(as("jogador"), "rpc/get_player_map", { method: "POST", body: { p_map_id: map.id } })).body;
    assert.deepEqual(await readers(uploaded.storage_path), ["dono", "mestre"]);
    await patch({ shared_with_players: true });
    assert.deepEqual(await readers(uploaded.storage_path), ["dono", "mestre", "jogador", "convidado"]);
    assert.equal((await playerMap()).background_path, uploaded.storage_path);
    await patch({ document: { ...document, fog: { enabled: true, regions: [] } } });
    assert.deepEqual(await readers(uploaded.storage_path), ["dono", "mestre"]);
    assert.equal((await playerMap()).background_path, null);
    const foreign = await world.rest("service", "maps", { method: "POST", body: { campaign_id: other.id, name: "x", created_by: world.accounts.fora.id, document, background_image_id: uploaded.id } });
    assert.ok(foreign.status >= 400, "outra mesa não usa a imagem");
    await patch({ shared_with_players: false });
  });

  await check("gerar: guarda a procedência, cobra uma vez e a repetição não chama de novo", async () => {
    await resetRate();
    const key = randomUUID();
    const before = await budget();
    const first = await generate("mestre", { idempotency_key: key, width: 1536, height: 1024 });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const calls = fake.calls.length;
    const again = await generate("mestre", { idempotency_key: key, width: 1536, height: 1024 });
    assert.equal(again.body.id, first.body.id);
    assert.equal(fake.calls.length, calls);
    assert.equal((await budget()).image_spent_micro, before.image_spent_micro + COST);
    assert.equal((await budget()).spent_micro, before.spent_micro, "o texto não é tocado");
    const [row] = await service(`campaign_images?id=eq.${first.body.id}&select=*`);
    assert.deepEqual([row.origin, row.provider, row.model, row.prompt, row.params, row.author_id, row.width, row.height],
      ["generated", "falso", "modelo-falso", "Uma cripta úmida", { width: 1536, height: 1024 }, world.accounts.mestre.id, 64, 48]);
    assert.equal(fake.calls.at(-1).headers.authorization, `Bearer ${KEY}`);
    // Editar e usar como fundo não tocam na procedência; o narrador não a reescreve.
    await world.must(as("dono"), `campaign_images?id=eq.${row.id}`, { method: "PATCH", body: { title: "Novo título", shared: true } });
    const forged = await world.rest(as("dono"), `campaign_images?id=eq.${row.id}`, { method: "PATCH", body: { prompt: "outro", provider: "outro" } });
    assert.ok(forged.status >= 400);
    const [after] = await service(`campaign_images?id=eq.${row.id}&select=prompt,provider,title`);
    assert.deepEqual(after, { prompt: "Uma cripta úmida", provider: "falso", title: "Novo título" });
    assert.deepEqual(await readers(row.storage_path), ["dono", "mestre", "jogador", "convidado"]);
    const shared = await world.rest(as("convidado"), "rpc/list_shared_campaign_images", { method: "POST", body: { p_campaign_id: campaign.id } });
    assert.deepEqual(Object.keys(shared.body[0]).sort(), ["height", "id", "license", "origin", "storage_path", "title", "width"]);
  });

  const failures = [
    ["429", 429, ["settled", 0]], ["500", 502, ["uncertain", null]], ["timeout", 502, ["uncertain", null]],
    ["text", 502, ["settled", COST]], ["big", 502, ["settled", COST]], ["redirect", 502, ["uncertain", null]], ["url", 502, ["settled", COST]],
  ];
  for (const [scenario, status, ledger] of failures) {
    await check(`provedor responde "${scenario}": nada é gravado e o livro fica ${ledger[0]}`, async () => {
      await resetRate();
      await fresh();
      const count = (await images()).length;
      const calls = fake.calls.length;
      mode = scenario;
      const reply = await generate("dono");
      mode = "ok";
      assert.equal(reply.status, status, JSON.stringify(reply.body));
      if (scenario === "429") assert.equal(reply.headers.get("retry-after"), "7");
      assert.equal((await images()).length, count);
      assert.equal(fake.calls.length, calls + 1);
      const operation = await lastOperation();
      assert.deepEqual([operation.status, operation.actual_micro], ledger);
    });
  }

  await check("orçamento mensal: com saldo para uma imagem, dois pedidos simultâneos geram uma", async () => {
    await resetRate();
    await fresh();
    await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: { image_reserved_micro: 0, image_spent_micro: 15_000_000 - COST - 10, reserved_micro: 0, spent_micro: 0 } });
    const calls = fake.calls.length;
    const replies = await Promise.all([generate("dono"), generate("fora", {}, other.id)]);
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [201, 429], JSON.stringify(replies.map((reply) => reply.body)));
    assert.equal(fake.calls.length, calls + 1);
    assert.equal((await budget()).image_spent_micro, 15_000_000 - 10);
  });

  await check("papéis na geração e na exclusão", async () => {
    await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: budgetBefore });
    await resetRate();
    await fresh();
    for (const [role, status] of [["jogador", 403], ["convidado", 403], ["fora", 404]]) {
      assert.equal((await generate(role)).status, status, role);
      assert.equal((await api(on.base, role, `${root()}/${uploaded.id}`, { method: "DELETE" })).status, status, role);
    }
    assert.equal((await api(on.base, "fora", `${root(other.id)}/${uploaded.id}`, { method: "DELETE" })).status, 404, "imagem de outra mesa");
    assert.equal((await api(on.base, "mestre", `${root()}/${uploaded.id}`, { method: "DELETE" })).status, 204);
    assert.equal((await file("dono", uploaded.storage_path)).status >= 400, true);
    assert.equal((await service(`campaign_images?id=eq.${uploaded.id}&select=id`)).length, 0);
  });

  const rpc = (name, body) => service(`rpc/${name}`, { method: "POST", body });
  const usage = (campaignId) => rpc("campaign_image_usage", { p_campaign_id: campaignId });
  const objects = async (campaignId) => (await (await fetch(`${config.url}/storage/v1/object/list/campaign-images`, {
    method: "POST", headers: { apikey: config.service, Authorization: `Bearer ${config.service}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: campaignId, limit: 1000 }),
  })).json()).map((item) => item.name).sort();
  const hold = (campaignId, size) => rpc("campaign_image_reserve", { p_campaign_id: campaignId, p_image_id: randomUUID(), p_bytes: size });
  let full;

  await check("Gemini falso: rascunho ignorado, proporção, consumo real no livro e tetos separados", async () => {
    await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: { reserved_micro: 0, spent_micro: 15_000_000, image_reserved_micro: 0, image_spent_micro: 0 } });
    await resetRate();
    await fresh({ IMAGE_GEN_PROVIDER: "gemini", IMAGE_GEN_URL: fake.base, IMAGE_GEN_MODEL: "", IMAGE_GEN_COST_MICRO_USD: "" });
    mode = "gemini";
    const calls = fake.calls.length;
    const reply = await generate("dono", { width: 1024, height: 1536 });
    assert.equal(reply.status, 201, JSON.stringify(reply.body));
    const sent = fake.calls[calls];
    assert.equal(sent.path, "/v1/models/gemini-nano-banana-3:generateContent");
    assert.equal(sent.headers["x-goog-api-key"], KEY);
    assert.ok(JSON.stringify(sent).includes("2:3") && !sent.path.includes(KEY));
    assert.deepEqual([reply.body.provider, reply.body.width, reply.body.height], ["gemini", 64, 48]);
    assert.deepEqual(await lastOperation(), { status: "settled", actual_micro: 37_668 });
    const book = await budget();
    assert.deepEqual([book.image_spent_micro, book.image_reserved_micro, book.spent_micro], [37_668, 0, 15_000_000]);
    mode = "gemini-blocked";
    const blocked = await generate("dono");
    assert.equal(blocked.status, 502);
    assert.match(blocked.body.detail, /bloqueou/);
    assert.deepEqual(await lastOperation(), { status: "settled", actual_micro: 765 });
    mode = "ok";
  });

  await check("tetos separados com pedidos simultâneos: cada livro admite o seu último pedido", async () => {
    await resetRate();
    await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: { reserved_micro: 0, spent_micro: 14_999_000, image_reserved_micro: 0, image_spent_micro: 14_999_000 } });
    const operations = { text: randomUUID(), image: randomUUID() };
    const reserve = (kind, operation, campaignId, user) => rpcCall("ai_budget_reserve",
      { p_campaign_id: campaignId, p_user_id: world.accounts[user].id, p_operation_id: operation, p_reserve_micro: 1000, p_kind: kind });
    const [text, image] = await Promise.all([
      reserve("text", operations.text, campaign.id, "dono"), reserve("image", operations.image, other.id, "fora"),
    ]);
    assert.deepEqual([text.reason, image.reason], ["ok", "ok"]);
    for (const operation of Object.values(operations)) assert.equal(await rpcCall("ai_budget_cancel", { p_operation_id: operation }), true);
    const book = await budget();
    assert.deepEqual([book.reserved_micro, book.image_reserved_micro], [0, 0]);
    await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: budgetBefore });
  });

  await check("última vaga: dois envios e duas gerações simultâneos, só um grava e o perdedor não paga", async () => {
    await resetRate();
    await fresh();
    full = await world.createCampaign("cheia");
    for (let used = 0; used < 199; used += 40) await Promise.all(Array.from({ length: Math.min(40, 199 - used) }, () => hold(full.id, 1)));
    const uploads = await Promise.all(["dono", "mestre"].map((role) => upload(role, png(16, 16), { campaignId: full.id })));
    assert.deepEqual(uploads.map((reply) => reply.status).sort(), [201, 413], JSON.stringify(uploads.map((reply) => reply.body)));
    assert.match(uploads.find((reply) => reply.status === 413).body.detail, /já usa 200 de 200 imagens/);
    assert.equal((await objects(full.id)).length, 1, "o arquivo recusado não fica no bucket");
    const saved = uploads.find((reply) => reply.status === 201).body;
    assert.equal((await api(on.base, "dono", `${root(full.id)}/${saved.id}`, { method: "DELETE" })).status, 204);
    const calls = fake.calls.length;
    const spent = (await budget()).image_spent_micro;
    const generated = await Promise.all([generate("dono", {}, full.id), generate("mestre", {}, full.id)]);
    assert.deepEqual(generated.map((reply) => reply.status).sort(), [201, 413], JSON.stringify(generated.map((reply) => reply.body)));
    assert.equal(fake.calls.length, calls + 1, "o provedor só é chamado para quem tem vaga");
    assert.equal((await budget()).image_spent_micro, spent + COST);
    assert.equal((await usage(full.id)).images, 200);
    assert.equal((await objects(full.id)).length, 1);
  });

  await check("duas transações na última vaga: a segunda espera a trava e é recusada", async () => {
    const tight = await world.createCampaign("trava");
    for (let used = 0; used < 199; used += 40) await Promise.all(Array.from({ length: Math.min(40, 199 - used) }, () => hold(tight.id, 1)));
    const session = (sql) => {
      const child = spawn("docker", ["exec", "-i", dbContainer(), "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"]);
      let out = "", errors = "", begun;
      const started = new Promise((resolve) => { begun = resolve; });
      child.stdout.on("data", (chunk) => { out += chunk; if (out.includes("held")) begun(); });
      child.stderr.on("data", (chunk) => { errors += chunk; });
      const done = new Promise((resolve) => child.on("close", (code) => { begun(); resolve({ code, errors }); }));
      child.stdin.end(sql);
      return { started, done };
    };
    const reserve = `select public.campaign_image_reserve('${tight.id}', gen_random_uuid(), 1);`;
    const first = session(`begin;\n${reserve}\n\\echo held\nselect pg_sleep(2);\ncommit;\n`);
    await first.started;
    const second = await session(`${reserve}\n`).done;
    assert.equal((await first.done).code, 0);
    assert.ok(second.code !== 0 && second.errors.includes("campaign_image_quota"), JSON.stringify(second));
    assert.equal((await usage(tight.id)).images, 200);
  });

  await check("cota por conta: somar campanhas não contorna, e os cinco papéis veem o que podem", async () => {
    await resetRate();
    await fresh();
    const free = 1024 ** 3 - (await usage(campaign.id)).account_bytes;
    for (let left = free - 100, index = 0; left > 0; index += 1) {
      const extra = await world.createCampaign(`extra${index}`);
      const size = Math.min(left, 250 * 1024 ** 2);
      await hold(extra.id, size);
      left -= size;
    }
    const calls = fake.calls.length;
    const refused = await upload("mestre", png(32, 32), { campaignId: campaign.id });
    assert.equal(refused.status, 413, JSON.stringify(refused.body));
    assert.match(refused.body.detail, /conta do dono/);
    assert.equal((await generate("dono")).status, 413);
    assert.equal(fake.calls.length, calls);
    const statuses = {};
    for (const role of ROLES) statuses[role] = (await api(on.base, role, `${root()}/config`)).status;
    assert.deepEqual(statuses, { dono: 200, mestre: 200, jogador: 403, convidado: 403, fora: 404 });
    const shown = (await api(on.base, "mestre", `${root()}/config`)).body.usage;
    assert.deepEqual([shown.max_images, shown.max_bytes, shown.max_account_bytes], [200, 250 * 1024 ** 2, 1024 ** 3]);
    assert.equal(shown.account_bytes, 1024 ** 3 - 100);
    assert.equal((await upload("fora", png(8, 8), { campaignId: other.id })).status, 201, "outra conta tem cota própria");
    for (const role of ROLES) {
      const direct = await world.rest(as(role), "rpc/campaign_image_reserve", { method: "POST", body: { p_campaign_id: campaign.id, p_image_id: randomUUID(), p_bytes: 1 } });
      assert.ok(direct.status === 403 || direct.status === 404, `${role}: ${direct.status}`);
    }
  });

  await check("campanha apagada: o arquivo conta até a limpeza, que acontece no envio seguinte", async () => {
    await resetRate();
    const gone = await world.createCampaign("apagada", "fora", {});
    assert.equal((await upload("fora", png(8, 8), { campaignId: gone.id })).status, 201);
    const before = (await usage(other.id)).account_bytes;
    await service(`campaigns?id=eq.${gone.id}`, { method: "DELETE" });
    assert.equal((await usage(other.id)).account_bytes, before);
    assert.equal((await objects(gone.id)).length, 1);
    assert.equal((await upload("fora", png(8, 8), { campaignId: other.id })).status, 201);
    assert.equal((await objects(gone.id)).length, 0);
    assert.ok((await usage(other.id)).account_bytes <= before);
  });

  await check("limite de taxa do envio: a 11a tentativa no minuto é recusada", async () => {
    await fresh();
    const statuses = [];
    for (let index = 0; index < 11; index += 1) statuses.push((await upload("convidado", png(4, 4))).status);
    assert.deepEqual(statuses.slice(-2), [403, 429], statuses.join());
  });

  await check("o registro da API não traz a chave do provedor", async () => {
    assert.ok(logs.every((log) => !log().includes(KEY)));
  });
}

async function removeFiles() {
  const rows = await service(`campaign_images?campaign_id=in.(${world.campaigns.join(",")})&select=storage_path`);
  if (!rows.length) return;
  await fetch(`${config.url}/storage/v1/object/campaign-images`, {
    method: "DELETE", headers: { apikey: config.service, Authorization: `Bearer ${config.service}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: rows.map((row) => row.storage_path) }),
  });
}

try { await main(); }
finally {
  if (budgetBefore) await service("ai_budget_state?singleton=eq.true", { method: "PATCH", body: budgetBefore });
  if (world.campaigns.length) await removeFiles().catch((error) => console.log("limpeza de arquivos:", error.message));
  off?.stop(); on?.stop(); await fake.stop();
  const failures = await world.cleanup();
  if (failures.length) console.log("limpeza:", failures.join("; "));
}
for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? `\n      ${detail}` : ""}`);
console.log(`${results.filter(([ok]) => ok).length}/${results.length}`);
process.exit(results.every(([ok]) => ok) ? 0 : 1);
