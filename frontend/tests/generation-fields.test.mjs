import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { buildContentRequest, buildSystemFields, coerceFieldValue, fieldsToRows, SYSTEM_FIELD_LIMITS, validateSystemFields } from "../lib/generation-fields.ts";
import { detailRows, narratorOnlyDetails, publicGeneratedEntry } from "../lib/generated-content.ts";

test("buildSystemFields converts rows and coerces scalars", () => {
  const result = buildSystemFields([
    { key: " Nível ", value: "3" }, { key: "Dano", value: "1d6" }, { key: "boss", value: "true" }, { key: "", value: "" },
  ]);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.fields, { Nível: 3, Dano: "1d6", boss: true });
});

test("buildSystemFields reports incomplete, invalid and repeated rows", () => {
  assert.match(buildSystemFields([{ key: "", value: "x" }]).errors[0], /nome do campo/);
  assert.match(buildSystemFields([{ key: "força", value: "" }]).errors[0], /valor/);
  assert.match(buildSystemFields([{ key: "a{b}", value: "1" }]).errors[0], /letras/);
  assert.match(buildSystemFields([{ key: "__proto__", value: "1" }]).errors[0], /letras/);
  assert.match(buildSystemFields([{ key: "a", value: "1" }, { key: "a", value: "2" }]).errors[0], /repetido/);
  assert.deepEqual(buildSystemFields([{ key: "a", value: "1" }, { key: "a", value: "2" }]).fields, {});
});

test("buildSystemFields enforces backend limits", () => {
  const tooMany = Array.from({ length: SYSTEM_FIELD_LIMITS.maxKeys + 1 }, (_, i) => ({ key: `k${i}`, value: "v" }));
  assert.match(buildSystemFields(tooMany).errors.join(" "), /no máximo 40/);
  assert.equal(buildSystemFields(tooMany.slice(0, 40)).errors.length, 0);
  assert.match(buildSystemFields([{ key: "k".repeat(61), value: "v" }]).errors[0], /passou de 60/);
  assert.match(buildSystemFields([{ key: "k", value: "v".repeat(501) }]).errors[0], /passou de 500/);
  const big = Array.from({ length: 20 }, (_, i) => ({ key: `campo${i}`, value: "x".repeat(500) }));
  assert.match(buildSystemFields(big).errors.join(" "), /8 KB/);
});

test("coerceFieldValue and fieldsToRows", () => {
  assert.equal(coerceFieldValue("-2.5"), -2.5);
  assert.equal(coerceFieldValue("007x"), "007x");
  assert.deepEqual(fieldsToRows({ a: 1, b: "x", c: { d: 1 } }), [
    { key: "a", value: "1" }, { key: "b", value: "x" }, { key: "c", value: "{\"d\":1}" },
  ]);
  assert.deepEqual(fieldsToRows(null), []);
});

test("the generator offers the Shadowlords combat block and hides its empty initiative", () => {
  const panel = readFileSync(new URL("../components/generation-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /\["shadowlords", "Shadowlords"\]/);
  // A iniciativa vazia fica oculta em lib/combat-block.ts, coberta por combat-block.test.mjs.
  assert.match(panel, /<CombatBlockCard block=\{block\}>/);
});

const fixture = (name) => readFileSync(new URL(`../../backend/tests/fixtures/${name}`, import.meta.url), "utf8");

test("shared system field cases give the same verdict as the API", () => {
  for (const item of JSON.parse(fixture("system_fields_cases.json"))) {
    const error = validateSystemFields(item.fields);
    if (item.valid) assert.equal(error, null, item.name);
    else assert.ok(error?.includes(item.error), `${item.name}: ${error}`);
  }
  assert.match(validateSystemFields({ a: Number.NaN }), /finito/);
  assert.match(validateSystemFields({ a: [Infinity] }), /finito/);
});

test("the panel counts 8 KB in UTF-8 bytes and key length in characters", () => {
  const accented = Array.from({ length: 9 }, (_, i) => ({ key: `campo${i}`, value: "é".repeat(500) }));
  assert.ok(JSON.stringify(accented).length < 8192);
  assert.match(buildSystemFields(accented).errors.join(" "), /8 KB/);
  assert.deepEqual(buildSystemFields([{ key: "𝔸".repeat(60), value: "🎲".repeat(500) }]).errors, []);
});

test("content requests carry the system name and never give items a combat block", () => {
  const form = { kind: "item", seed: "", system: "  Casa  ", rows: [], combatSystem: "v5", difficulty: "chefe" };
  assert.deepEqual(buildContentRequest(form), { request: { kind: "item", system: "Casa" } });
  assert.deepEqual(buildContentRequest({ ...form, kind: "enemy", system: " ", seed: "12" }),
    { request: { kind: "enemy", seed: 12, combat_system: "v5", difficulty: "chefe" } });
  assert.match(buildContentRequest({ ...form, seed: "9007199254740993" }).error, /seed/);
  assert.match(buildContentRequest({ ...form, rows: [{ key: "a", value: "" }] }).error, /valor/);
});

test("a server seed survives the round trip through JavaScript", () => {
  const text = fixture("content_roundtrip.json");
  const cases = JSON.parse(text);
  const digits = [...text.matchAll(/"seed": (\d+)/g)].map((match) => match[1]);
  assert.ok(digits.includes("9007199254740991"));
  const parsed = cases.flatMap(({ request, response }) =>
    [request.seed, response.seed, ...(response.details.combat_block ? [response.details.combat_block.seed] : [])]);
  assert.deepEqual(parsed.map(String).sort(), digits.sort());
  for (const { request, response } of cases) {
    assert.deepEqual(JSON.parse(JSON.stringify(response)), response);
    // O que a tela mostra como seed, digitado de volta, pede o mesmo conteúdo.
    const repeated = buildContentRequest({
      kind: request.kind, seed: String(response.seed), system: request.system ?? "", rows: fieldsToRows(request.system_fields),
      combatSystem: request.combat_system ?? "", difficulty: request.difficulty ?? "padrao",
    });
    assert.deepEqual(repeated.request, request);
  }
});

test("every detail has a Portuguese label and secrets stay in the narrator box", () => {
  for (const { response } of JSON.parse(fixture("content_roundtrip.json"))) {
    const shown = detailRows(publicGeneratedEntry(response).details, response.kind);
    const hidden = detailRows(narratorOnlyDetails(response.details), response.kind);
    for (const row of [...shown, ...hidden]) assert.ok(!row.label.includes("_") && row.label !== row.key && row.value, row.key);
    const expected = Object.keys(response.details).filter((key) => key !== "combat_block")
      .flatMap((key) => key === "combat_profile" ? ["durability", "pressure", "mobility"] : [key]);
    assert.deepEqual([...shown, ...hidden].map((row) => row.key).sort(), expected.sort());
    for (const key of ["secret", "story_hook", "weakness", "encounter_hook"]) assert.ok(!shown.some((row) => row.key === key));
  }
});

test("AI draft details have labels, the hook is narrator only and unknown keys show as written", () => {
  const ai = { motivation: "m", voice: "v", hook: "h", threat: "alta", tactics: "t", weakness: "w", appearance: "a", origin: "o", narrative_effect: "n" };
  for (const row of detailRows(ai, "npc")) assert.notEqual(row.label, row.key);
  assert.ok(!("hook" in publicGeneratedEntry({ details: ai }).details));
  assert.deepEqual(detailRows({ algo_novo: "x" }, "npc"), [{ key: "algo_novo", label: "algo_novo", value: "x" }]);
});

test("the panel wires the system name, the detail rows and the narrator box", () => {
  const panel = readFileSync(new URL("../components/generation-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /id="generation-system"/);
  // Rascunho de IA também tem gancho e fraqueza: o quadro do narrador vale para os dois.
  assert.match(panel, /\{entry && detailRows\(narratorOnlyDetails\(entry\.details\), entry\.kind\)\.length > 0 &&/);
  assert.match(panel, /detailRows\(publicGeneratedEntry\(entry\)\.details, entry\.kind\)/);
  assert.match(panel, /detailRows\(narratorOnlyDetails\(entry\.details\), entry\.kind\)/);
  assert.match(panel, /\{kind !== "item" && <div className="generation-actions">\s*<label className="select-label" htmlFor="combat-system">/);
});
