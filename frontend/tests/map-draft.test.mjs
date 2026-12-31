import assert from "node:assert/strict";
import { test } from "node:test";

import { describeMapChanges, describeOverwritten } from "../lib/map-draft.ts";

const pin = (id, patch = {}) => ({ id, kind: "npc", label: id, x: 1, y: 1, gm_only: false, ...patch });
const state = (patch = {}, document = {}) => ({
  name: "Porão", shared: false, backgroundId: null,
  document: { structures: [], pins: [], background: "grass", grid: { size: 250 }, system_key: null, ...document },
  ...patch,
});

test("versões iguais não listam mudança", () => {
  assert.deepEqual(describeMapChanges(state(), state()), []);
});

test("conta estruturas e separa pin movido de pin editado", () => {
  const before = state({}, { structures: [{ id: "a", type: "area" }, { id: "b", type: "area" }], pins: [pin("p"), pin("q"), pin("r")] });
  const after = state({}, { structures: [{ id: "b", type: "wall" }, { id: "c", type: "area" }, { id: "d", type: "area" }], pins: [pin("p", { x: 9 }), pin("q", { label: "outro" })] });
  assert.deepEqual(describeMapChanges(before, after), [
    "2 estruturas criadas", "1 estrutura apagada", "1 estrutura alterada", "1 pin apagado", "1 pin movido", "1 pin editado",
  ]);
});

test("aponta névoa, terreno, chão, grade, sistema, nome, compartilhamento e fundo", () => {
  const after = state({ name: "Sótão", shared: true, backgroundId: "i" }, { fog: { enabled: true }, terrain: {}, background: "water", grid: { size: 100 }, system_key: "one-ring" });
  assert.deepEqual(describeMapChanges(state(), after), [
    "névoa alterada", "terreno alterado", "chão de fundo trocado", "grade alterada", "sistema e tema trocados",
    "nome trocado", "compartilhamento com os jogadores alterado", "imagem de fundo trocada",
  ]);
  assert.deepEqual(describeMapChanges(state({ backgroundId: "i" }), state()), ["imagem de fundo retirada"]);
});

test("gravar o meu desfaz o que a outra sessão mudou, mesmo quando mexi em outro item do mesmo tipo", () => {
  const before = state({}, { pins: [pin("p"), pin("q"), pin("r")], structures: [{ id: "a", type: "area" }] });
  const theirs = state({ name: "Sótão", backgroundId: "i" }, { pins: [pin("p", { x: 5 }), pin("q"), pin("r", { x: 7 })], structures: [{ id: "n", type: "area" }] });
  // Movi outro pin, fiz o mesmo movimento em r e fiquei com o nome e o fundo deles.
  const mine = state({ name: "Sótão", backgroundId: "i" }, { pins: [pin("p"), pin("q", { x: 3 }), pin("r", { x: 7 })], structures: [{ id: "a", type: "area" }, { id: "b", type: "wall" }] });
  assert.deepEqual(describeOverwritten(before, theirs, mine), ["1 estrutura criada", "1 estrutura apagada", "1 pin movido"]);
  assert.deepEqual(describeOverwritten(before, theirs, theirs), []);
});
