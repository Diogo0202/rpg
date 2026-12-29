import assert from "node:assert/strict";
import test from "node:test";

import { linesDraft, linesToList } from "../components/sheet-builder/template-model.ts";

test("lista por linha mantém o Enter e o espaço enquanto a pessoa digita", () => {
  for (const typed of ["Guarda", "Guarda ", "Guarda noturno\n", "Guarda noturno\nMédico "]) {
    assert.equal(linesDraft(typed, linesToList(typed)), typed);
  }
});

test("lista trocada por fora substitui o rascunho antigo", () => {
  assert.equal(linesDraft("corda\n", ["faca", "mapa"]), "faca\nmapa");
  assert.equal(linesDraft(null, ["faca"]), "faca");
});
