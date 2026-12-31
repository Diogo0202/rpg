import assert from "node:assert/strict";
import test from "node:test";

import { atlasReportDocument, convertAtlasText } from "../lib/atlas-import.ts";
import { createSheetBackup, createVaultBackup, mechanicallyEquivalentFields, parseBackupText, toBackupFields, validateBackup } from "../lib/sheet-backup.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { envelope, hunterSheet, legacyHunter, oneRingSheet, PORTRAIT, v5Sheet, vault } from "./atlas-fixtures.mjs";

const convert = (input, answers) => convertAtlasText(JSON.stringify(input), answers);
const starter = (id) => SYSTEM_STARTERS.find((item) => item.id === id);
const at = (record, path) => record.entries.filter((entry) => entry.path === path);
const dropped = (record) => record.entries.filter((entry) => entry.status === "dropped").map((entry) => entry.path);
const trackAnswers = { "track:saude_superficial": "superficial", "track:vontade_superficial": "maximum" };

/** O resultado passa pelo validador real e tem os campos do starter atual. */
function assertNexus(record, id) {
  assert.equal(record.error, null);
  assert.ok(record.backup, JSON.stringify(record.choices));
  const [again] = parseBackupText(JSON.stringify(record.backup));
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(record.backup)));
  const { template } = starter(id);
  assert.equal(again.template.name, template.name);
  assert.equal(again.template.version, template.version);
  assert.ok(mechanicallyEquivalentFields(template.fields, again.template.fields));
  for (const field of template.fields) {
    const value = again.values[field.id];
    if (typeof value === "number" && field.min != null) assert.ok(value >= field.min && value <= field.max, `${field.id}=${value}`);
    if (Array.isArray(value) && field.max_items != null) assert.ok(value.length <= field.max_items, field.id);
  }
}

test("V5: converte atributos, inventário, efeitos, retrato e dano", () => {
  const [record] = convert(envelope("vampiro-v5", v5Sheet()));
  assertNexus(record, "vampire-v5");
  const { values, inventory, effects } = record.backup;
  assert.equal(values.cla, "Malkaviano");
  assert.equal(values.predador, "Sereia");
  assert.equal(values.resolucao, 3);
  assert.equal(values.armas_brancas, 1);
  assert.equal(values.saude_superficial, 2);
  assert.equal(values.saude_agravada, 1);
  assert.deepEqual(values.disciplinas, ["Sentidos Aguçados", "Capa das Sombras"]);
  assert.deepEqual(values.vantagens, ["Recursos ••"]);
  assert.equal(inventory[0].category, "weapon");
  assert.equal(inventory[0].equipped, true);
  assert.deepEqual(inventory[1].companion, { species: "Ave", strength: 1, dexterity: 3, stamina: 1, health: 3, speed: "Voo", attack: "Bico", traits: ["Atento"] });
  assert.doesNotMatch(inventory[1].notes, /Perfil animal/);
  assert.deepEqual(effects.map((effect) => [effect.delta, effect.applies_to_tags, effect.enabled]), [[-1, [], true], [2, ["habilidades"], false]]);
  assert.equal(record.portrait, PORTRAIT);
  assert.equal(at(record, "sheet.attributes.Determinação")[0].status, "reshaped");
  assert.equal(at(record, "sheet.clan")[0].status, "reshaped");
  assert.equal(at(record, "name")[0].status, "converted");
  for (const path of ["sheet.disciplines.Dominação", "sheet.history", "sheet.experienceHistory", "exportedAt"]) assert.ok(dropped(record).includes(path), path);
});

test("Caçador: trilhas exigem escolha e não são adivinhadas", () => {
  const [pending] = convert(envelope("cacador-a-vinganca", hunterSheet()));
  assert.equal(pending.backup, null);
  assert.equal(pending.error, null);
  assert.deepEqual(pending.choices.filter((choice) => choice.required).map((choice) => choice.id), ["track:saude_superficial", "track:vontade_superficial"]);
  const [record] = convert(envelope("cacador-a-vinganca", hunterSheet()), { 0: trackAnswers });
  assertNexus(record, "hunter");
  const { values } = record.backup;
  assert.equal(values.credo, "Marcial");
  assert.equal(values.impulso, "Vingança");
  assert.equal(values.saude_superficial, 2); // máximo 4 + 3 = 7, restam 5
  assert.equal(values.vontade_superficial, 0);
  assert.equal(values.vontade_agravada, 0);
  assert.equal(at(record, "sheet.willpower")[0].status, "dropped");
  assert.match(values.notas, /Sinais no porto/);
  assert.match(values.notas, /Arsenal improvisado/);
  assert.ok(dropped(record).includes("sheet.desperation"));
  assert.ok(record.warnings.some((warning) => /Triunfos/.test(warning)));
  const [edges] = convert(envelope("cacador-a-vinganca", hunterSheet()), { 0: { ...trackAnswers, "edge:1": "Arsenal", "edge:2": "Frota" } });
  assert.deepEqual(edges.backup.values.triunfos, ["Arsenal", "Frota"]);
  assert.ok(!edges.warnings.some((warning) => /Triunfos/.test(warning)));
});

test("Caçador: resposta fora das opções não vale; acima do máximo não vira dano", () => {
  const [forged] = convert(envelope("cacador-a-vinganca", hunterSheet()), { 0: { ...trackAnswers, "track:saude_superficial": "outra" } });
  assert.equal(forged.backup, null);
  const [over] = convert(envelope("cacador-a-vinganca", { ...hunterSheet(), health: 10 }));
  assert.deepEqual(over.choices.find((choice) => choice.id === "track:saude_superficial").options.map((option) => option.value), ["skip", "maximum"]);
});

test("Caçador legado: aninhado e plano", () => {
  const [nested] = convert(legacyHunter(), { 0: trackAnswers });
  assertNexus(nested, "hunter");
  assert.equal(nested.backup.name, "Mara");
  const [flat] = convert({ format: "rpg-atlas-hunter-character-v1", name: "Mara", concept: "Vigilante", ...hunterSheet(), extra: "x" }, { 0: trackAnswers });
  assertNexus(flat, "hunter");
  assert.equal(flat.backup.values.destreza, 3);
  assert.ok(dropped(flat).includes("sheet.extra"));
});

test("O Um Anel: atributos, recursos atuais e ritos", () => {
  const [record] = convert(envelope("o-um-anel", oneRingSheet()));
  assertNexus(record, "one-ring");
  const { values, effects } = record.backup;
  assert.deepEqual([values.corpo, values.coracao, values.astucia], [3, 5, 6]);
  assert.deepEqual([values.vigor_marcha, values.esperanca, values.sombra, values.carga], [21, 9, 1, 8]);
  assert.equal(values.linhagem, "Hobbits do Condado");
  assert.match(values.notas, /Companhia do Vau/);
  assert.match(values.notas, /Ritos de Veyr \(Atlas\): Nome Verdadeiro, Selo de Bronze/);
  assert.match(values.notas, /Ritos favoritos \(Atlas\): Selo de Bronze/);
  assert.deepEqual(effects[0].applies_to_tags, ["atributos"]);
  assert.ok(record.warnings.some((warning) => /Só quem mestra restaura/.test(warning)));
  const [unknown] = convert(envelope("o-um-anel", { ...oneRingSheet(), culture: "Ents", magicIds: ["inventado"] }));
  assert.ok(!("linhagem" in unknown.backup.values));
  assert.match(unknown.backup.values.notas, /Cultura de origem: Ents|Cultura: Ents|: Ents/);
  assert.ok(dropped(unknown).includes("sheet.magicIds"));
});

test("Caçador: valor fora da lista obrigatória pede escolha e o original fica em Notas", () => {
  const sheet = { ...hunterSheet(), creed: "vingador" };
  const [pending] = convert(envelope("cacador-a-vinganca", sheet), { 0: trackAnswers });
  assert.equal(pending.backup, null);
  assert.ok(pending.choices.some((choice) => choice.id === "select:credo" && choice.required));
  const [record] = convert(envelope("cacador-a-vinganca", sheet), { 0: { ...trackAnswers, "select:credo": "Devoto" } });
  assert.equal(record.backup.values.credo, "Devoto");
  assert.match(record.backup.values.notas, /no Atlas: vingador/);
});

test("cofre com vários registros: metadados, relatório por ficha e cofre Nexus válido", () => {
  const records = convert(vault(), { 1: trackAnswers });
  assert.deepEqual(records.map((record) => record.name), ["Lívia", "João", "Eldar"]);
  records.forEach((record, index) => assertNexus(record, ["vampire-v5", "hunter", "one-ring"][index]));
  assert.deepEqual(records[0].metadata, { level: 3, tags: ["mesa"], concept: "Noite" });
  assert.ok(dropped(records[0]).includes("campaignId"));
  assert.equal(createVaultBackup(records.map((record) => record.backup)).documents.length, 3);
});

test("cada chave do arquivo aparece no relatório", () => {
  const sheet = { ...v5Sheet(), ritual: "Proteção", attributes: { ...v5Sheet().attributes, Sorte: 3 }, damage: { superficial: 0, aggravated: 0, lethal: 1 } };
  const input = envelope("vampiro-v5", sheet, { portrait: "x" });
  input.generator = "outro";
  const [record] = convert(input);
  const paths = record.entries.map((entry) => entry.path);
  for (const path of ["sheet.ritual", "sheet.attributes.Sorte", "sheet.damage.lethal", "portrait", "envelope.generator"]) assert.ok(dropped(record).includes(path), path);
  for (const key of Object.keys(sheet).filter((key) => key !== "equippedArmorId")) assert.ok(paths.some((path) => path === `sheet.${key}` || path.startsWith(`sheet.${key}.`) || path.startsWith(`sheet.${key}[`) || key === "equippedWeaponId"), key);
});

test("valores fora dos limites não são cortados: vão para sem destino ou pedem escolha", () => {
  const sheet = { ...v5Sheet(), humanity: 99, hunger: "2", portraitUrl: "https://example.invalid/x.png" };
  sheet.attributes["Força"] = 0;
  sheet.inventory = [{ id: "a", name: "Arsenal", category: "arma", resources: 1, quantity: 5000, specification: "" }, "desconhecido", "pistola"];
  const [record] = convert(envelope("vampiro-v5", sheet));
  assert.equal(record.backup, null);
  assert.ok(record.choices.some((choice) => choice.id === "number:forca" && choice.required));
  for (const path of ["sheet.humanity", "sheet.hunger", "sheet.portraitUrl", "sheet.inventory[0]", "sheet.inventory[1]", "sheet.equippedWeaponId"]) assert.ok(dropped(record).includes(path), path);
  assert.equal(record.portrait, null);
  const [answered] = convert(envelope("vampiro-v5", sheet), { 0: { "number:forca": "1" } });
  assert.equal(answered.backup.values.forca, 1);
  assert.equal(answered.backup.values.humanidade, 7);
  assert.equal(answered.backup.inventory.length, 1);
  assert.equal(answered.backup.inventory[0].name, "Pistola compacta");
});

test("entradas malformadas e hostis são recusadas", () => {
  assert.equal(convertAtlasText("não é json"), null);
  assert.equal(convertAtlasText(JSON.stringify({ format: "rpg-nexus-sheet" })), null);
  const good = envelope("vampiro-v5", v5Sheet());
  assert.throws(() => convert({ ...good, version: 2 }), /Versão/);
  assert.throws(() => convert({ ...good, format: "rpg-atlas-character-v9" }), /não reconhecido/);
  assert.throws(() => convert({ ...good, character: null }), /personagem/);
  assert.throws(() => convert({ ...vault(), records: [] }), /não traz registros/);
  assert.throws(() => convert({ ...vault(), records: [null] }), /inválido/);
  assert.throws(() => convert({ ...vault(), records: Array(51).fill(vault().records[0]) }), /50 fichas/);
  for (const key of ["__proto__", "constructor", "prototype"]) {
    assert.throws(() => convertAtlasText(JSON.stringify(good).replace('"clan"', `"${key}":{"a":1},"clan"`)), /chave proibida/);
  }
  let deep = "x";
  for (let i = 0; i < 30; i += 1) deep = [deep];
  assert.throws(() => convert(envelope("vampiro-v5", { ...v5Sheet(), history: deep })), /profundidade/);
  assert.throws(() => convertAtlasText(" ".repeat(50 * 1_048_576 + 1)), /50 MB/);

  const error = (input) => convert(input)[0].error;
  assert.match(error(envelope("dnd", v5Sheet())), /Sistema/);
  assert.match(error(envelope("toString", v5Sheet())), /Sistema/);
  assert.match(error(envelope("vampiro-v5", { hunger: 1 })), /atributos/);
  assert.match(error(envelope("vampiro-v5", v5Sheet(), { name: "a".repeat(121) })), /nome/i);
  const many = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`k${i}`, 1]));
  assert.match(error(envelope("vampiro-v5", { ...v5Sheet(), ...many })), /dados demais/);
  assert.equal(convert(envelope("vampiro-v5", { ...v5Sheet(), ...many }))[0].backup, null);
  const huge = Array.from({ length: 300 }, (_, i) => ({ id: `i${i}`, name: "Item", category: "equipamento", resources: 0, quantity: 1, specification: "x".repeat(3900) }));
  assert.match(error(envelope("vampiro-v5", { ...v5Sheet(), inventory: huge })), /1 MB/);
});

test("texto hostil continua sendo apenas texto", () => {
  const [record] = convert(envelope("o-um-anel", { ...oneRingSheet(), notes: "<img src=x onerror=alert(1)>", skills: { __x: 1 } }));
  assert.equal(record.backup.values.notas.includes("<img src=x onerror=alert(1)>"), true);
  const [long] = convert(envelope("o-um-anel", { ...oneRingSheet(), notes: "n".repeat(20_000) }));
  assert.ok(long.backup);
  assert.ok(dropped(long).includes("sheet.notes"));
});

test("Nexus: ida e volta preserva modelo com limites, valores, efeitos e inventário", () => {
  for (const item of SYSTEM_STARTERS) {
    const fields = toBackupFields(item.template.fields);
    assert.ok(mechanicallyEquivalentFields(item.template.fields, fields), `${item.id}: restauração exige campos idênticos`);
  }
  const { template, values } = starter("hunter");
  const original = createSheetBackup({
    name: "Ida e volta", template: { name: template.name, version: template.version, fields: toBackupFields(template.fields) },
    values: { ...values, nome: "Ida e volta", credo: "Devoto", impulso: "Orgulho" },
    effects: [{ id: "e1", label: "Ferido", delta: -2, enabled: true, applies_to_tags: ["fisico"], exempt_tags: [], remaining_scenes: 1, source_note: null }],
    inventory: [{ name: "Estaca", category: "weapon", quantity: 2, resource_cost: 1, damage_bonus: 2, damage_type: "aggravated", protection: 0, notes: "n", acquired: true, equipped: true, sort_order: 0, custom_values: { peso: 1 } }],
  });
  const [back] = parseBackupText(JSON.stringify(original));
  assert.deepEqual(back, original);
  assert.deepEqual(back.template.fields.find((field) => field.id === "forca"), { id: "forca", label: "Força", kind: "number", required: true, options: [], expression: null, min: 1, max: 5 });
});

test("Nexus: arquivo v1 antigo, sem limites, continua aceito; limite inválido não", () => {
  const field = { id: "forca", label: "Força", kind: "number", required: false, options: [], expression: null };
  const old = { format: "rpg-nexus-sheet", format_version: 1, name: "Antiga", template: { name: "T", version: 1, fields: [field] }, values: { forca: 2 }, effects: [] };
  assert.deepEqual(validateBackup(old).template.fields, [field]);
  for (const bad of [{ min: "1" }, { max: Infinity }, { private: "sim" }, { item_options: [1] }, { paired_with: {} }, { owner_id: "x" }]) {
    assert.throws(() => validateBackup({ ...old, template: { ...old.template, fields: [{ ...field, ...bad }] } }), JSON.stringify(bad));
  }
});

const rejected = (record) => record.entries.filter((entry) => entry.status === "dropped").map((entry) => [entry.path, entry.value]);

test("Disciplina com lista mista aproveita os poderes válidos e lista cada recusado", () => {
  const disciplines = { "Auspícios": ["Sentidos Aguçados", { nome: "Poder perdido", nivel: 3 }, "", 7], "Potência": ["Corpo Letal"] };
  const [record] = convert(envelope("vampiro-v5", { ...v5Sheet(), disciplines }));
  assert.deepEqual(record.backup.values.disciplinas, ["Sentidos Aguçados", "Corpo Letal"]);
  const lost = rejected(record).filter(([path]) => /disciplin/i.test(path));
  assert.deepEqual(lost, [
    ["sheet.disciplines.Auspícios[1]", '{"nome":"Poder perdido","nivel":3}'],
    ["sheet.disciplines.Auspícios[2]", ""],
    ["sheet.disciplines.Auspícios[3]", "7"],
  ]);
  assert.ok(!record.entries.some((entry) => /sem poderes/.test(entry.detail)));
});

test("Disciplina: lista vazia e formato inválido têm mensagens diferentes", () => {
  const [record] = convert(envelope("vampiro-v5", { ...v5Sheet(), disciplines: { "Dominação": [], "Potência": { nivel: 2 } } }));
  const [empty] = at(record, "sheet.disciplines.Dominação");
  const [invalid] = at(record, "sheet.disciplines.Potência");
  assert.match(empty.detail, /sem poderes/);
  assert.match(invalid.detail, /Formato inválido/);
  assert.equal(invalid.value, '{"nivel":2}');
});

test("poderes além do limite do campo são listados um a um", () => {
  const long = "p".repeat(600);
  const [record] = convert(envelope("vampiro-v5", { ...v5Sheet(), disciplines: { "Auspícios": ["Sentidos Aguçados", long] } }));
  assert.deepEqual(record.backup.values.disciplinas, ["Sentidos Aguçados"]);
  assert.ok(rejected(record).some(([path, value]) => path === "sheet.disciplines" && value.startsWith("ppp")));
});

test("item de inventário: toda chave lida vai para o item ou aparece como sem destino", () => {
  const item = {
    id: "item-77", catalogId: "cat-9", source: "catalog", name: "Lanterna", category: "equipamento", resources: 2, quantity: 3,
    damage: 0, armor: 0, specification: "Luz forte.", eras: ["moderna"], priceLabel: "R$ 40", animalProfile: { species: "Cão" },
  };
  const [record] = convert(envelope("vampiro-v5", { ...v5Sheet(), inventory: [item], equippedWeaponId: null }));
  const [saved] = record.backup.inventory;
  for (const text of ["item-77", "cat-9", "catalog", "Luz forte.", "moderna", "R$ 40", "Cão"]) assert.ok(saved.notes.includes(text), text);
  assert.deepEqual([saved.name, saved.category, saved.resource_cost, saved.quantity], ["Lanterna", "equipment", 2, 3]);

  const [bad] = convert(envelope("vampiro-v5", { ...v5Sheet(), inventory: [{ ...item, id: 5, source: { from: "x" } }], equippedWeaponId: null }));
  assert.deepEqual(rejected(bad).filter(([path]) => path.startsWith("sheet.inventory")).sort(), [
    ["sheet.inventory[0].id", "5"], ["sheet.inventory[0].source", '{"from":"x"}'],
  ]);

  const [full] = convert(envelope("vampiro-v5", { ...v5Sheet(), inventory: [{ ...item, specification: "s".repeat(3990) }], equippedWeaponId: null }));
  const paths = rejected(full).map(([path]) => path);
  const kept = full.backup.inventory[0].notes;
  for (const [key, text] of [["id", "item-77"], ["source", "catalog"], ["catalogId", "cat-9"], ["priceLabel", "R$ 40"]]) {
    assert.ok(kept.includes(text) || paths.includes(`sheet.inventory[0].${key}`), key);
  }
});

test("retrato que o Nexus não aceita enviar aparece como sem destino antes da confirmação", () => {
  const portrait = (bytes) => `data:image/jpeg;base64,${Buffer.alloc(bytes, 1).toString("base64")}`;
  const [big] = convert(envelope("vampiro-v5", { ...v5Sheet(), portraitUrl: portrait(10 * 1024 * 1024 + 1) }));
  assert.equal(big.portrait, null);
  const [entry] = at(big, "sheet.portraitUrl");
  assert.equal(entry.status, "dropped");
  assert.match(entry.detail, /10 MB/);
  const [limit] = convert(envelope("vampiro-v5", { ...v5Sheet(), portraitUrl: portrait(10 * 1024 * 1024) }));
  assert.ok(limit.portrait);
  const [broken] = convert(envelope("vampiro-v5", { ...v5Sheet(), portraitUrl: "data:image/jpeg;base64,abcde" }));
  assert.equal(broken.portrait, null);
});

test("o relatório baixado leva o valor inteiro do que não teve destino", () => {
  const long = "x".repeat(5_000);
  const sheet = v5Sheet();
  sheet.history = [{ id: "h", label: long, recordedAt: 1 }];
  sheet.campoNovo = { lista: [long] };
  const records = convert(envelope("vampiro-v5", sheet));
  const document = JSON.parse(JSON.stringify(atlasReportDocument(records)));
  const value = (path) => document.records[0].entries.find((entry) => entry.path === path).value;
  assert.deepEqual(value("sheet.history"), sheet.history);
  assert.deepEqual(value("sheet.campoNovo"), sheet.campoNovo);
  // A tela continua com a prévia curta.
  assert.ok(at(records[0], "sheet.campoNovo")[0].value.length < 400);
});

test("ficha recusada entra inteira no relatório baixado", () => {
  const input = envelope("sistema-desconhecido", v5Sheet());
  const document = atlasReportDocument(convert(input));
  assert.equal(document.records[0].error, "Sistema não reconhecido.");
  assert.deepEqual(document.records[0].source, input.character);
});
