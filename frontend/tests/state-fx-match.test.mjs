import assert from "node:assert/strict";
import { test } from "node:test";
import { MM_CONDITIONS } from "../../shared/rules/mm-conditions.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { SEVERITY, stateFxForLabel, statesOf } from "../../shared/state-fx/match.ts";

const IDS = ("sangrando envenenado doente ferido debilitado cansado lento caido morrendo morto curado "
  + "surdo membro_quebrado olho_perdido armadura_avariada sobrecarregado infeccionado nauseado sufocando alucinando "
  + "atordoado assustado confuso enfeiticado enfurecido insano adormecido cego silenciado desesperado "
  + "em_chamas congelado eletrizado enredado paralisado petrificado "
  + "amaldicoado abencoado protegido invisivel fortalecido metamorfoseado corrompido apodrecendo "
  + "faminto frenesi rotschreck torpor atormentado sombrio ultimo_alento").split(" ");

test("reconhece nomes de condições digitados pelo jogador", () => {
  const table = {
    sangrando: ["Sangrando", "SANGRAMENTO leve", "Bleeding"],
    envenenado: ["envenenada", "Envenenados", "Veneno de cobra", "Poisoned"],
    doente: ["Doente", "Febre alta", "Diseased"],
    ferido: ["Ferida", "Ferimentos graves", "Wounded"],
    debilitado: ["Debilitado", "Sem forças", "Enfraquecidas"],
    cansado: ["Exausta", "Fadiga", "Weary"],
    lento: ["Lenta", "Lentidão", "Slowed"],
    caido: ["Caído", "Inconsciente", "Prone", "No chão"],
    morrendo: ["Morrendo", "Quase morto", "À beira da morte", "Dying"],
    morto: ["Morta", "Morte Final", "Dead"],
    curado: ["Cura", "Curado de veneno", "Healing"],
    armadura_avariada: ["Armadura avariada", "Armadura quebrada", "Armadura danificada", "Broken armor"],
    membro_quebrado: ["Membro quebrado", "Braço quebrado", "Fratura exposta", "Perna fraturada", "Broken limb"],
    olho_perdido: ["Olho perdido", "Perdeu um olho", "Caolha", "Lost eye"],
    surdo: ["Surdo", "Surdez", "Surda", "Sem audição", "Deafened"],
    sobrecarregado: ["Sobrecarregada", "Excesso de peso", "Encumbered"],
    alucinando: ["Alucinando", "Alucinações", "Alucinação", "Hallucinating"],
    infeccionado: ["Infeccionado", "Ferida infeccionada", "Infecção", "Infectada", "Infected"],
    nauseado: ["Vomitando", "Náusea", "Enjoada", "Vômito", "Nauseous"],
    sufocando: ["Sufocando", "Asfixiada", "Sufocada", "Sem ar", "Sem ar condicionado e sufocando", "Afogando", "Suffocating"],
    atordoado: ["Atordoada", "Stunned"],
    assustado: ["Assustado", "Medo de fogo", "Pânico", "Frightened"],
    confuso: ["Confusão", "Confused"],
    enfeiticado: ["Enfeitiçada", "Encantado", "Charmed"],
    enfurecido: ["Fúria", "Enraged"],
    insano: ["Loucura", "Insanas"],
    adormecido: ["Dormindo", "Asleep"],
    cego: ["Cega", "Cegueira", "Blinded", "Sem visão"],
    silenciado: ["Silêncio", "Não pode falar", "Muda"],
    desesperado: ["Desespero", "Miserável", "Sem esperança"],
    em_chamas: ["Em chamas", "Queimando", "Pegando fogo", "Burning", "em_chamas"],
    congelado: ["Congelada", "Frozen"],
    eletrizado: ["Choque", "Eletrocutado"],
    enredado: ["Agarrado", "Presa na teia", "Restrained"],
    paralisado: ["Paralisia", "Imobilizado", "Paralyzed"],
    petrificado: ["Petrificada", "Virou pedra"],
    amaldicoado: ["Maldição do sangue", "Amaldiçoada", "Hexed"],
    abencoado: ["Bênção", "Blessed"],
    protegido: ["Escudo arcano", "Proteção contra fogo", "Protected"],
    invisivel: ["Invisível", "Invisibilidade"],
    fortalecido: ["Fortalecida", "Empowered"],
    metamorfoseado: ["Transformado em sapo", "Polymorphed"],
    corrompido: ["Corrupção", "Corrompidas"],
    apodrecendo: ["Podridão", "Necrose"],
    faminto: ["Faminta", "Fome", "Starving"],
    frenesi: ["Em frenesi", "Frenzy"],
    rotschreck: ["Rötschreck", "Medo vermelho"],
    torpor: ["Torpor"],
    atormentado: ["Atormentada", "Tormento"],
    sombrio: ["Sombrio", "Sombra", "Surto de Sombra"],
    ultimo_alento: ["Último Alento", "Last stand"],
  };
  assert.deepEqual(Object.keys(table).sort(), [...IDS].sort());
  Object.assign(table, {
    dazed: ["Zonzo", "Tonta"], hemorrhage: ["Hemorragia"], prone: ["Derrubado"], restrained: ["Restrito"],
  });
  for (const [id, labels] of Object.entries(table)) {
    for (const label of labels) assert.equal(stateFxForLabel(label), id, label);
  }
});

test("não confunde negação, resistência nem pedaços de palavra", () => {
  for (const label of [
    "", "Vantagem em Briga", "Sem medo", "Imune a veneno", "Imunidade a doenças", "Resistência a fogo",
    "Resistente ao gelo", "Absurdo", "Pronto", "Sem náusea", "À prova de fogo", "Não está morto", "Livre de maldição", "Curandeiro", "Morto-vivo",
    "Ver o invisível", "Cegonha", "Sonoro", "Fogueira", "Lentilha", "Medonho", "Armadura de placas", "Imune a náusea", "Resistência a infecção", "Sem ar condicionado", "Sem ar-condicionado",
  ]) assert.equal(stateFxForLabel(label), null, label);
  assert.equal(stateFxForLabel("sem medo, envenenado"), "envenenado");
  assert.equal(stateFxForLabel("Cura Envenenamento"), "curado");
});

test("o termo mais longo ganha", () => {
  assert.equal(stateFxForLabel("medo do terror vermelho"), "rotschreck");
  assert.equal(stateFxForLabel("fogo e paralisado"), "paralisado");
});

const sheetOf = (id, changes) => ({ ...SYSTEM_STARTERS.find((starter) => starter.id === id).values, ...changes });
const read = (id, changes) => statesOf(id, sheetOf(id, changes)).map((state) => state.id);

test("fichas novas dos modelos não mostram estados", () => {
  for (const starter of SYSTEM_STARTERS) assert.deepEqual(statesOf(starter.id, starter.values), [], starter.id);
});

test("Vampiro V5: Fome máxima, Torpor e trilha de Vitalidade", () => {
  assert.deepEqual(read("vampire-v5", { fome: 4 }), []);
  assert.deepEqual(read("vampire-v5", { fome: 5, torpor: true }), ["torpor", "faminto"]);
  assert.deepEqual(read("vampire-v5", { vigor: 2, saude_superficial: 3, saude_agravada: 2 }), ["debilitado"]);
  assert.deepEqual(read("vampire-v5", { vigor: 2, saude_agravada: 5 }), ["caido"]);
});

test("Vampiro V3: Frenesi, Rötschreck e níveis de Vitalidade", () => {
  assert.deepEqual(read("vampire-v3", { em_frenesi: true, em_rotschreck: true }), ["frenesi", "rotschreck"]);
  assert.deepEqual(read("vampire-v3", { dano_letal: 1 }), []);
  assert.deepEqual(read("vampire-v3", { dano_letal: 2 }), ["ferido"]);
  assert.deepEqual(read("vampire-v3", { dano_contundente: 4, dano_letal: 3 }), ["caido"]);
});

test("Caçador: Desespero e trilha cheia", () => {
  assert.deepEqual(read("hunter", { em_desespero: true, vigor: 1, saude_superficial: 4 }), ["desesperado", "debilitado"]);
});

test("O Um Anel: Cansado, Miserável, Ferido e Sombra", () => {
  const hero = { base_vigor: 20, base_esperanca: 8, corpo: 4, coracao: 4, vigor_marcha: 24, esperanca: 12, carga: 10 };
  assert.deepEqual(read("one-ring", hero), []);
  assert.deepEqual(read("one-ring", { ...hero, vigor_marcha: 10, ferido: true }), ["ferido", "cansado"]);
  assert.deepEqual(read("one-ring", { ...hero, sombra: 11, cicatrizes: 1 }), ["desesperado", "sombrio"]);
  assert.deepEqual(read("one-ring", { ...hero, vigor_marcha: 0 }), ["caido", "cansado"]);
});

test("Shadow of the Demon Lord: aflições e Último Alento, sem limiar de dano", () => {
  assert.deepEqual(read("shadow-demon-lord", { aflicoes: ["Assustado", "Debilitado", "Lento", "Atordoado"] }),
    ["atordoado", "assustado", "debilitado", "lento"]);
  assert.deepEqual(read("shadow-demon-lord", { ultimo_alento_usado: true, dano: 99, insanidade: 20, corrupcao: 20 }), ["ultimo_alento"]);
});

test("Demônio: o Tormento não tem limiar no repositório", () => {
  assert.deepEqual(read("demon-the-fallen", { tormento_permanente: 10, tormento_temporario: 10 }), []);
});

test("Shadowlords: PV até zero é morte e ajuste negativo é Maldição", () => {
  assert.deepEqual(read("shadowlords", { pv_dado: 10, pv_perdidos: 9 }), []);
  assert.deepEqual(read("shadowlords", { pv_dado: 10, pv_perdidos: 10, maldicao_forca: -1 }), ["morto", "amaldicoado"]);
  assert.deepEqual(statesOf("shadowlords", { pv_atual: -2 }).map((state) => state.id), ["morto"]);
});

test("Mutantes & Malfeitores: cada condição do livro mostra a própria animação", () => {
  for (const { name, fx } of MM_CONDITIONS) assert.deepEqual(read("mutantes-malfeitores", { condicoes: [name] }), [fx], name);
  assert.deepEqual(read("mutantes-malfeitores", { condicoes: ["impedido", "Moribundo", "Em chamas"] }), ["dying", "em_chamas", "hindered"]);
  assert.equal(statesOf(null, { sistema: "Mutantes & Malfeitores", condicoes: ["Vulnerável"] })[0].id, "vulnerable");
  assert.deepEqual(statesOf("vampire-v5", { condicoes: ["Vulnerável"] }), []);
});

test("usa o campo sistema quando falta a chave e ignora ficha vazia", () => {
  assert.equal(statesOf(null, { sistema: "Vampiro V5", fome: 5 })[0].id, "faminto");
  assert.deepEqual(statesOf(undefined, undefined, null), []);
});

test("junta efeitos e ficha, sem repetir, do mais grave ao mais leve", () => {
  const effect = (label, extra = {}) => ({ id: label, label, delta: 0, enabled: true, remaining_scenes: null, ...extra });
  const states = statesOf("vampire-v3", { em_frenesi: true }, [
    effect("Abençoado"), effect("Frenesi de sangue"), effect("Bônus de cobertura"), effect("Morrendo", { remaining_scenes: 2 }),
    effect("Cego", { enabled: false }), effect("Congelado", { remaining_scenes: 0 }), effect("Morto"),
  ]);
  assert.deepEqual(states, [
    { id: "morto", label: "Morto", source: "effect" },
    { id: "morrendo", label: "Morrendo", source: "effect" },
    { id: "frenesi", label: "Frenesi", source: "sheet" },
    { id: "abencoado", label: "Abençoado", source: "effect" },
  ]);
});

test("o catálogo tem 51 estados de partículas e 27 de folha, todos com gravidade, e cada nome volta ao próprio id", async () => {
  const { STATE_FX, STATE_FX_LIST } = await import("../../shared/state-fx/catalog.ts");
  assert.deepEqual(STATE_FX_LIST.filter((fx) => !fx.sheet).map((fx) => fx.id).sort(), [...IDS].sort());
  assert.equal(STATE_FX_LIST.length, 78);
  assert.deepEqual([...SEVERITY].sort(), STATE_FX_LIST.map((fx) => fx.id).sort());
  for (const id of IDS) {
    const fx = STATE_FX[id];
    assert.ok(fx.group && fx.label && fx.icon, id);
    assert.equal(stateFxForLabel(fx.label), id, fx.label);
    assert.equal(stateFxForLabel(id), id, id);
  }
});
