import assert from "node:assert/strict";
import { test } from "node:test";

import { mapErrorText } from "../lib/map-interactions.ts";
import { createMapRequestQueue } from "../lib/map-request-queue.ts";

function setup(answer = () => ({ data: { status: "pending" }, error: null })) {
  const data = new Map();
  const store = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  const state = { online: true, sent: [] };
  const rpc = async (name, args) => { state.sent.push([name, args.p_operation_id]); return answer(name, args); };
  const queue = (userId = "u1") => createMapRequestQueue(rpc, { userId, campaignId: "c" }, store, () => state.online);
  return { state, queue, data };
}

test("sem conexão o pedido fica no aparelho e sai uma vez quando a conexão volta", async () => {
  const { state, queue } = setup();
  state.online = false;
  const first = queue();
  assert.deepEqual((await first.rpc("request_map_action", { p_operation_id: "a" })).data, { queued: true });
  await first.rpc("request_map_action", { p_operation_id: "a" });
  assert.equal(first.pending(), 1);
  assert.equal(queue("u2").pending(), 0, "outra conta não vê a fila");
  assert.equal(state.sent.length, 0);
  state.online = true;
  const reopened = queue();
  const [one, two] = await Promise.all([reopened.flush(), reopened.flush()]);
  assert.deepEqual([one.sent, two.sent, state.sent], [1, 1, [["request_map_action", "a"]]]);
  assert.equal(reopened.pending(), 0);
});

test("queda de rede guarda o pedido; recusa do servidor sai da fila com o motivo", async () => {
  let message = "TypeError: Failed to fetch";
  const { queue } = setup(() => ({ data: null, error: { message } }));
  const items = queue();
  assert.deepEqual((await items.rpc("request_map_action", { p_operation_id: "b" })).data, { queued: true });
  assert.deepEqual(await items.flush(), { sent: 0, refused: [] });
  assert.equal(items.pending(), 1);
  message = "object is out of reach";
  assert.deepEqual(await items.flush(), { sent: 0, refused: ["object is out of reach"] });
  assert.equal(items.pending(), 0);
});

test("leitura e decisão não entram na fila", async () => {
  const { state, queue } = setup(() => ({ data: null, error: { message: "Failed to fetch" } }));
  state.online = false;
  const items = queue();
  for (const name of ["get_map_objects", "decide_map_action"]) assert.ok((await items.rpc(name, {})).error);
  assert.equal(items.pending(), 0);
});

test("as recusas do servidor chegam em português", () => {
  assert.equal(mapErrorText("object is out of reach"), "O objeto está fora de alcance.");
  assert.equal(mapErrorText("outra coisa"), "outra coisa");
});
