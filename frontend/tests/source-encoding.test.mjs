import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// UTF-8 lido como Windows-1252 e salvo de novo troca cada letra acentuada por duas. "Ã" e "Â" seguidos de letra continuam válidos.
const C1 = "\\u0080-\\u00BF\\u0152\\u0153\\u0160\\u0161\\u0178\\u017D\\u017E\\u0192\\u02C6\\u02DC\\u2013-\\u2022\\u2026\\u2030\\u2039\\u203A\\u20AC\\u2122";
const BROKEN = new RegExp(`[\\u00C2\\u00C3][${C1}]|\\u00E2[${C1}]{2}|\\u00EF\\u00BB\\u00BF|\\uFFFD`);
const root = fileURLToPath(new URL("../../", import.meta.url));
const SKIP = new Set(["node_modules", ".next", "dist", "__pycache__", ".venv", "public"]);

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : sources(join(dir, entry.name));
    return /\.(tsx?|mjs|cjs|jsx?|py|json|css)$/.test(entry.name) ? [join(dir, entry.name)] : [];
  });
}

test("o código-fonte não tem UTF-8 decodificado errado", () => {
  const found = ["mobile/src", "frontend", "shared", "backend/app"].flatMap((dir) => sources(join(root, dir)))
    .flatMap((file) => readFileSync(file, "utf8").split("\n").flatMap((line, index) => BROKEN.test(line) ? [`${relative(root, file)}:${index + 1}`] : []));
  assert.deepEqual(found, []);
});
