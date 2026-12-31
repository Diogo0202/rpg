import test from "node:test";
import assert from "node:assert/strict";
import { securityHeaders } from "../lib/security-headers.ts";

const ENV = ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_CLARITY_ENABLED", "NEXT_PUBLIC_CLARITY_PROJECT_ID", "NEXT_PUBLIC_ADSENSE_ENABLED"];

function headersWith(env, development = false) {
  const saved = Object.fromEntries(ENV.map((name) => [name, process.env[name]]));
  for (const name of ENV) delete process.env[name];
  Object.assign(process.env, env);
  try {
    return Object.fromEntries(securityHeaders(development).map(({ key, value }) => [key, value]));
  } finally {
    for (const name of ENV) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
}

const directive = (policy, name) => policy.split("; ").find((item) => item.startsWith(`${name} `))?.split(" ").slice(1);

test("o site recusa ser aberto dentro de outra página", () => {
  const headers = headersWith({});
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.deepEqual(directive(headers["Content-Security-Policy"], "frame-ancestors"), ["'none'"]);
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
});

test("a política aplicada não restringe scripts, conexões nem imagens", () => {
  const enforced = headersWith({})["Content-Security-Policy"];
  for (const name of ["default-src", "script-src", "connect-src", "img-src", "frame-src"]) assert.equal(directive(enforced, name), undefined);
});

test("a política em observação usa a origem da API e o WebSocket do Supabase", () => {
  const policy = headersWith({
    NEXT_PUBLIC_API_URL: "https://api.example.com/base/",
    NEXT_PUBLIC_SUPABASE_URL: "https://projeto.supabase.co",
  })["Content-Security-Policy-Report-Only"];
  assert.deepEqual(directive(policy, "connect-src"), ["'self'", "https://api.example.com", "https://projeto.supabase.co", "wss://projeto.supabase.co"]);
  assert.ok(directive(policy, "frame-src").includes("https://open.spotify.com"));
});

test("endereço vazio ou inválido não injeta diretiva", () => {
  const policy = headersWith({
    NEXT_PUBLIC_API_URL: "nada; script-src *",
    NEXT_PUBLIC_SUPABASE_URL: "javascript:alert(1)",
  })["Content-Security-Policy-Report-Only"];
  assert.deepEqual(directive(policy, "connect-src"), ["'self'"]);
});

test("Clarity só entra quando ligado, e eval só no desenvolvimento", () => {
  const off = headersWith({})["Content-Security-Policy-Report-Only"];
  assert.doesNotMatch(off, /clarity|unsafe-eval/);
  const on = headersWith({ NEXT_PUBLIC_CLARITY_ENABLED: "true", NEXT_PUBLIC_CLARITY_PROJECT_ID: "abcdefgh12" }, true)["Content-Security-Policy-Report-Only"];
  assert.ok(directive(on, "script-src").includes("https://*.clarity.ms"));
  assert.ok(directive(on, "script-src").includes("'unsafe-eval'"));
});
