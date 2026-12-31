// INV-03: disputas simultâneas no Postgres do Supabase local, por PostgREST com duas
// contas (dono da ficha e narrador). Cada chamada usa sua própria conexão do pool.
// Mesmas variáveis de test:fichas:api; INVENTARIO_RODADAS troca o número de repetições.
import assert from "node:assert/strict";

import { createSheet, createWorld, environment } from "./lib/fichas-local.mjs";

const config = environment();
const world = createWorld(config, process.env.FICHAS_PREFIX || "ficc");
const rounds = Number(process.env.INVENTARIO_RODADAS || 50);
// Zero ou texto rodaria nenhuma disputa e passaria assim mesmo.
if (!Number.isInteger(rounds) || rounds < 1) throw new Error("INVENTARIO_RODADAS precisa ser um inteiro positivo.");
const results = [];
const codes = new Map();

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, String(error.message).split("\n").slice(0, 8).join("\n      ")]); }
  console.log(`${results.at(-1)[0] ? "ok" : "FALHOU"} - ${label}`);
}

async function main() {
  const { dono, jogador, outro } = await world.createAccounts(["dono", "jogador", "outro"]);
  const campaign = await world.createCampaign("disputa", "dono", { jogador: "player", outro: "player" });
  const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name: "Disputa", version: 1, status: "approved", approved_at: new Date().toISOString(),
    schema: { name: "Disputa", version: 1, system_key: "mork-borg", fields: [{ id: "nome", label: "Nome", kind: "text", required: true }, { id: "prata", label: "Prata", kind: "number", min: 0, max: 999999 }] },
  } });
  const sheet = await createSheet(world, campaign.id, model.id, { owner: "jogador", name: "ficc-Disputa", values: { prata: 10000 } });
  const other = await createSheet(world, campaign.id, model.id, { owner: "outro", name: "ficc-Outra", values: { prata: 0 } });
  const base = { campaign_id: campaign.id, damage_type: "superficial", damage_bonus: 0, protection: 0, resource_cost: 0, quantity: 1, notes: "" };
  const add = async (target, items) => world.must(dono.token, "character_inventory", { method: "POST", body: items.map((item) => ({ ...base, sheet_id: target.id, category: "weapon", acquired: true, equipped: false, sort_order: 0, ...item })) });
  const items = () => world.must(dono.token, `character_inventory?sheet_id=eq.${sheet.id}&select=id,name,version,equipped,acquired,sort_order&order=sort_order,id`);
  const item = async (name) => (await items()).find((entry) => entry.name === name);
  const silver = async () => (await world.must(dono.token, `character_sheets?id=eq.${sheet.id}&select=values`))[0].values.prata;
  await add(sheet, [{ name: "Espada", sort_order: 0 }, { name: "Machado", sort_order: 1 }, { name: "Elmo", category: "armor", sort_order: 2 }]);

  const rpc = (account, name, body) => world.rest(account.token, `rpc/${name}`, { method: "POST", body });
  const equip = (account, entry) => rpc(account, "equip_character_item", { p_item_id: entry.id, p_expected_version: entry.version });
  const reorder = (account, list) => rpc(account, "reorder_character_inventory", { p_sheet_id: sheet.id, p_items: list.map(({ id, version }) => ({ id, version })) });
  const acquire = (account, entry, amount) => rpc(account, "acquire_character_item", { p_item_id: entry.id, p_expected_version: entry.version, p_amount: amount, p_operation_id: crypto.randomUUID() });
  const unequip = () => world.must(dono.token, `character_inventory?sheet_id=eq.${sheet.id}&equipped=is.true`, { method: "PATCH", body: { equipped: false } });

  /** Dispara as duas chamadas juntas e separa as que passaram; qualquer erro fora do esperado derruba. */
  async function race(label, calls, expected = ["40001"]) {
    const responses = await Promise.all(calls.map((call) => call()));
    const failed = responses.filter((response) => response.status >= 400);
    for (const response of failed) {
      codes.set(response.body.code, (codes.get(response.body.code) ?? 0) + 1);
      assert.ok(expected.includes(response.body.code), `${label}: ${response.status} ${JSON.stringify(response.body)}`);
    }
    const state = await items();
    for (const category of ["weapon", "armor"]) assert.ok(state.filter((entry) => entry.equipped && entry.name !== undefined && (category === "armor") === (entry.name === "Elmo")).length <= 1, `${label}: duas peças equipadas`);
    return { responses, won: responses.length - failed.length, state };
  }
  const weaponsEquipped = (state) => state.filter((entry) => entry.equipped && entry.name !== "Elmo").length;

  await check(`${rounds} vezes: duas armas equipadas ao mesmo tempo deixam uma só`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      await unequip();
      const [sword, axe] = [await item("Espada"), await item("Machado")];
      const { won, state } = await race("duas armas", [() => equip(jogador, sword), () => equip(dono, axe)]);
      assert.ok(won >= 1);
      assert.equal(weaponsEquipped(state), 1);
    }
  });

  await check(`${rounds} vezes: a mesma versão do mesmo item tem um vencedor`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      await unequip();
      const sword = await item("Espada");
      const { won, state } = await race("mesma versão", [() => equip(jogador, sword), () => equip(dono, sword)]);
      assert.equal(won, 1);
      assert.equal(weaponsEquipped(state), 1);
    }
  });

  await check(`${rounds} vezes: equipar contra reordenar, sem travamento e com a ordem inteira`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      await unequip();
      const before = await items();
      const sword = before.find((entry) => entry.name === "Espada");
      const { won, state } = await race("equipar contra reordenar", [() => reorder(jogador, [...before].reverse()), () => equip(dono, sword)]);
      assert.ok(won >= 1);
      const order = state.map((entry) => entry.id);
      const unchanged = before.map((entry) => entry.id);
      assert.ok([JSON.stringify(unchanged), JSON.stringify([...unchanged].reverse())].includes(JSON.stringify(order)), "ordem pela metade");
      assert.deepEqual(state.map((entry) => entry.sort_order), state.map((_, index) => index));
    }
  });

  await check(`${rounds} vezes: equipar contra adquirir conclui os dois e cobra uma vez`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      await unequip();
      const [pending] = await add(sheet, [{ name: "Arco", acquired: false, sort_order: 3 }]);
      const before = await silver();
      const sword = await item("Espada");
      const { won, state } = await race("equipar contra adquirir", [() => equip(dono, sword), () => acquire(jogador, pending, 3)], []);
      assert.equal(won, 2);
      assert.equal(weaponsEquipped(state), 1);
      assert.equal(state.find((entry) => entry.id === pending.id).acquired, true);
      assert.equal(await silver(), before - 3);
      await world.must(dono.token, `character_inventory?id=eq.${pending.id}`, { method: "DELETE" });
    }
  });

  await check(`${rounds} vezes: duas aquisições do mesmo item debitam uma vez`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      const [pending] = await add(sheet, [{ name: "Arco", acquired: false, sort_order: 3 }]);
      const before = await silver();
      const { won } = await race("duas aquisições", [() => acquire(jogador, pending, 2), () => acquire(dono, pending, 2)]);
      assert.equal(won, 1);
      assert.equal(await silver(), before - 2);
      await world.must(dono.token, `character_inventory?id=eq.${pending.id}`, { method: "DELETE" });
    }
  });

  await check(`${rounds} vezes: duas aquisições de itens diferentes não perdem débito`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      const pair = await add(sheet, [{ name: "Arco", acquired: false, sort_order: 3 }, { name: "Besta", acquired: false, sort_order: 4 }]);
      const before = await silver();
      const { won } = await race("itens diferentes", [() => acquire(jogador, pair[0], 2), () => acquire(dono, pair[1], 5)], []);
      assert.equal(won, 2);
      assert.equal(await silver(), before - 7);
      await world.must(dono.token, `character_inventory?id=in.(${pair[0].id},${pair[1].id})`, { method: "DELETE" });
    }
  });

  await check(`${rounds} vezes: edição direta contra reordenar não trava o banco`, async () => {
    for (let round = 0; round < rounds; round += 1) {
      const before = await items();
      const last = before.at(-1);
      const { won } = await race("edição contra reordenar", [
        () => reorder(jogador, [...before].reverse()),
        () => world.rest(dono.token, `character_inventory?id=eq.${last.id}&version=eq.${last.version}`, { method: "PATCH", body: { quantity: 1 + (round % 3) } }),
      ]);
      assert.ok(won >= 1);
    }
  });

  await check("item pendente, de outra ficha ou de versão velha é recusado sem mudar nada", async () => {
    await unequip();
    const [pending] = await add(sheet, [{ name: "Lança", acquired: false, sort_order: 9 }]);
    const [foreign] = await add(other, [{ name: "Adaga alheia" }]);
    const sword = await item("Espada");
    await world.must(dono.token, `character_inventory?id=eq.${sword.id}`, { method: "PATCH", body: { notes: "mudou" } });
    const snapshot = async () => ({ mine: await items(), theirs: await world.must(dono.token, `character_inventory?sheet_id=eq.${other.id}&select=version,equipped,sort_order`), silver: await silver() });
    const before = await snapshot();
    const current = await item("Machado");
    for (const [label, call] of [
      ["equipar pendente", () => equip(jogador, pending)],
      ["equipar item de outra ficha", () => equip(jogador, foreign)],
      ["equipar versão velha", () => equip(jogador, sword)],
      ["adquirir item de outra ficha", () => acquire(jogador, foreign, 0)],
      ["adquirir versão velha", () => acquire(jogador, { ...pending, version: pending.version + 1 }, 1)],
      ["reordenar com item de outra ficha", () => reorder(jogador, [...before.mine.slice(1), { id: foreign.id, version: foreign.version }])],
      ["reordenar com versão velha", () => reorder(jogador, before.mine.map((entry) => entry.id === sword.id ? sword : entry.id === current.id ? current : entry))],
    ]) {
      const response = await call();
      assert.ok(response.status >= 400, `${label}: passou`);
      assert.deepEqual(await snapshot(), before, label);
    }
  });
}

try {
  await main();
} catch (error) {
  results.push([false, "preparação", error.stack]);
} finally {
  const failures = await world.cleanup();
  if (failures.length) console.log("Limpeza incompleta:", failures);
}
console.log(`Recusas por código nas disputas: ${JSON.stringify(Object.fromEntries(codes))}`);
for (const [passed, label, detail] of results) if (!passed) console.log(`FALHOU ${label}\n      ${detail}`);
console.log(`${results.filter(([passed]) => passed).length} de ${results.length} verificações passaram.`);
process.exitCode = results.length && results.every(([passed]) => passed) ? 0 : 1;
