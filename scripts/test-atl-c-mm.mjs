// SIS-01, SIS-02 e SIS-03 (Mutantes & Malfeitores) contra o Supabase local: Auth, PostgREST, sync do celular e API reais.
// Uso: as mesmas variáveis de test:fichas:api.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ROLES, apiClient, createWorld, environment, portraitPath, root, startApi } from "./lib/fichas-local.mjs";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";

const config = environment();
const world = createWorld(config, "atlc-mm");
const results = [];
let server;

async function check(label, run) {
  try { await run(); results.push([true, label]); }
  catch (error) { results.push([false, label, error.message.split("\n").slice(0, 14).join("\n      ")]); }
}

const system = SYSTEM_STARTERS.find((item) => item.id === "mutantes-malfeitores");
const starter = system.template;
const shared = JSON.parse(readFileSync(join(root, "shared", "rules", "mm-advance-cases.json"), "utf8"));
// NP 10 gastando 150 pontos, com todas as defesas dentro do limite (as regras de criação conferem).
// Os valores iniciais do starter entram como na ficha nova da interface (withStarterDefaults).
const HERO = {
  ...system.values, ...shared.base, sistema: "Mutantes & Malfeitores 3e", motivacao: "Justiça", complicacoes: ["Motivação", "Segredo"],
  fortitude: 5, vontade: 5, poderes: ["Voo (34)"],
};

async function main() {
  server = await startApi(config);
  const api = apiClient(server.base);
  const accounts = await world.createAccounts();
  const { dono, mestre, jogador } = accounts;
  const campaign = await world.createCampaign("mesa");
  const approve = async (name, schema) => (await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name, version: schema.version ?? 1, status: "approved",
    approved_at: new Date().toISOString(), schema: { ...schema, name },
  } }))[0];
  const template = await approve("atlc-mm", starter);

  const reread = async (id) => (await world.must(dono.token, `character_sheets?id=eq.${id}&select=*`))[0];
  const apiCreate = (account, name, changes = {}) => api(account.token, `/api/v1/campaigns/${campaign.id}/sheets`, {
    method: "POST", body: { template_id: template.id, name, values: { ...HERO, nome: name, ...changes }, portrait_path: portraitPath(campaign.id, account.id) },
  });
  const restCreate = (account, name, changes = {}) => world.rest(account.token, "character_sheets", {
    method: "POST", body: { campaign_id: campaign.id, template_id: template.id, owner_id: account.id, name, values: { ...HERO, nome: name, ...changes } },
  });
  const byName = async (name) => world.must(dono.token, `character_sheets?name=eq.${name}&select=id`);
  const patch = (account, id, values) => world.rest(account.token, `character_sheets?id=eq.${id}`, { method: "PATCH", body: { values } });
  const newHero = async (name) => {
    const created = await apiCreate(jogador, name);
    assert.equal(created.status, 201, JSON.stringify(created.body));
    return reread(created.body.id);
  };
  const refusedUnchanged = async (result, before, message) => {
    assert.equal(result.status, 400, JSON.stringify(result.body));
    assert.equal(result.body.code, "23514", JSON.stringify(result.body));
    assert.match(result.body.message, message);
    assert.deepEqual(await reread(before.id), before);
  };

  // SIS-01: criação -----------------------------------------------------------
  const mayWrite = ["dono", "mestre", "jogador"];
  for (const role of ROLES) {
    await check(`SIS-01 criar herói pela API: ${role} ${mayWrite.includes(role) ? "pode" : "é recusado"}`, async () => {
      const name = `atlc-api-${role}`;
      const result = await apiCreate(accounts[role], name);
      if (mayWrite.includes(role)) {
        assert.equal(result.status, 201, JSON.stringify(result.body));
        const stored = await reread(result.body.id);
        assert.equal(stored.values.nivel_poder, 10);
        assert.deepEqual(stored.values.poderes, ["Voo (34)"]);
      } else {
        assert.ok(result.status >= 400, String(result.status));
        assert.deepEqual(await byName(name), []);
      }
    });
  }
  for (const [label, changes] of [
    ["orçamento de pontos estourado", { poderes: ["Voo (36)"] }],
    ["perícia acima do Nível de Poder", { per_percepcao: 16, poderes: ["Voo (33)"] }],
    ["efeito acima do Nível de Poder", { efeito_1_graduacao: 11 }],
  ]) {
    await check(`SIS-01 o banco recusa na criação: ${label}`, async () => {
      const name = `atlc-recusa-${randomUUID().slice(0, 8)}`;
      const direct = await restCreate(jogador, name, changes);
      assert.equal(direct.status, 400, JSON.stringify(direct.body));
      assert.match(direct.body.message, /creation rules violated/);
      assert.equal((await apiCreate(jogador, name, changes)).status, 422);
      assert.deepEqual(await byName(name), []);
    });
  }

  // SIS-03: gravação direta -----------------------------------------------------
  const target = await newHero("atlc-avanco");
  for (const account of [jogador, mestre, dono]) {
    const role = ROLES.find((item) => accounts[item] === account);
    await check(`SIS-03 PostgREST: ${role} não passa do saldo`, async () => {
      await refusedUnchanged(await patch(account, target.id, { ...target.values, forca: 6 }), target, /^faltam 2 pontos de poder para essa compra$/);
    });
    await check(`SIS-03 PostgREST: ${role} não muda o nível inicial`, async () => {
      await refusedUnchanged(await patch(account, target.id, { ...target.values, np_inicial: 11 }), target, /inicial não muda/);
    });
    await check(`SIS-03 PostgREST: ${role} não passa do limite do Nível de Poder`, async () => {
      await refusedUnchanged(await patch(account, target.id, { ...target.values, efeito_1_graduacao: 11 }), target, /Efeito sem teste 1: passou 1/);
    });
  }
  for (const role of ["convidado", "fora"]) {
    await check(`SIS-03 ${role} não grava a ficha`, async () => {
      await patch(accounts[role], target.id, { ...target.values, forca: 4 });
      assert.deepEqual(await reread(target.id), target);
    });
  }
  await check("SIS-03 a API responde com a mesma mensagem da regra", async () => {
    const result = await api(jogador.token, `/api/v1/sheets/${target.id}`, { method: "PATCH", body: { expected_version: target.version, values: { ...target.values, forca: 6 } } });
    assert.equal(result.status, 422);
    assert.match(result.body.detail, /faltam 2 pontos de poder/);
    assert.deepEqual(await reread(target.id), target);
  });
  await check("SIS-03 ajuste atômico pela API é recusado pelo banco com a mensagem da regra", async () => {
    const result = await api(jogador.token, `/api/v1/sheets/${target.id}/adjust`, { method: "POST", body: { operation_id: randomUUID(), field_id: "nivel_poder", delta: 1 } });
    assert.equal(result.status, 422, JSON.stringify(result.body));
    assert.match(result.body.detail, /pede 15 pontos de poder ganhos/);
    assert.deepEqual(await reread(target.id), target);
  });
  await check("SIS-03 jogador não concede pontos a si mesmo", async () => {
    const result = await patch(jogador, target.id, { ...target.values, experiencia: 30 });
    assert.equal(result.status, 403, JSON.stringify(result.body));
    assert.deepEqual(await reread(target.id), target);
  });

  // Sync do celular: a mesma RPC que o aparelho chama.
  const push = async (account, sheet, field, before, after) => {
    const result = await world.rest(account.token, "rpc/mobile_sync_push", { method: "POST", body: {
      p_campaign_id: campaign.id, p_device_id: randomUUID(),
      p_mutations: [{ operation_id: randomUUID(), entity_type: "character_sheets", entity_id: sheet.id, action: "update", depends_on: [],
        base_version: sheet.sync_version,
        changes: [{ path: ["values", field], before: { exists: true, value: before }, after: { exists: true, value: after } }] }],
    } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.results[0];
  };
  for (const role of ["dono", "mestre", "jogador"]) {
    await check(`SIS-03 sync do celular: ${role} é recusado com a mensagem da regra`, async () => {
      const result = await push(accounts[role], target, "forca", 5, 6);
      assert.equal(result.status, "invalid", JSON.stringify(result));
      assert.equal(result.message, "faltam 2 pontos de poder para essa compra");
      assert.deepEqual(await reread(target.id), target);
    });
  }
  await check("SIS-03 sync grava o que respeita a regra", async () => {
    const result = await push(jogador, target, "forca", 5, 4);
    assert.equal(result.status, "applied", JSON.stringify(result));
    assert.equal((await reread(target.id)).values.forca, 4);
  });

  // Caminhos que continuam valendo ----------------------------------------------
  await check("SIS-03 mestre concede pontos, jogador avança, restaurar versão continua funcionando", async () => {
    const sheet = await newHero("atlc-versao");
    const granted = await patch(mestre, sheet.id, { ...sheet.values, experiencia: 15 });
    assert.equal(granted.status, 200, JSON.stringify(granted.body));
    const advanced = await patch(jogador, sheet.id, { ...granted.body[0].values, nivel_poder: 11, per_percepcao: 16 });
    assert.equal(advanced.status, 200, JSON.stringify(advanced.body));
    const peak = advanced.body[0];
    const undone = await patch(mestre, sheet.id, { ...peak.values, nivel_poder: 10, per_percepcao: 10, experiencia: 0 });
    assert.equal(undone.status, 200, JSON.stringify(undone.body));
    const restored = await api(mestre.token, `/api/v1/sheets/${sheet.id}/versions/${peak.version}/restore`, { method: "POST", body: { expected_version: undone.body[0].version } });
    assert.equal(restored.status, 200, JSON.stringify(restored.body));
    const stored = await reread(sheet.id);
    assert.equal(stored.values.nivel_poder, 11);
    assert.equal(stored.values.experiencia, 15);
    // Depois de restaurar, a conferência continua ligada.
    await refusedUnchanged(await patch(jogador, sheet.id, { ...stored.values, nivel_poder: 12 }), stored, /pede 30 pontos/);
  });
  await check("SIS-03 restaurar backup evoluído: mestre pode, jogador segue conferido pela criação", async () => {
    const restore = (account, name) => world.rest(account.token, "rpc/restore_character_backup", { method: "POST", body: {
      p_campaign_id: campaign.id, p_template_id: template.id,
      p_backup: { format: "rpg-nexus-sheet", format_version: 1, name, effects: [], inventory: [], template: template.schema,
        values: { ...HERO, nome: name, nivel_poder: 12, experiencia: 30 } },
    } });
    const byPlayer = await restore(jogador, "atlc-backup-jogador");
    // O jogador nem concede os pontos ganhos do arquivo a si mesmo.
    assert.equal(byPlayer.status, 403, JSON.stringify(byPlayer.body));
    assert.deepEqual(await byName("atlc-backup-jogador"), []);
    const byMaster = await restore(mestre, "atlc-backup-mestre");
    assert.equal(byMaster.status, 200, JSON.stringify(byMaster.body));
    assert.equal((await byName("atlc-backup-mestre")).length, 1);
  });
  await check("SIS-03 modelo de ficha M&M não muda, nem pelo mestre", async () => {
    const copy = await approve("atlc-mm-copia", starter);
    const before = await reread(target.id);
    const result = await world.rest(mestre.token, `character_sheets?id=eq.${target.id}`, { method: "PATCH", body: { template_id: copy.id } });
    await refusedUnchanged(result, before, /não muda depois da criação/);
  });
  await check("SIS-03 ficha de outro sistema não passa pela conferência", async () => {
    const other = await approve("atlc-outro", { fields: [
      { id: "nome", label: "Nome", kind: "text", options: [] }, { id: "nivel_poder", label: "Nível", kind: "number", options: [] },
      { id: "np_inicial", label: "Inicial", kind: "number", options: [] },
    ] });
    const [sheet] = await world.must(jogador.token, "character_sheets", { method: "POST", body: {
      campaign_id: campaign.id, template_id: other.id, owner_id: jogador.id, name: "atlc-outro", values: { nome: "atlc-outro", nivel_poder: 1, np_inicial: 1 },
    } });
    const result = await patch(jogador, sheet.id, { nome: "atlc-outro", nivel_poder: 99, np_inicial: 50 });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal((await reread(sheet.id)).values.nivel_poder, 99);
  });

  // SIS-02: rolagens ------------------------------------------------------------
  const roller = await newHero("atlc-rolagem");
  const rolls = [
    ["check", { bonus: 5, dc: 15, circumstance: 0, routine: false, hero_point: false }, ["forca", "aum_forca"]],
    ["attack", { bonus: 8, defense: 20, rank: 8, circumstance: 0, routine: false, critical_threat: 20, effect: "damage" }, ["ataque_1_bonus", "ataque_1_efeito"]],
    ["resistance", { bonus: 5, rank: 8, effect: "damage", penalty: 0, staggered: false, minion: false, hero_point: false, critical: false }, ["vigor", "aum_vigor"]],
  ];
  const expected = { dono: "recorded", mestre: "recorded", jogador: "recorded", convidado: "not_allowed", fora: "not_in_campaign" };
  for (const [kind, payload, traits] of rolls) {
    for (const role of ROLES) {
      await check(`SIS-02 ${kind} por ${role}: ${expected[role]}`, async () => {
        const key = `mm:${randomUUID()}`;
        const result = await api(accounts[role].token, `/api/v1/system-rolls/mutantes-malfeitores/${kind}`, { method: "POST", body: {
          ...payload, chronicle: { sheet_id: roller.id, campaign_id: campaign.id, trait_ids: traits, roll_key: key },
        } });
        assert.equal(result.status, 200, JSON.stringify(result.body));
        assert.equal(result.body.kind, kind);
        assert.ok(result.body.d20 >= 1 && result.body.d20 <= 20);
        assert.equal(result.headers.get("x-chronicle-activity"), expected[role]);
        // Releitura por outra requisição e outro papel: o registro é lido por quem narra.
        const reader = role === "mestre" ? dono : mestre;
        const stored = await world.must(reader.token, `chronicle_activity?roll_key=eq.${key}&select=sheet_id,used_trait_ids,created_by`);
        assert.deepEqual(stored.map((row) => [row.sheet_id, [...row.used_trait_ids].sort(), row.created_by]),
          expected[role] === "recorded" ? [[roller.id, [...traits].sort(), accounts[role].id]] : []);
        // O registro é só do narrador.
        assert.deepEqual(await world.must(jogador.token, `chronicle_activity?roll_key=eq.${key}&select=id`), []);
      });
    }
  }
  await check("SIS-02 sem sessão ninguém rola", async () => {
    const result = await api(null, "/api/v1/system-rolls/mutantes-malfeitores/check", { method: "POST", body: rolls[0][1] });
    assert.equal(result.status, 401);
  });
}

try { await main(); }
catch (error) { results.push([false, "preparação", error.stack]); }
finally {
  const failures = await world.cleanup();
  server?.stop();
  for (const [ok, label, detail] of results) console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `\n      ${detail}`}`);
  if (failures.length) console.log("limpeza:", failures);
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`${results.length - failed}/${results.length} verificações`);
  process.exit(failed || failures.length ? 1 : 0);
}
