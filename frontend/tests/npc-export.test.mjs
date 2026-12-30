import assert from "node:assert/strict";
import { test } from "node:test";

import { escapeHtml, escapeMarkdown, toJson, toMarkdown, toPrintHtml } from "../lib/npc-export.ts";

const hostile = '<img src=x onerror="alert(1)">';
const file = {
  title: "Dossiê <b>",
  sections: [{ title: "# seção\nfalsa", body: "    bloco\n[link](javascript:alert(1))" }],
  npcs: [{ name: hostile, description: "a & b", personalName: "", personalDescription: "===", notes: "# não é título" }],
};

test("impressão escapa todo texto de pessoas", () => {
  const html = toPrintHtml(file);
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("<b>"));
  assert.ok(html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.ok(html.includes("a &amp; b"));
  assert.equal(escapeHtml("'"), "&#39;");
});

test("Markdown não deixa o texto criar título, link, HTML ou bloco de código", () => {
  const markdown = toMarkdown(file);
  assert.ok(!/(^|[^\\])<img/.test(markdown));
  assert.ok(!/(^|[^\\])\[link\]/.test(markdown));
  assert.ok(!/^ {4}/m.test(markdown));
  assert.ok(!/^===/m.test(markdown));
  assert.ok(markdown.includes("## \\# seção falsa"));
  assert.ok(markdown.includes("\\# não é título"));
  assert.equal(escapeMarkdown("a\\*b"), "a\\\\\\*b");
});

test("JSON leva os dados sem alteração e campos vazios não viram seção", () => {
  assert.deepEqual(JSON.parse(toJson(file)), { format: "rpg-nexus-narrator", version: 1, ...file });
  assert.ok(!toMarkdown(file).includes("Minha versão: nome"));
});
