/* GER-06: duas inserções simultâneas no mesmo combate, em Postgres 16 local e descartável.
   Sem rede, sem Supabase remoto. O servidor escuta só num socket dentro do diretório temporário.
   vector não está instalado no Postgres local: a extensão é retirada e a coluna vira real[]. */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUPABASE_FIXTURE } from "./test-db.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = process.env.PG_BIN ?? "/usr/lib/postgresql/16/bin";
const isRoot = process.getuid?.() === 0;
// O Postgres recusa rodar como root.
const command = (program, args) => isRoot
  ? ["runuser", ["-u", "postgres", "--", path.join(bin, program), ...args]]
  : [path.join(bin, program), args];
const run = (program, args, options = {}) => execFileSync(...command(program, args), { stdio: ["pipe", "pipe", "pipe"], encoding: "utf8", ...options });

const scratch = mkdtempSync(path.join(process.env.PG_SCRATCH ?? os.tmpdir(), "rpg-pg-"));
chmodSync(scratch, 0o700);
if (isRoot) execFileSync("chown", ["postgres", scratch]);
const data = path.join(scratch, "data");
const connection = ["-h", scratch, "-p", "54329", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-A", "-t"];
const psql = (sql) => run("psql", connection, { input: sql }).trim();

function session(name) {
  const child = spawn(...command("psql", connection), { env: { ...process.env, PGAPPNAME: name } });
  let out = "", err = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { err += chunk; });
  const done = new Promise((resolve, reject) => child.on("close", (code) => code ? reject(new Error(err)) : resolve(out.trim())));
  return { send: (sql) => child.stdin.write(`${sql}\n`), end: () => { child.stdin.end(); return done; }, output: () => out };
}

async function until(check, what) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Tempo esgotado: ${what}`);
}

const MASTER = "18000000-0000-0000-0000-000000000001";
const CAMPAIGN = "28000000-0000-0000-0000-000000000001";
const COMBAT = "58000000-0000-0000-0000-000000000001";
const login = `set role authenticated; select set_config('request.jwt.claim.sub', '${MASTER}', false) \\gset`;
const apply = (key, name, initiative, save = true) => `select public.rpg_apply_generated_content('${CAMPAIGN}', '${key}', 'generator',
  '{"kind":"enemy"}'::jsonb, '${name}', 'npc', '{}'::jsonb, ${save}, '${COMBAT}', ${initiative}, 7, null);`;

/** A transação de A fica aberta até B aparecer esperando a trava. */
async function race(first, second) {
  const a = session("ger-a");
  a.send(`${login}\nbegin;\n${first}\n\\echo APPLIED`);
  await until(() => a.output().includes("APPLIED"), "primeira inserção");
  const b = session("ger-b");
  b.send(`${login}\n${second}`);
  const finished = b.end();
  await until(() => psql("select count(*) from pg_stat_activity where application_name = 'ger-b' and wait_event_type = 'Lock'") === "1",
    "segunda conexão esperando a trava");
  a.send("commit;");
  const [left, right] = await Promise.all([a.end(), finished]);
  return [left, right].map((text) => JSON.parse(text.split("\n").find((line) => line.startsWith("{"))));
}

const participants = () => JSON.parse(psql(`select state from public.combat_sessions where id = '${COMBAT}'`));

try {
  run("initdb", ["-D", data, "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C.UTF-8"]);
  run("pg_ctl", ["-D", data, "-w", "-l", path.join(scratch, "log"), "-o", `-k ${scratch} -p 54329 -c listen_addresses=''`, "start"], { stdio: "ignore" });
  psql(SUPABASE_FIXTURE);
  const migrations = readdirSync(path.join(root, "supabase/migrations")).filter((file) => file.endsWith(".sql")).sort();
  for (const file of migrations) {
    psql(readFileSync(path.join(root, "supabase/migrations", file), "utf8")
      .replace("create extension if not exists vector;", "").replaceAll("vector(1536)", "real[]"));
  }
  psql(`insert into auth.users (id, aud, role, email) values ('${MASTER}', 'authenticated', 'authenticated', 'race@example.test');
    insert into public.campaigns (id, owner_id, name) values ('${CAMPAIGN}', '${MASTER}', 'Race');
    insert into public.combat_sessions (id, campaign_id, title, state, active, created_by) values ('${COMBAT}', '${CAMPAIGN}', 'Cena',
      '{"round":1,"turn":1,"paused":false,"participants":[{"id":"a","name":"Ana","initiative":9},{"id":"b","name":"Bruno","initiative":4}]}', true, '${MASTER}');`);

  // Só combate: sem gravar entidade, a única proteção é o `for update` na cena.
  const [one, two] = await race(apply("68000000-0000-0000-0000-000000000001", "Vigia", 12, false), apply("68000000-0000-0000-0000-000000000002", "Vigia", 11, false));
  let state = participants();
  assert.deepEqual(state.participants.map((item) => item.name), ["Vigia", "Vigia 2", "Ana", "Bruno"]);
  assert.deepEqual([one.participant_name, two.participant_name], ["Vigia", "Vigia 2"]);
  assert.equal(state.participants[state.turn].id, "b");

  await race(apply("68000000-0000-0000-0000-000000000004", "Batedor", 8), apply("68000000-0000-0000-0000-000000000005", "Cobrador", 7));
  state = participants();
  assert.deepEqual(state.participants.map((item) => item.name), ["Vigia", "Vigia 2", "Ana", "Batedor", "Cobrador", "Bruno"]);
  assert.equal(state.participants[state.turn].id, "b");

  const key = "68000000-0000-0000-0000-000000000003";
  const [original, repeated] = await race(apply(key, "Sentinela", 2), apply(key, "Sentinela", 2));
  state = participants();
  assert.equal(state.participants.length, 7);
  assert.deepEqual([original.replayed, repeated.replayed], [false, true]);
  assert.equal(repeated.participant_id, original.participant_id);
  assert.equal(psql(`select count(*) from public.world_entities where campaign_id = '${CAMPAIGN}'`), "3");

  console.log(JSON.stringify({ environment: psql("select version()"), migrations: migrations.length, scenarios: 3 }, null, 2));
} finally {
  try { run("pg_ctl", ["-D", data, "-w", "-m", "immediate", "stop"], { stdio: "ignore" }); } catch { /* não chegou a subir */ }
  rmSync(scratch, { recursive: true, force: true });
}
