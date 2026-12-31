import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { mmAdvanceProblem } from "../../shared/rules/mm-advance.ts";

const template = JSON.parse(readFileSync(new URL("../../backend/tests/fixtures/mm_starter.json", import.meta.url), "utf8"));

// NP 10 spending exactly 150 PP.
const hero = {
  np_inicial: 10, nivel_poder: 10, experiencia: 0,
  forca: 5, vigor: 5, agilidade: 5, destreza: 5, luta: 5, intelecto: 5, prontidao: 5, presenca: 5,
  per_percepcao: 10, esquiva: 8, aparar: 8, fortitude: 7, vontade: 7,
  vantagens: ["Iniciativa Aprimorada 5 (5)"], poderes: ["Voo (30)"],
};
const change = (changes, base = hero) => mmAdvanceProblem(template, base, { ...base, ...changes });

const shared = JSON.parse(readFileSync(new URL("../../shared/rules/mm-advance-cases.json", import.meta.url), "utf8"));

test("casos compartilhados com a API e o banco", () => {
  for (const item of shared.cases) {
    const before = { ...shared.base, ...item.before };
    const after = { ...before, ...item.after };
    for (const key of item.omit ?? []) delete after[key];
    const problem = mmAdvanceProblem(template, before, after);
    if (item.refusal === null) assert.equal(problem, null, item.name);
    else assert.match(problem ?? "", new RegExp(item.refusal, "i"), item.name);
  }
});

test("saldo conta meio ponto e permite guardar pontos", () => {
  assert.equal(change({}), null);
  assert.equal(change({ forca: 4 }), null);
  assert.match(change({ per_percepcao: 11 }), /Faltam 0,5 pontos/);
  assert.equal(change({ forca: 6 }, { ...hero, experiencia: 2 }), null);
  assert.match(change({ forca: 6 }, { ...hero, experiencia: 1 }), /Faltam 1 pontos/);
});

test("nível inicial fixo e 15 pontos por nível, com a experiência guardada", () => {
  assert.match(change({ np_inicial: 11 }), /inicial não muda/);
  assert.equal(change({ nivel_poder: 11 }, { ...hero, experiencia: 15 }), null);
  assert.match(change({ nivel_poder: 11 }, { ...hero, experiencia: 14 }), /pede 15/);
  assert.match(change({ nivel_poder: 11, experiencia: 15 }), /pede 15/);
  assert.match(change({ nivel_poder: 9, forca: 0, vigor: 0, agilidade: 0, luta: 0, prontidao: 0 }), /abaixo do inicial/);
});

test("limites do nível de poder", () => {
  const rich = { ...hero, experiencia: 15 };
  assert.match(change({ per_percepcao: 16 }, rich), /passou 1/);
  assert.match(change({ esquiva: 11, aparar: 5 }, rich), /passou 1/);
  assert.match(change({ ataque_1_bonus: 11, ataque_1_efeito: 10 }, rich), /passou 1/);
  assert.match(change({ efeito_1_graduacao: 11 }, rich), /passou 1/);
  assert.equal(change({ efeito_1_graduacao: 11, nivel_poder: 11 }, rich), null);
});

test("item sem custo e fração não passam de graça", () => {
  assert.match(change({ poderes: ["Voo"] }), /sem custo/);
  assert.match(change({ forca: 5.5 }), /número inteiro/);
  assert.match(change({ forca: 99.5 }, { ...hero, forca: 5.5 }), /número inteiro/);
});

test("ficha fora dos limites segue jogável e só não pode piorar", () => {
  const broken = { ...hero, per_percepcao: 20 };
  assert.equal(change({ dano_penalidade: 3, condicoes: ["Atordoado"], notas: "x" }, broken), null);
  assert.equal(change({ per_percepcao: 18 }, broken), null);
  assert.ok(change({ per_percepcao: 21 }, broken));
  assert.match(change({ per_percepcao: 10, efeito_1_graduacao: 11 }, broken), /passou 1/);
});
