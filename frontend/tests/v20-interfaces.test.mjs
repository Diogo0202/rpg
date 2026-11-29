import assert from "node:assert/strict";
import { test } from "node:test";
import { SYSTEM_STARTERS as web } from "../lib/system-starters.ts";
import { SYSTEM_STARTERS as mobile } from "../../mobile/src/lib/system-starters.ts";
import { createSheetBackup } from "../lib/sheet-backup.ts";
import { createSheetPdf as webPdf, readSheetPdf as readWebPdf } from "../lib/sheet-pdf.ts";
import { createSheetPdf as mobilePdf, readSheetPdf as readMobilePdf } from "../../mobile/src/lib/sheet-pdf.ts";
import { tallyPriority as webTally, priorityPatch as webPatch } from "../lib/priority-points.ts";
import { tallyPriority as mobileTally, priorityPatch as mobilePatch } from "../../mobile/src/lib/priority-points.ts";
import { creationRuleViolations } from "../../mobile/src/lib/creation-grants.ts";
import { quoteAdvance as webQuote } from "../lib/experience-math.ts";
import { quoteAdvance as mobileQuote } from "../../mobile/src/lib/experience-math.ts";
import { isV20Sheet, V20_STARTER } from "../../shared/v20/starter.ts";
import { resolveV20Roll, localV20Roll } from "../../shared/v20/table.ts";
import { v20PowerReferences } from "../../shared/v20/power-references.ts";

const { id, template } = V20_STARTER;

test("V20 oferece referências com fonte e nível da Disciplina", () => {
  const choices = v20PowerReferences("poderes", { disc_animalismo: 1 });
  assert.ok(choices.some((label) => label.includes("Sussurros Selvagens") && label.includes("p. 129")));
  assert.ok(!choices.some((label) => label.includes("Dominar o Espírito")));
  assert.deepEqual(v20PowerReferences("rituais", { disc_animalismo: 3 }), []);
  assert.ok(v20PowerReferences("rituais", { disc_taumaturgia: 1 }).some((label) => label.includes("Defesa do Refúgio Sagrado")));
});
const priority = template.creation_rules.find((rule) => rule.type === "priority_points");
const values = {
  ...V20_STARTER.values, nome: "Joana", cla: "Brujah",
  forca: 4, destreza: 4, vigor: 2, carisma: 3, manipulacao: 3, aparencia: 2, percepcao: 2, inteligencia: 2, raciocinio: 2,
  prontidao: 3, esportes: 3, presciencia: 3, briga: 3, empatia: 1, empatia_animais: 3, oficios: 3, conducao: 3, academicos: 3, computador: 2,
  disc_potencia: 2, disc_rapidez: 1, ant_aliados: 5, ant_contatos: 5, ant_fama: 5, ant_influencia: 5,
  consciencia: 4, autocontrole: 4, coragem: 2, humanidade: 8, forca_vontade: 2,
  especialidades: ["Força (agarrar)", "Destreza (equilíbrio)"],
};

test("V20 entra nos dois catálogos e permanece distinto do V3", () => {
  assert.equal(web.find((starter) => starter.id === id), mobile.find((starter) => starter.id === id));
  assert.equal(isV20Sheet(id, { ant_geracao: 2, trilha: "Humanidade" }), true);
  assert.equal(isV20Sheet("vampire-v3", values), false);
  assert.equal(isV20Sheet(null, values), true);
});

test("V20 valida os pontos de criação nas duas plataformas", () => {
  for (const tally of [webTally, mobileTally]) {
    assert.equal(tally(template, priority, values).complete, true);
    assert.equal(tally(template, priority, { ...values, prontidao: 4, empatia: 0 }).pools[1].shortfall, 1);
    assert.equal(tally(template, priority, { ...values, disc_rapidez: 0, disc_auspicios: 1 }).pools[2].shortfall, 1);
  }
  assert.deepEqual(creationRuleViolations(template, values), []);
});

test("V20 muda a base entre Humanidade e Trilhas e zera Aparência de Nosferatu", () => {
  const path = Object.entries(priority.pools[4].allowed.cases).find(([, fields]) => fields.includes("conviccao") && fields.includes("instintos"))[0];
  for (const patch of [webPatch, mobilePatch]) {
    const pathValues = { ...V20_STARTER.values, trilha: path };
    const after = patch(template, V20_STARTER.values, pathValues);
    assert.equal(after.conviccao, 0);
    assert.equal(after.instintos, 0);
    assert.equal(after.humanidade, 0);
    assert.equal(patch(template, values, { ...values, cla: "Nosferatu" }).aparencia, 0);
  }
});

test("V20 mantém as exceções das linhagens e de Filhos de Osíris", () => {
  const starter = V20_STARTER.values;
  assert.equal(starter.seita, undefined);
  assert.equal(starter.ordem_v20, undefined);
  for (const patch of [webPatch, mobilePatch]) {
    const gargula = patch(template, starter, { ...starter, cla: "Gárgulas" });
    assert.equal(gargula.aparencia, 0);
    assert.equal(gargula.disc_voo, 1);
    assert.equal(patch(template, starter, { ...starter, cla: "Samedi" }).aparencia, 0);
    assert.equal(patch(template, starter, { ...starter, cla: "Precursores do Ódio" }).aparencia, 0);
    assert.equal(patch(template, values, { ...values, disc_bardo: 1 }).disc_bardo, 0);
  }
  for (const tally of [webTally, mobileTally]) {
    const replacement = { ...values, disc_rapidez: 0, disc_bardo: 1 };
    assert.equal(tally(template, priority, replacement).pools[2].shortfall, 1);
    assert.equal(tally(template, priority, { ...replacement, ordem_v20: "Filhos de Osíris" }).pools[2].shortfall, 0);
    assert.equal(tally(template, priority, { ...values, cla: "Caitiff", disc_rapidez: 0, disc_daimoinon: 1 }).pools[2].shortfall, 1);
  }
  for (const quote of [webQuote, mobileQuote]) {
    assert.equal(quote(template, { ...values, ordem_v20: "Filhos de Osíris", disc_bardo: 1 }, "disc_bardo", 2).cost, 5);
    assert.equal(quote(template, { ...values, cla: "Panders" }, "disc_potencia", 3).cost, 12);
    assert.throws(() => quote(template, values, "disc_bardo", 1));
    assert.throws(() => quote(template, values, "disc_voo", 1));
    assert.equal(quote(template, { ...values, cla: "Gárgulas", disc_voo: 1 }, "disc_voo", 2).cost, 5);
  }
});

test("V20 preserva o conteúdo editável ao trocar PDF entre web e mobile", async () => {
  const fields = template.fields.map(({ id, label, kind, required, options, expression, depends_on }) => ({
    id, label, kind, required, options, expression, ...(depends_on ? { depends_on } : {}),
  }));
  const backup = createSheetBackup({
    name: values.nome, template: { name: template.name, version: template.version, fields }, values, effects: [], inventory: [],
  });
  const fromWeb = await webPdf(backup);
  const fromMobile = await mobilePdf(backup);
  assert.deepEqual((await readMobilePdf(new File([fromWeb], "joana.pdf", { type: "application/pdf" })))[0], backup);
  assert.deepEqual((await readWebPdf(new File([fromMobile], "joana.pdf", { type: "application/pdf" })))[0], backup);
});

test("V20 calcula especialização, cancelamento e XP nas duas plataformas", () => {
  assert.equal(resolveV20Roll([10, 1], 6, true).successes, 1);
  assert.equal(resolveV20Roll([6, 1], 6, false).outcome, "failure");
  assert.equal(resolveV20Roll([4, 1], 6, false).outcome, "botch");
  assert.equal(localV20Roll(5, 6, false).dice.length, 5);
  for (const quote of [webQuote, mobileQuote]) {
    assert.equal(quote(template, values, "disc_potencia", 3).cost, 10);
    assert.equal(quote(template, values, "disc_auspicios", 1).cost, 10);
    assert.throws(() => quote(template, values, "trilha_necromancia_secundaria", 1), /Disciplina correspondente/);
    assert.equal(quote(template, { ...values, nome_trilha_necromancia: "Trilha dos Ossos", disc_necromancia: 1 }, "trilha_necromancia_secundaria", 1).cost, 7);
  }
});


