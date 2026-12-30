import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { pgtap } from "@electric-sql/pglite-pgtap";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Papéis, auth, storage e publicação que o Supabase entrega antes das migrations. */
export const SUPABASE_FIXTURE = `
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, aud text, role text, email text);
    create function auth.uid() returns uuid language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', current_user)
    $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text,
      public boolean,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select,insert,update,delete on storage.objects to authenticated;
    -- O Supabase concede EXECUTE em toda função nova de public; revogar só de PUBLIC não basta.
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    -- Supabase supplies this publication before application migrations.
    create publication supabase_realtime;
`;

/** Local Postgres WASM only: no network, Supabase project or credentials. */
export async function createTestDatabase({ through } = {}) {
  const db = new PGlite({ extensions: { vector, pgtap, pgcrypto } });
  await db.exec(`${SUPABASE_FIXTURE}
    create extension pgtap;
  `);
  const files = (await readdir(path.join(root, "supabase/migrations")))
    .filter((name) => name.endsWith(".sql") && (!through || name <= through)).sort();
  let supabaseFunctionGrants = false;
  for (const file of files) {
    // O Supabase concede execute a anon em toda função nova de public. A partir do
    // cofre a emulação vale aqui também, para rpg_anon_functions acusar um revoke incompleto.
    if (!supabaseFunctionGrants && file >= "20261230") {
      await db.exec("alter default privileges in schema public grant execute on functions to anon, authenticated, service_role");
      supabaseFunctionGrants = true;
    }
    try {
      const sql = await readFile(path.join(root, "supabase/migrations", file), "utf8");
      // O Supabase hospedado recusa o BOM com erro de sintaxe; o teste precisa falhar junto.
      if (sql.startsWith("\uFEFF")) throw new Error("arquivo começa com BOM; salve em UTF-8 sem BOM");
      // O Supabase concede tudo em objeto novo de public. Uma view roda como o dono e
      // escreveria por cima do RLS, então as migrations que criam view herdam o padrão.
      const createsView = /create\s+(or\s+replace\s+)?view/i.test(sql);
      const defaults = (verb, preposition) => db.exec(`alter default privileges in schema public ${verb} all on tables ${preposition} anon, authenticated`);
      if (createsView) await defaults("grant", "to");
      await db.exec(sql);
      if (createsView) await defaults("revoke", "from");
    } catch (error) {
      await db.close();
      throw new Error(`Migration ${file}: ${error.message}`, { cause: error });
    }
  }
  return { db, migrations: files };
}

/** Modelos base do produto, lidos do próprio código para o pgTAP não guardar uma cópia. */
async function loadSystemStarters(db) {
  const { SYSTEM_STARTERS } = await import("../shared/rules/system-starters.ts");
  await db.exec(`
    create schema test_fixtures;
    create table test_fixtures.system_starters (id text primary key, template jsonb not null);
    grant usage on schema test_fixtures to authenticated;
    grant select on test_fixtures.system_starters to authenticated;
  `);
  for (const starter of SYSTEM_STARTERS) {
    await db.query("insert into test_fixtures.system_starters (id, template) values ($1, $2::jsonb)", [starter.id, JSON.stringify(starter.template)]);
  }
}

export async function runDatabaseTests({ through, testName, excludeTest } = {}) {
  const { db, migrations } = await createTestDatabase({ through });
  let assertions = 0;
  const failures = [];
  const files = (await readdir(path.join(root, "supabase/tests")))
    .filter((name) => name.endsWith(".test.sql") && (!testName || name.includes(testName)) && (!excludeTest || !name.includes(excludeTest))).sort();
  try {
    await loadSystemStarters(db);
    for (const file of files) {
      try {
        const results = await db.exec((await readFile(path.join(root, "supabase/tests", file), "utf8")).replace(/^\uFEFF/, ""));
        const lines = results.flatMap((result) => result.rows.flatMap((row) => Object.values(row)))
          .filter((value) => typeof value === "string").flatMap((value) => value.split("\n"));
        const tests = lines.filter((line) => /^(?:not )?ok \d+/.test(line));
        assertions += tests.length;
        const bad = lines.filter((line) => /^not ok|^# (?:Looks like|Failed test)/.test(line));
        if (!tests.length || bad.length) failures.push({ file, lines: bad.length ? lines.filter((line) => /^not ok|^#/.test(line)) : ["No TAP assertions emitted"] });
        console.log(`${bad.length ? "FAIL" : "PASS"} ${file}: ${tests.length} assertions`);
      } catch (error) {
        await db.exec("rollback; reset role;");
        failures.push({ file, lines: [error.message] });
        console.log(`FAIL ${file}: ${error.message}`);
      }
    }
  } finally {
    await db.close();
  }
  console.log(JSON.stringify({ environment: "PGlite local Postgres WASM; Auth/Storage fixture", migrations: migrations.length, files: files.length, assertions, failures }, null, 2));
  if (failures.length) process.exitCode = 1;
  return { migrations, assertions, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argument = (name) => {
    const index = process.argv.indexOf(name);
    return index < 0 ? undefined : process.argv[index + 1];
  };
  await runDatabaseTests({ through: argument("--through"), testName: argument("--test"), excludeTest: argument("--exclude") });
}
