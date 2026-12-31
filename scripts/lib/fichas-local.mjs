// Apoio dos testes de fichas (FIC) contra o Supabase local: guarda de URL, contas
// reais do Auth, PostgREST, API FastAPI e limpeza restrita ao que a execução criou.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ROLES = ["dono", "mestre", "jogador", "convidado", "fora"];
export const PASSWORD = `Fica-${randomUUID()}`;

export function localUrl(value, label) {
  if (!value) throw new Error(`Defina ${label}.`);
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname) || url.username || url.password) {
    throw new Error(`${label} precisa apontar para 127.0.0.1 ou localhost; recebido ${url.hostname}.`);
  }
  return url.origin;
}

export function environment() {
  const env = process.env;
  const url = localUrl(env.SUPABASE_URL || env.API_URL, "SUPABASE_URL");
  const publishable = env.SUPABASE_PUBLISHABLE_KEY || env.PUBLISHABLE_KEY || env.ANON_KEY;
  const service = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY;
  if (!publishable || !service) throw new Error("Defina SUPABASE_PUBLISHABLE_KEY e SUPABASE_SERVICE_ROLE_KEY no ambiente.");
  return { url, publishable, service, mailpit: localUrl(env.MAILPIT_URL || "http://127.0.0.1:54324", "MAILPIT_URL") };
}

async function call(url, { method = "GET", headers = {}, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: response.status, body: parsed, headers: response.headers };
}

/** Sessão de trabalho: cinco contas, campanhas criadas e limpeza. */
export function createWorld(config, prefix = "fica") {
  const stamp = `${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
  const accounts = {};
  const campaigns = [];
  const userIds = [];

  const rest = (token, path, { method = "GET", body, prefer } = {}) => call(`${config.url}/rest/v1/${path}`, {
    method, body,
    headers: {
      apikey: token === "service" ? config.service : config.publishable,
      Authorization: `Bearer ${token === "service" ? config.service : token}`,
      ...(method === "GET" ? {} : { Prefer: prefer ?? "return=representation" }),
    },
  });

  /** Escrita de preparação: precisa dar certo. */
  async function must(token, path, options) {
    const result = await rest(token, path, options);
    if (result.status >= 300) throw new Error(`${options?.method ?? "GET"} ${path}: ${result.status} ${JSON.stringify(result.body)}`);
    return result.body;
  }

  async function createAccounts(roles = ROLES) {
    for (const role of roles) {
      const email = `${prefix}-${role}-${stamp}@example.test`;
      const admin = await call(`${config.url}/auth/v1/admin/users`, {
        method: "POST", body: { email, password: PASSWORD, email_confirm: true },
        headers: { apikey: config.service, Authorization: `Bearer ${config.service}` },
      });
      if (admin.status >= 300) throw new Error(`conta ${role}: ${admin.status} ${JSON.stringify(admin.body)}`);
      userIds.push(admin.body.id);
      const session = await call(`${config.url}/auth/v1/token?grant_type=password`, {
        method: "POST", body: { email, password: PASSWORD }, headers: { apikey: config.publishable },
      });
      if (session.status !== 200) throw new Error(`login ${role}: ${session.status}`);
      accounts[role] = { id: admin.body.id, email, token: session.body.access_token };
    }
    return accounts;
  }

  /** Campanha criada pelo próprio dono; mestre, jogador e convidado entram por ele. */
  async function createCampaign(label, ownerRole = "dono", members = { mestre: "master", jogador: "player", convidado: "guest" }) {
    const owner = accounts[ownerRole];
    // Sem RETURNING: a política de leitura de campanhas não enxerga a linha no próprio INSERT.
    const campaign = { id: randomUUID(), name: `${prefix}-${label}-${stamp}` };
    await must(owner.token, "campaigns", { method: "POST", prefer: "return=minimal", body: { ...campaign, owner_id: owner.id } });
    campaigns.push(campaign.id);
    for (const [role, memberRole] of Object.entries(members)) {
      await must(owner.token, "campaign_members", { method: "POST", body: { campaign_id: campaign.id, user_id: accounts[role].id, role: memberRole } });
    }
    return campaign;
  }

  async function cleanup() {
    const failures = [];
    const drop = async (path) => {
      const result = await rest("service", path, { method: "DELETE" });
      if (result.status >= 300) failures.push(`${path}: ${result.status} ${JSON.stringify(result.body)}`);
    };
    for (const id of campaigns) {
      await drop(`character_sheets?campaign_id=eq.${id}`);
      await drop(`ai_requests?campaign_id=eq.${id}`);
      await drop(`system_templates?campaign_id=eq.${id}`);
      await drop(`campaigns?id=eq.${id}`);
    }
    for (const id of userIds) {
      const result = await call(`${config.url}/auth/v1/admin/users/${id}`, {
        method: "DELETE", headers: { apikey: config.service, Authorization: `Bearer ${config.service}` },
      });
      if (result.status >= 300) failures.push(`usuário ${id}: ${result.status} ${JSON.stringify(result.body)}`);
    }
    return failures;
  }

  return { accounts, campaigns, stamp, prefix, rest, must, createAccounts, createCampaign, cleanup };
}

export function apiClient(base) {
  return (token, path, { method = "GET", body } = {}) => call(`${base}${path}`, {
    method, body, headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function waitFor(url, ms = 30000) {
  const limit = Date.now() + ms;
  while (Date.now() < limit) {
    try { if ((await fetch(url, { signal: AbortSignal.timeout(20000) })).status < 500) return; } catch { /* ainda subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Sem resposta de ${url}.`);
}

const owned = new Set();

/** Registra um servidor que este script subiu: ele cai mesmo quando o script morre com erro. */
export function stopOnExit(stop) {
  const once = () => { if (owned.delete(once)) stop(); };
  owned.add(once);
  return once;
}
const stopOwned = () => {
  for (const stop of [...owned].reverse()) try { stop(); } catch { /* segue para o próximo */ }
};
// Um erro não tratado derruba o processo sem passar por "exit": por isso os dois eventos.
process.on("exit", stopOwned);
process.on("uncaughtExceptionMonitor", stopOwned);
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.once(signal, () => process.exit(code));

/** Container do Postgres do mesmo Supabase local do teste; nunca presume o de outra pessoa. */
export function dbContainer() {
  if (process.env.ATL_DB_CONTAINER) return process.env.ATL_DB_CONTAINER;
  const address = process.env.DB_URL || process.env.SUPABASE_URL;
  const port = address ? Number(new URL(address).port) + (process.env.DB_URL ? 0 : 1) : 0;
  const found = port ? spawnSync("docker", ["ps", "--filter", `publish=${port}`, "--filter", "name=supabase_db_", "--format", "{{.Names}}"], { encoding: "utf8" }) : null;
  const names = (found?.stdout ?? "").split("\n").filter(Boolean);
  if (names.length !== 1) throw new Error("Não achei o container do banco deste ambiente. Defina ATL_DB_CONTAINER.");
  return names[0];
}

/** Usa a API recebida em FICHAS_API_URL ou sobe a FastAPI real apontada para o Supabase local. */
export async function startApi(config, { webOrigin, env: extraEnv = {} } = {}) {
  if (process.env.FICHAS_API_URL) {
    const base = localUrl(process.env.FICHAS_API_URL, "FICHAS_API_URL");
    await waitFor(`${base}/health`, 5000);
    return { base, stop: () => {} };
  }
  const port = Number(process.env.FICHAS_API_PORT || 8101);
  const base = `http://127.0.0.1:${port}`;
  if (await fetch(`${base}/health`).then(() => true, () => false)) throw new Error(`Porta ${port} ocupada; defina FICHAS_API_PORT.`);
  const venv = [join(root, "backend", ".venv", "bin", "python"), join(root, "backend", ".venv", "Scripts", "python.exe")].find(existsSync);
  const python = process.env.FICHAS_PYTHON || venv || "python3";
  const child = spawn(python, ["-m", "uvicorn", "app.main:app", "--app-dir", join(root, "backend"), "--host", "127.0.0.1", "--port", String(port)], {
    cwd: join(root, "backend"),
    env: {
      ...process.env,
      SUPABASE_URL: config.url,
      SUPABASE_PUBLISHABLE_KEY: config.publishable,
      SUPABASE_SERVICE_ROLE_KEY: "",
      ...(webOrigin ? { CORS_ORIGINS: webOrigin } : {}),
      ...extraEnv,
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let errors = "";
  child.stderr.on("data", (chunk) => { errors = (errors + chunk).slice(-4000); });
  const stop = stopOnExit(() => { child.kill(); });
  try { await waitFor(`${base}/health`); } catch (error) { stop(); throw new Error(`${error.message}\n${errors}`); }
  return { base, stop, log: () => errors };
}

/** Modelo com os cinco tipos de entrada, um derivado e uma rolagem. */
export function templateSchema(name, version = 1) {
  const field = (id, label, kind, extra = {}) => ({ id, label, kind, required: false, options: [], expression: null, ...extra });
  return {
    name, version, system_key: null,
    fields: [
      field("nome", "Nome", "text", { required: true, character_name: true }),
      field("forca", "Força", "number", { min: 0, max: 10 }),
      field("cor", "Cor", "select", { options: ["azul", "verde"] }),
      field("ativo", "Ativo", "checkbox"),
      field("itens", "Itens", "collection"),
      field("dobro", "Dobro", "formula", { expression: "forca * 2" }),
      field("ataque", "Ataque", "roll", { expression: "1d20+2" }),
    ],
  };
}

export async function createTemplate(world, campaignId, { name, version = 1, status = "approved", role = "dono" }) {
  const account = world.accounts[role];
  const [template] = await world.must(account.token, "system_templates", {
    method: "POST",
    body: {
      campaign_id: campaignId, owner_id: account.id, name, version, status, schema: templateSchema(name, version),
      approved_at: status === "approved" ? new Date().toISOString() : null,
    },
  });
  return template;
}

export const portraitPath = (campaignId, userId) => `${campaignId}/${userId}/${randomUUID()}.webp`;

/** Ficha gravada direto no PostgREST por quem pode (preparação dos cenários). */
export async function createSheet(world, campaignId, templateId, { role = "dono", owner = role, name = "fica-ficha", values = {} } = {}) {
  const [sheet] = await world.must(world.accounts[role].token, "character_sheets", {
    method: "POST",
    body: { campaign_id: campaignId, template_id: templateId, owner_id: world.accounts[owner].id, name, values: { nome: name, ...values } },
  });
  return sheet;
}
