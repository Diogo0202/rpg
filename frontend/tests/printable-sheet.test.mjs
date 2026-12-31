import assert from "node:assert/strict";
import { test } from "node:test";
import { PRINT_THEMES, printableSheetHtml } from "../lib/printable-sheet.ts";
import { toBackupFields } from "../lib/sheet-backup.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { ONE_RING_CATALOG } from "../../shared/one-ring/catalog.ts";
import { oneRingChoiceLabel } from "../../shared/one-ring/labels.ts";

function backup(inventory) {
  return {
    format: "rpg-nexus-sheet", format_version: 1, name: "Lia",
    template: { name: "Modelo", version: 1, fields: [] },
    values: {}, effects: [], inventory,
  };
}
const base = { quantity: 1, resource_cost: 0, protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0 };

test("ficha impressa mostra o tipo de dano das armas", () => {
  const html = printableSheetHtml(backup([
    { ...base, name: "Faca", category: "weapon", damage_bonus: 1, damage_type: "aggravated" },
    { ...base, name: "Taco", category: "weapon", damage_bonus: 2 },
  ]));
  assert.match(html, /dano \+1 \(Agravado\)/);
  assert.match(html, /dano \+2 \(Superficial\)/);
});

test("itens que não são armas não ganham tipo de dano", () => {
  const html = printableSheetHtml(backup([{ ...base, name: "Colete", category: "armor", damage_bonus: 0, protection: 2 }]));
  assert.doesNotMatch(html, /Superficial|Agravado/);
});

const starterBackup = (id, extra = {}) => {
  const { template, values } = SYSTEM_STARTERS.find((item) => item.id === id);
  return {
    format: "rpg-nexus-sheet", format_version: 1, name: "Lia",
    template: { name: template.name, version: template.version, fields: toBackupFields(template.fields) },
    values: { ...values, nome: "Lia" }, effects: [], inventory: [], ...extra,
  };
};
const themeOf = (html) => html.match(/<body class="theme-([^"]+)"/)[1];
const cell = (html, id) => html.match(new RegExp(`data-field="${id}"><dt>[^<]*(?: <small>calculado</small>)?</dt><dd>([^<]*)</dd>`))?.[1];

test("cada modelo base imprime com tema próprio, pela origem ou pelos campos", () => {
  const seen = new Set();
  for (const { id } of SYSTEM_STARTERS) {
    const backup = starterBackup(id);
    assert.equal(themeOf(printableSheetHtml(backup, { id })), id);
    assert.equal(themeOf(printableSheetHtml(backup)), id, `${id} sem origem`);
    seen.add(JSON.stringify(PRINT_THEMES[id]));
  }
  assert.equal(seen.size, SYSTEM_STARTERS.length);
});

test("campos que não batem com um único modelo base recebem o tema neutro", () => {
  const custom = starterBackup("vampire-v5");
  custom.template.fields = custom.template.fields.slice(1);
  assert.equal(themeOf(printableSheetHtml(custom)), "neutral");
  assert.equal(themeOf(printableSheetHtml(custom, { id: "nexus-custom" })), "neutral");
});

test("toda cor de tema é legível em preto e branco sobre papel branco", () => {
  for (const [name, { accent }] of Object.entries(PRINT_THEMES)) {
    const [r, g, b] = [1, 3, 5].map((start) => parseInt(accent.slice(start, start + 2), 16) / 255)
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    const contrast = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
    assert.ok(contrast >= 7, `${name}: contraste ${contrast.toFixed(1)}`);
  }
});

test("os campos vão para as seções que o modelo base já declara, em página A4", () => {
  const html = printableSheetHtml(starterBackup("vampire-v3"), { id: "vampire-v3" });
  const attributes = html.slice(html.indexOf('<section class="attributes">'), html.indexOf('<section class="skills">'));
  assert.match(attributes, /<h2>Atributos<\/h2><h3>Físicos<\/h3>/);
  assert.match(attributes, /data-field="forca"/);
  assert.doesNotMatch(attributes, /data-field="conceito"/);
  assert.match(html, /@page\{size:A4/);
});

test("fórmula sem os dados aparece como pendente, sem número", () => {
  const backup = starterBackup("vampire-v5");
  delete backup.values.vigor;
  const html = printableSheetHtml(backup, { id: "vampire-v5" });
  assert.equal(cell(html, "saude_max"), "pendente");
  assert.equal(cell(html, "vontade_max"), "2");
});

test("efeitos mostram se valem, do mesmo jeito que a prévia da API", () => {
  const effect = { delta: -1, applies_to_tags: ["fisico"], exempt_tags: [], source_note: null };
  const html = printableSheetHtml(starterBackup("hunter", { effects: [
    { ...effect, id: "a", label: "Ferido", enabled: true, remaining_scenes: null },
    { ...effect, id: "b", label: "Tonto", enabled: true, remaining_scenes: 0 },
    { ...effect, id: "c", label: "Cego", enabled: false, remaining_scenes: 2 },
  ] }), { id: "hunter" });
  assert.match(html, /Ferido \(-1\) <small>ativo; vale em: fisico<\/small>/);
  assert.match(html, /Tonto \(-1\) <small>expirado;/);
  assert.match(html, /Cego \(-1\) <small>inativo;/);
});

test("texto importado continua escapado dentro das seções temáticas", () => {
  const backup = starterBackup("mork-borg");
  backup.values.historia = "<script>x()</script>";
  backup.template.fields = backup.template.fields.map((field) => field.id === "historia" ? { ...field, label: "<b>h</b>" } : field);
  const html = printableSheetHtml(backup, { id: "mork-borg" });
  assert.ok(!html.includes("<script>x()") && !html.includes("<b>h</b>"));
  assert.match(html, /&lt;script&gt;x\(\)&lt;\/script&gt;/);
});

test("campo sem subgrupo nunca aparece debaixo do título de outro grupo", () => {
  for (const { id } of SYSTEM_STARTERS) {
    const html = printableSheetHtml(starterBackup(id), { id });
    for (const [, step, body] of html.matchAll(/<section class="(\w+)"><h2>[^<]*<\/h2>(.*?)<\/section>/g)) {
      const first = body.indexOf("<h3>");
      if (first < 0) continue;
      assert.doesNotMatch(body.slice(first), /<\/dl><dl/, `${id}/${step}: lista sem título depois de um grupo`);
    }
  }
});

test("O Um Anel separa as proficiências de combate das perícias de Astúcia", () => {
  const html = printableSheetHtml(starterBackup("one-ring"), { id: "one-ring" });
  const skills = html.slice(html.indexOf('<section class="skills">'), html.indexOf('<section class="traits">'));
  const after = (title) => skills.split(`<h3>${title}</h3>`)[1].split("<h3>")[0];
  assert.match(after("Proficiências de combate"), /data-field="machados".*data-field="espadas"/);
  assert.doesNotMatch(after("Astúcia"), /data-field="(machados|arcos|lancas|espadas|pericias_favorecidas)"/);
  assert.match(after("Força"), /data-field="awe"/);
});

test("códigos da criação de O Um Anel saem com o rótulo, e o desconhecido fica como está", () => {
  const backup = starterBackup("one-ring");
  Object.assign(backup.values, {
    linhagem: "Anões do Povo de Durin", anel_atributos: "1", anel_favorecida_cultura: "awe", anel_favorecidas_chamado: ["scan", "codigo_novo"],
    anel_recompensa: "keen", anel_recompensa_alvo: "dagger", anel_armas: ["axe"], anel_armadura: "none", anel_escudo: "buckler",
    anel_virtude: "aptitude", anel_dom_atributo: "corpo", anel_combate_principal: "machados", anel_itens_uteis: ["awe: Amuleto"], pericias_favorecidas: ["Presença"],
  });
  const html = printableSheetHtml(backup, { id: "one-ring" });
  const name = (list, id) => ONE_RING_CATALOG[list].find((item) => item.id === id).name;
  assert.equal(cell(html, "anel_favorecida_cultura"), "Fascínio");
  assert.equal(cell(html, "anel_favorecidas_chamado"), "Busca, codigo_novo");
  assert.equal(cell(html, "anel_recompensa"), name("rewards", "keen"));
  assert.equal(cell(html, "anel_recompensa_alvo"), name("weapons", "dagger"));
  assert.equal(cell(html, "anel_armas"), name("weapons", "axe"));
  assert.equal(cell(html, "anel_armadura"), name("armor", "none"));
  assert.equal(cell(html, "anel_escudo"), name("shields", "buckler"));
  assert.equal(cell(html, "anel_virtude"), name("virtues", "aptitude"));
  assert.equal(cell(html, "anel_dom_atributo"), "Força");
  assert.equal(cell(html, "anel_combate_principal"), "Machados");
  assert.equal(cell(html, "anel_itens_uteis"), "Fascínio: Amuleto");
  assert.equal(cell(html, "pericias_favorecidas"), "Fascínio");
  assert.equal(cell(html, "anel_atributos"), "1: Força 7, Coração 2, Astúcia 5");
  assert.equal(cell(printableSheetHtml({ ...backup, values: { ...backup.values, anel_recompensa: "outra" } }, { id: "one-ring" }), "anel_recompensa"), "outra");
});

test("o item com perfil imprime o resumo do companheiro, escapado", () => {
  const html = printableSheetHtml(backup([
    { ...base, name: "Corvo", category: "animal", damage_bonus: 0, companion: { species: "Ave <i>rara</i>", health: 3, damage_taken: 1, traits: ["Atento"] } },
    { ...base, name: "Corda", category: "equipment", damage_bonus: 0 },
  ]));
  assert.match(html, /<br>Ave &lt;i&gt;rara&lt;\/i&gt; · Vitalidade 2\/3 · Atento<br>/);
  assert.equal(html.match(/Vitalidade/g).length, 1);
});

test("código de atributo que é nome herdado de objeto volta como texto", () => {
  for (const code of ["toString", "constructor", "__proto__", "codigo_novo"]) {
    for (const field of ["anel_dom_atributo", "anel_bonus_atributo"]) assert.equal(oneRingChoiceLabel(field, code), code);
  }
  assert.equal(oneRingChoiceLabel("anel_dom_atributo", "coracao"), "Coração");
});
