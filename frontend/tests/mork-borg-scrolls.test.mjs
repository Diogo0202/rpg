import { test } from "node:test";
import assert from "node:assert/strict";
import { SCROLLS, scrollById, rollScroll } from "../../shared/rules/mork-borg/scrolls.ts";
import { fixedDice } from "../../shared/rules/mork-borg/dice.ts";

const SUJOS = ["Palmeiras Abrem o Portão do Sul", "Língua de Eris", "Te-le-ci-ne-se", "Levitação de Fogo-Luzia",
  "Demônio de Capilares", "Nove Signos Violeta Desatam a Tempestade", "Metzhuotl Cega Teu Olho",
  "Psicopompo Pútrido", "Pálpebras Cegam a Mente", "Morte"];
const SAGRADOS = ["Graça de um Santo Morto", "Graça para um Pecador", "Sussurros Pelo Portão", "Égide do Pesar",
  "Destino Falho", "Fala Bestial", "Falsa Manhã / Carruagem da Noite", "Passo Hermético",
  "Lampejo Devorador de Roskoe", "Sintaxe Enoquiana"];

test("20 pergaminhos com número, página 35 e id único", () => {
  assert.equal(SCROLLS.length, 20);
  assert.equal(new Set(SCROLLS.map((s) => s.id)).size, 20);
  assert.ok(SCROLLS.every((s) => s.page === 35));
});

test("cada face do d10 sorteia o nome certo", () => {
  for (const [kind, names] of [["sujo", SUJOS], ["sagrado", SAGRADOS]]) {
    names.forEach((name, index) => {
      const dice = fixedDice([index + 1]);
      const scroll = rollScroll(dice, kind);
      assert.deepEqual([scroll.kind, scroll.number, scroll.name], [kind, index + 1, name]);
      assert.deepEqual(dice.log.map((r) => r.sides), [10]);
    });
  }
});

test("sem tipo: d2 antes do d10", () => {
  const dirty = fixedDice([1, 10]);
  assert.equal(rollScroll(dirty).name, "Morte");
  assert.deepEqual(dirty.log.map((r) => r.sides), [2, 10]);
  assert.equal(rollScroll(fixedDice([2, 1])).name, "Graça de um Santo Morto");
});

test("scrollById", () => {
  assert.equal(scrollById("sagrado-4")?.name, "Égide do Pesar");
  assert.equal(scrollById("sujo-11"), null);
});
