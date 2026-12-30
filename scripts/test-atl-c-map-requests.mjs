// SIS-08: pedidos do jogador no mapa, com login real e PostgREST no Supabase local.
// Permissão, repetição, estoque concorrente, névoa por solicitante e passagem entre mapas.
// Uso: as mesmas variáveis de test:fichas:api.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { createSheet, createTemplate, createWorld, environment } from "./lib/fichas-local.mjs";

const config = environment();
const world = createWorld(config, "atlc-req");
const results = [];

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 8).join("\n      ")]); }
}

const rpc = (role, name, body) => world.rest(world.accounts[role].token, `rpc/${name}`, { method: "POST", body });
async function ok(role, name, body) {
  const result = await rpc(role, name, body);
  assert.ok(result.status < 300, `${role} ${name}: ${result.status} ${JSON.stringify(result.body)}`);
  return result.body;
}
async function refused(role, name, body, message) {
  const result = await rpc(role, name, body);
  assert.ok(result.status >= 400, `${role} ${name} passou: ${JSON.stringify(result.body)}`);
  assert.match(result.body.message, message);
  return result.body;
}

// Sala fechada de 2000 x 2000; a porta fica no quarto trecho do muro (parede esquerda).
const WALL = { id: "muro", type: "wall", material: "stone", thickness: 70, points: [[1000, 1000], [3000, 1000], [3000, 3000], [1000, 3000], [1000, 1000]] };
const DOOR = { id: "porta", type: "door", wall_id: "muro", at: 0.875, width: 400, style: "wooden", state: "closed" };
const CHEST = { id: "bau", type: "prop", kind: "chest", x: 2000, y: 2000, rotation: 0, scale: 1 };
const sheets = {};
let campaign;

const pin = (role, x, y) => ({ id: `pin-${role}`, kind: "character", label: role, x, y, gm_only: false, sheet_id: sheets[role] });

async function newMap(pins, { fog, structures = [WALL, DOOR, CHEST], shared = true } = {}) {
  const document = { version: 2, width: 10000, height: 7500, system_key: null, grid: { kind: "square", size: 250, visible: true }, background: "grass", structures, pins, ...(fog ? { fog } : {}) };
  const [map] = await world.must(world.accounts.dono.token, "maps", { method: "POST", body: { campaign_id: campaign.id, name: `m-${randomUUID().slice(0, 6)}`, created_by: world.accounts.dono.id, document, shared_with_players: shared } });
  return map.id;
}
const mapDocument = async (id) => (await world.must(world.accounts.dono.token, `maps?id=eq.${id}&select=document`))[0].document;
const object = async (map, element, cfg) => (await ok("dono", "save_map_object", { p_map_id: map, p_element_id: element, p_config: { label: element, reach_cells: 1, ...cfg } })).id;
const request = (map, objectId, role, action, extra = {}) => ({ p_map_id: map, p_object_id: objectId, p_sheet_id: sheets[role], p_action: action, p_operation_id: randomUUID(), p_item_id: null, p_quantity: 1, ...extra });
const decide = (role, id, approve = true) => ok(role, "decide_map_action", { p_request_id: id, p_approve: approve, p_note: "" });
const requestsOf = (map) => world.must("service", `map_action_requests?map_id=eq.${map}&select=id,status,requester_id`);
const chest = (items) => ({ kind: "container", interaction_radius: 100, items });

async function main() {
  await world.createAccounts(["dono", "mestre", "jogador", "rival", "convidado", "fora"]);
  campaign = await world.createCampaign("mesa", "dono", { mestre: "master", jogador: "player", rival: "player", convidado: "guest" });
  const template = await createTemplate(world, campaign.id, { name: "ficha" });
  for (const role of ["jogador", "rival"]) sheets[role] = (await createSheet(world, campaign.id, template.id, { owner: role, name: role })).id;

  await check("porta no quarto trecho do muro: o pedido passa e a aprovação abre", async () => {
    const map = await newMap([pin("jogador", 850, 2000)]);
    const id = await object(map, "porta", { kind: "door" });
    const body = request(map, id, "jogador", "open");
    const sent = await ok("jogador", "request_map_action", body);
    assert.equal((await decide("mestre", sent.id)).status, "approved");
    assert.equal((await mapDocument(map)).structures.find((item) => item.id === "porta").state, "open");
    const again = await ok("jogador", "request_map_action", body);
    assert.deepEqual([again.id, again.status], [sent.id, "approved"], "a repetição devolve o pedido já decidido");
  });

  await check("o muro da própria porta continua bloqueando quem está do outro lado", async () => {
    const map = await newMap([pin("jogador", 3150, 2000)]);
    const id = await object(map, "porta", { kind: "door", reach_cells: 10 });
    await refused("jogador", "request_map_action", request(map, id, "jogador", "open"), /blocks access/);
  });

  await check("névoa: vale o que o solicitante vê, também na aprovação, e a porta aparece", async () => {
    const fog = { enabled: true, line_of_sight: false, regions: [{ id: "r", mode: "reveal", players: [world.accounts.jogador.id], points: [[500, 500], [3500, 500], [3500, 3500], [500, 3500]] }] };
    const map = await newMap([pin("jogador", 850, 2000), pin("rival", 900, 2100)], { fog });
    const id = await object(map, "porta", { kind: "door" });
    assert.deepEqual((await ok("jogador", "get_map_objects", { p_map_id: map })).map((item) => item.element_id), ["porta"]);
    assert.deepEqual(await ok("rival", "get_map_objects", { p_map_id: map }), []);
    await refused("rival", "request_map_action", request(map, id, "rival", "open"), /not revealed/);
    const sent = await ok("jogador", "request_map_action", request(map, id, "jogador", "open"));
    assert.equal((await decide("dono", sent.id)).status, "approved");
  });

  await check("permissão: convidado, gente de fora, ficha alheia, mapa não compartilhado e decisão do jogador", async () => {
    const map = await newMap([pin("jogador", 1850, 2000), pin("rival", 2150, 2000)]);
    const id = await object(map, "bau", chest([{ id: "moeda", name: "Moeda", quantity: 3 }]));
    await refused("convidado", "request_map_action", request(map, id, "jogador", "examine"), /own character|campaign access/);
    await refused("fora", "request_map_action", request(map, id, "jogador", "examine"), /map access denied/);
    await refused("fora", "get_map_objects", { p_map_id: map }, /map access denied/);
    await refused("rival", "request_map_action", request(map, id, "jogador", "examine"), /own character/);
    const sent = await ok("jogador", "request_map_action", request(map, id, "jogador", "examine"));
    for (const role of ["jogador", "rival", "convidado", "fora"]) await refused(role, "decide_map_action", { p_request_id: sent.id, p_approve: true, p_note: "" }, /narrator access/);
    assert.deepEqual(await ok("rival", "list_map_actions", { p_map_id: map }), [], "um jogador não lê o pedido do outro");

    const hidden = await newMap([pin("jogador", 1850, 2000)], { shared: false });
    await object(hidden, "bau", chest([]));
    await refused("jogador", "get_map_objects", { p_map_id: hidden }, /map access denied/);
  });

  await check("quem deixa de ser jogador antes da decisão não recebe o efeito", async () => {
    const map = await newMap([pin("rival", 2150, 2000)]);
    const id = await object(map, "bau", chest([{ id: "moeda", name: "Moeda", quantity: 3 }]));
    const sent = await ok("rival", "request_map_action", request(map, id, "rival", "take", { p_item_id: "moeda" }));
    const member = `campaign_members?campaign_id=eq.${campaign.id}&user_id=eq.${world.accounts.rival.id}`;
    await world.must("service", member, { method: "PATCH", body: { role: "guest" } });
    try {
      await refused("rival", "request_map_action", request(map, id, "rival", "examine"), /campaign access/);
      assert.equal((await decide("dono", sent.id)).status, "stale");
    } finally { await world.must("service", member, { method: "PATCH", body: { role: "player" } }); }
  });

  await check("repetição: mesma operação, operação reaproveitada e pedido igual ainda pendente", async () => {
    const map = await newMap([pin("jogador", 1850, 2000)]);
    const id = await object(map, "bau", chest([{ id: "moeda", name: "Moeda", quantity: 3 }]));
    const body = request(map, id, "jogador", "take", { p_item_id: "moeda" });
    const [first, second] = await Promise.all([ok("jogador", "request_map_action", body), ok("jogador", "request_map_action", body)]);
    assert.equal(first.id, second.id);
    const [third, fourth] = await Promise.all([0, 1].map(() => ok("jogador", "request_map_action", { ...body, p_operation_id: randomUUID() })));
    assert.deepEqual([third.id, fourth.id], [first.id, first.id], "o mesmo pedido pendente não entra de novo");
    await refused("jogador", "request_map_action", { ...body, p_quantity: 2 }, /already used/);
    assert.equal((await requestsOf(map)).length, 1);
  });

  await check("estoque: dois pedidos pelo último item, aprovados ao mesmo tempo, têm um só vencedor", async () => {
    for (let round = 0; round < 6; round += 1) {
      const map = await newMap([pin("jogador", 1850, 2000), pin("rival", 2150, 2000)]);
      const name = `Anel ${round}`;
      const id = await object(map, "bau", chest([{ id: "anel", name, quantity: 1 }]));
      const sent = await Promise.all(["jogador", "rival"].map((role) => ok(role, "request_map_action", request(map, id, role, "take", { p_item_id: "anel" }))));
      const decided = await Promise.all([decide("dono", sent[0].id), decide("mestre", sent[1].id)]);
      assert.deepEqual(decided.map((item) => item.status).sort(), ["approved", "stale"], `rodada ${round}`);
      const inventory = await world.must("service", `character_inventory?campaign_id=eq.${campaign.id}&name=eq.${encodeURIComponent(name)}&select=quantity`);
      assert.deepEqual(inventory.map((item) => item.quantity), [1], `rodada ${round}: itens entregues`);
      const [stored] = await world.must(world.accounts.dono.token, `map_interactive_objects?id=eq.${id}&select=config`);
      assert.equal(stored.config.items[0].quantity, 0);
    }
  });

  await check("o mesmo pedido aprovado duas vezes ao mesmo tempo entrega uma vez", async () => {
    const map = await newMap([pin("jogador", 1850, 2000)]);
    const id = await object(map, "bau", chest([{ id: "elmo", name: "Elmo", quantity: 5 }]));
    const sent = await ok("jogador", "request_map_action", request(map, id, "jogador", "take", { p_item_id: "elmo" }));
    const decided = await Promise.all([decide("dono", sent.id), decide("mestre", sent.id)]);
    assert.deepEqual(decided.map((item) => item.status), ["approved", "approved"]);
    assert.equal((await world.must("service", `character_inventory?campaign_id=eq.${campaign.id}&name=eq.Elmo&select=id`)).length, 1);
  });

  await check("passagem: só o personagem muda de mapa, NPCs e itens ficam", async () => {
    const npc = { id: "npc", kind: "npc", label: "Guarda", x: 5000, y: 5000, gm_only: true };
    const item = { id: "item", kind: "item", label: "Chave", x: 6000, y: 6000, gm_only: false };
    const target = await newMap([{ ...npc, id: "npc-destino" }, pin("jogador", 100, 100), pin("rival", 400, 400)], { structures: [] });
    const map = await newMap([pin("jogador", 1850, 2000), pin("rival", 2150, 2000), npc, item]);
    const id = await object(map, "bau", { kind: "passage", interaction_radius: 100, target_map_id: target, target_x: 700, target_y: 800 });
    const sent = await ok("jogador", "request_map_action", request(map, id, "jogador", "travel"));
    assert.equal((await decide("dono", sent.id)).status, "approved");
    assert.deepEqual((await mapDocument(map)).pins.map((entry) => entry.id), ["pin-rival", "npc", "item"]);
    const arrived = (await mapDocument(target)).pins;
    assert.deepEqual(arrived.map((entry) => entry.id), ["npc-destino", "pin-rival", "pin-jogador"]);
    assert.deepEqual([arrived[2].x, arrived[2].y], [700, 800]);
  });
}

try { await main(); }
catch (error) { results.push([false, "preparação", error.stack]); }
finally {
  const failures = await world.cleanup();
  for (const [okay, label, detail] of results) console.log(`${okay ? "ok  " : "FAIL"} ${label}${okay ? "" : `\n      ${detail}`}`);
  if (failures.length) console.log("limpeza:", failures);
  const failed = results.filter(([okay]) => !okay).length;
  console.log(`${results.length - failed}/${results.length} verificações`);
  process.exit(failed || failures.length ? 1 : 0);
}
