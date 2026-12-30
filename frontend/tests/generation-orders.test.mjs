import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeDb } from "./support/fake-db.mjs";
import {
  applyRequest, autoInsertBlocker, createContentLedger, createOrderKeys, generatedEntityBody, keepsPending, orderSignature, savedSignature, withSystemFields,
} from "../lib/generation-orders.ts";
import { fieldsToRows } from "../lib/generation-fields.ts";
import * as world from "../lib/data/world.ts";
import * as maps from "../lib/data/maps.ts";

const block = { system: "v5", tier: "perigoso", initiative: 7, health: 8 };
const entry = { kind: "enemy", name: "Vigia do Cais", summary: "Resumo.", seed: 8, system: null, details: { role: "guardião", weakness: "luz", hook: "porta", combat_block: block } };
const target = { combatId: "c-1", saveEntity: true };
const ids = () => { let next = 0; return () => `id-${++next}`; };

test("uma ordem usa a mesma chave até a confirmação, e a ação seguinte recebe outra", () => {
  const keys = createOrderKeys(ids());
  const order = applyRequest(entry, [], target);
  const signature = orderSignature("camp", order.request);
  assert.equal(keys.keyFor(signature), "id-1");
  assert.equal(keys.keyFor(orderSignature("camp", applyRequest(entry, [], target).request)), "id-1");
  keys.confirm(signature);
  assert.equal(keys.keyFor(signature), "id-2");
});

test("cada parte da ordem muda a assinatura", () => {
  const base = orderSignature("camp", applyRequest(entry, [], target).request);
  const changes = [
    applyRequest({ ...entry, seed: 9 }, [], target),
    applyRequest({ ...entry, kind: "npc" }, [], target),
    applyRequest({ ...entry, details: { combat_block: { ...block, tier: "chefe" } } }, [], target),
    applyRequest({ ...entry, details: { combat_block: { ...block, system: "v3" } } }, [], target),
    applyRequest(entry, [], { ...target, combatId: "c-2" }),
    applyRequest(entry, [], { ...target, saveEntity: false }),
    applyRequest(entry, [{ key: "Nível", value: "3" }], target),
  ].map((order) => orderSignature("camp", order.request));
  assert.equal(new Set([base, ...changes]).size, changes.length + 1);
  assert.notEqual(orderSignature("outra", applyRequest(entry, [], target).request), base);
  const forward = applyRequest(entry, [{ key: "a", value: "1" }, { key: "b", value: "2" }], target);
  const backward = applyRequest(entry, [{ key: "b", value: "2" }, { key: "a", value: "1" }], target);
  assert.equal(orderSignature("camp", forward.request), orderSignature("camp", backward.request));
});

test("o pedido leva os campos editados e nenhuma estatística", () => {
  const { request } = applyRequest({ ...entry, system: { name: "Casa", fields: { Nível: 1 } } }, [{ key: "Nível", value: "3" }], target);
  assert.deepEqual(request, {
    kind: "enemy", seed: 8, combat_system: "v5", difficulty: "perigoso", combat_id: "c-1", save_entity: true,
    system: "Casa", system_fields: { Nível: 3 },
  });
  assert.equal("system" in applyRequest(entry, [], target).request, false);
  assert.match(applyRequest(entry, [{ key: "", value: "x" }], target).error, /nome do campo/);
});

test("sem linhas, o sistema já existente fica com campos vazios; sem sistema, fica nulo", () => {
  assert.equal(withSystemFields(entry, []).entry.system, null);
  assert.deepEqual(withSystemFields({ ...entry, system: { name: "Casa", fields: { a: 1 } } }, []).entry.system, { name: "Casa", fields: {} });
  assert.deepEqual(withSystemFields(entry, fieldsToRows({ a: 1 })).entry.system, { name: "Personalizado", fields: { a: 1 } });
});

test("o nome do sistema vem do conteúdo gerado e, na falta dele, do campo do formulário", () => {
  const rows = fieldsToRows({ a: 1 });
  const named = { ...entry, system: { name: "Casa", fields: {} } };
  const fallback = { ...entry, system: { name: "Personalizado", fields: {} } };
  assert.equal(withSystemFields(named, rows, "Outro").entry.system.name, "Casa");
  assert.equal(withSystemFields(entry, rows, " Meu sistema ").entry.system.name, "Meu sistema");
  assert.equal(withSystemFields(fallback, rows, "Meu sistema").entry.system.name, "Meu sistema");
  assert.equal(withSystemFields(entry, rows, "  ").entry.system.name, "Personalizado");
  assert.deepEqual(withSystemFields(entry, [], "Meu sistema").entry.system, { name: "Meu sistema", fields: {} });
  assert.equal(applyRequest(entry, rows, target, "Meu sistema").request.system, "Meu sistema");
});

test("o corpo salvo pelo botão tem o formato da RPC e não leva dados do narrador", () => {
  const body = generatedEntityBody({ ...entry, ai: false });
  assert.deepEqual(body, {
    description: "Resumo.", role: "antagonist", source: "Gerador original RPG-Atlas",
    generated: { kind: "enemy", name: "Vigia do Cais", summary: "Resumo.", details: { role: "guardião" }, seed: 8, system: null },
  });
  assert.equal(generatedEntityBody({ ...entry, kind: "item", ai: true }).source, "Rascunho de IA revisado pelo narrador");
  assert.equal(generatedEntityBody({ ...entry, kind: "item" }).role, "neutral");
});

test("o que conta como já salvo ignora os campos, mas não outro conteúdo", () => {
  const edited = { ...entry, system: { name: "Personalizado", fields: { a: 1 } } };
  assert.equal(savedSignature("camp", edited), savedSignature("camp", entry));
  assert.notEqual(savedSignature("camp", { ...entry, seed: 9 }), savedSignature("camp", entry));
});

test("a inserção automática diz por que não aconteceu", () => {
  const combats = [{ id: "c-1", title: "Cena" }];
  assert.equal(autoInsertBlocker(entry, combats, "c-1"), null);
  assert.match(autoInsertBlocker({ ...entry, details: {} }, combats, "c-1"), /sem bloco de combate/i);
  assert.match(autoInsertBlocker(entry, [], ""), /nenhum combate ativo/i);
  assert.match(autoInsertBlocker(entry, combats, ""), /confira o combate/i);
  assert.match(autoInsertBlocker(entry, combats, "encerrado"), /encerrado/i);
  assert.match(autoInsertBlocker({ ...entry, kind: "item" }, combats, "c-1"), /item/i);
});

test("os repositórios aceitam o id que torna a gravação repetível", () => {
  const { db, calls } = fakeDb();
  world.createEntity(db, { id: "e-1", campaignId: "c1", createdBy: "u1", kind: "item", name: "Chave", body: {} });
  maps.createGeneratedMap(db, { id: "m-1", campaignId: "c1", createdBy: "u1", name: "Mapa", document: {} });
  assert.equal(calls[0][1][1].id, "e-1");
  assert.equal(calls[1][1][1].id, "m-1");
});

test("o registro guarda salvo, gravação pendente e inserção pendente do mesmo conteúdo", () => {
  const ledger = createContentLedger(ids());
  assert.equal(ledger.savedId("c"), undefined);
  const id = ledger.startSave("c");
  assert.equal(ledger.pendingSave("c"), true);
  assert.equal(ledger.startSave("c"), id, "a repetição usa o mesmo id");
  ledger.saved("c", id);
  assert.deepEqual([ledger.pendingSave("c"), ledger.savedId("c")], [false, id]);
  ledger.forget("c");
  assert.equal(ledger.savedId("c"), undefined);
  const order = { signature: "s", body: { save_entity: true, idempotency_key: "k" } };
  ledger.holdInsert("c", order);
  assert.deepEqual(ledger.pendingInsert("c"), order);
  ledger.releaseInsert("c");
  assert.equal(ledger.pendingInsert("c"), undefined);
});

test("só a resposta do banco depois da checagem de repetição libera uma inserção pendente", () => {
  const http = (status) => ({ kind: "http", status });
  for (const failure of [{ kind: "network", status: 0 }, { kind: "timeout", status: 0 }, http(500), http(503), new Error("?")]) {
    assert.equal(keepsPending(failure, false), true);
    assert.equal(keepsPending(failure, true), true);
  }
  for (const failure of [http(401), http(403), http(429), { kind: "config", status: 401 }]) {
    assert.equal(keepsPending(failure, false), false, "primeira tentativa recusada antes de gravar");
    assert.equal(keepsPending(failure, true), true, "a anterior ainda pode ter gravado");
  }
  for (const status of [400, 404, 409, 422]) assert.equal(keepsPending(http(status), true), false);
});
