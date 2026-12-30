import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { sotdlAdvance } from "../../shared/rules/sotdl-advance.ts";
import { SOTDL_PATH_ROWS } from "../../shared/rules/sotdl-paths-data.ts";

const fixture = JSON.parse(readFileSync(new URL("../../backend/tests/fixtures/sotdl_paths.json", import.meta.url), "utf8"));

test("a tabela do TypeScript é a mesma dos casos compartilhados", () => {
  assert.deepEqual(SOTDL_PATH_ROWS, fixture.table);
});

test("toda linha tem página e as trilhas têm os níveis do seu tipo", () => {
  for (const row of SOTDL_PATH_ROWS) assert.ok(Number.isInteger(row.page) && row.page > 0, row.path);
  const levels = {};
  for (const row of SOTDL_PATH_ROWS) (levels[`${row.tier}:${row.path}`] ??= []).push(row.level);
  for (const [name, list] of Object.entries(levels)) assert.deepEqual(list, name.startsWith("mestre") ? [7, 10] : [3, 6, 9], name);
});

for (const item of fixture.cases) {
  test(`avanço: ${item.name}`, () => {
    const result = sotdlAdvance(item.before, item.after);
    assert.deepEqual(result.values, item.expected);
    assert.deepEqual(result.reminders, item.reminders);
    // Aplicar de novo sobre o resultado não soma outra vez.
    assert.deepEqual(sotdlAdvance(item.before, result.values).values, item.expected);
  });
}
