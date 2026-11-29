import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { availableForRegion, armorItem, CPR_ARMOR, CPR_BODY_REGIONS, CPR_IMPLANT_BONUSES, CPR_WEAPONS, inventoryFieldFor, mergeImplantEffects, parseHumanityDice, placeImplants, placeItem, regionsForEntry, regionStatus, rollHumanityLoss, sheetBonuses, weaponItem, weaponPrice } from "../lib/cpr-shop-data.ts";
import { cyberwareStatus, splitPlacement } from "../lib/cyberware.ts";
import { CPR_CYBERWARE } from "../lib/cpr-creation-data.ts";
import { SYSTEM_STARTERS } from "../lib/system-starters.ts";

const rule = SYSTEM_STARTERS.find((item) => item.id === "cyberpunk-red").template.creation_rules.find((item) => item.type === "cyberware_picks");
const entry = (name) => CPR_CYBERWARE.find((item) => item.name === name);

test("cada implante do catálogo cabe em ao menos uma região do corpo", () => {
  for (const item of CPR_CYBERWARE) assert.ok(regionsForEntry(item, CPR_CYBERWARE).length > 0, item.name);
  assert.deepEqual(regionsForEntry(entry("Ciberbraço"), CPR_CYBERWARE), ["braco_esq", "braco_dir"]);
  assert.deepEqual(regionsForEntry(entry("Wolvers"), CPR_CYBERWARE), ["braco_esq", "braco_dir"]);
  assert.deepEqual(regionsForEntry(entry("Chip de Memória"), CPR_CYBERWARE), ["neural"]);
  assert.deepEqual(regionsForEntry(entry("Estrutura Linear Sigma"), CPR_CYBERWARE), ["interno"]);
  for (const name of Object.keys(CPR_IMPLANT_BONUSES)) assert.ok(entry(name), `bônus de item inexistente: ${name}`);
});

test("uma região só mostra o que cabe nela, com fundação e espaço", () => {
  const empty = availableForRegion(rule, [], "braco_esq");
  assert.equal(empty.find((item) => item.entry.name === "Ciberbraço").blocked, null);
  assert.match(empty.find((item) => item.entry.name === "Wolvers").blocked, /Ciberbraço/);
  assert.ok(empty.every((item) => regionsForEntry(item.entry, CPR_CYBERWARE).includes("braco_esq")));
  const arm = [placeItem("Ciberbraço", "braco_esq"), placeItem("Escudo Retrátil", "braco_esq")];
  const status = regionStatus(rule, arm, "braco_esq");
  assert.deepEqual([status.open, status.used, status.capacity], [true, 3, 4]);
  const options = availableForRegion(rule, arm, "braco_esq");
  assert.equal(options.find((item) => item.entry.name === "Wolvers").blocked, null);
  assert.match(options.find((item) => item.entry.name === "Arma Branca Retrátil").blocked, /Sem espaço/);
  // The other arm is still closed.
  assert.equal(regionStatus(rule, arm, "braco_dir").open, false);
});

test("o local fica no item e não muda a validação de criação", () => {
  assert.deepEqual(splitPlacement("Ciberolho @ olho_dir"), { name: "Ciberolho", region: "olho_dir" });
  const placed = placeImplants(rule, ["Ciberolho @ olho_dir", "Biomonitor"]);
  assert.deepEqual(placed.map((item) => item.region), ["olho_dir", "moda"]);
  const status = cyberwareStatus(rule, { implantes: ["Conector Neural @ neural", "Sandevistan @ neural"], emp: 6, humanidade: 46 });
  assert.deepEqual(status.problems, []);
});

test("bônus somam na ficha: COR, SP e efeitos de rolagem", () => {
  const values = { cor: 6, implantes: ["Músculo Enxertado e Ossos Reforçados @ interno", "Trama Cutânea @ externo", "Kerenzikov @ neural", "Conector Neural @ neural", "Aprimoramento de Imagem @ olho_esq"] };
  const bonuses = sheetBonuses(rule, values);
  assert.equal(bonuses.cor_implantes, 2);
  assert.equal(bonuses.sp_cabeca, 7);
  assert.deepEqual(bonuses.effects.map((effect) => [effect.delta, effect.applies_to_tags[0], effect.enabled]),
    [[2, "iniciativa", true], [2, "percepcao", true]]);
  // COR 9 + Músculo stops at 10; Linear Frame Beta sets 14 and Subdermal Armor wins over Skin Weave.
  assert.equal(sheetBonuses(rule, { cor: 9, implantes: values.implantes }).cor_implantes, 1);
  const borg = sheetBonuses(rule, { cor: 8, implantes: ["Estrutura Linear Beta", "Armadura Subdérmica", "Trama Cutânea"] });
  assert.deepEqual([borg.cor_implantes, borg.sp_corpo], [6, 11]);
  // Sandevistan starts off; its state survives a recalculation; effects from elsewhere are kept.
  const sandy = sheetBonuses(rule, { cor: 5, implantes: ["Sandevistan"] });
  assert.equal(sandy.effects[0].enabled, false);
  const kept = sheetBonuses(rule, { cor: 5, implantes: ["Sandevistan"] }, [{ ...sandy.effects[0], enabled: true }]);
  assert.equal(kept.effects[0].enabled, true);
  const merged = mergeImplantEffects([{ id: "manual", label: "Ferido" }, { id: "implante:velho" }], kept.effects);
  assert.deepEqual(merged.map((effect) => effect.id), ["manual", kept.effects[0].id]);
});

test("Humanidade no jogo rola o dado do implante", () => {
  assert.deepEqual(parseHumanityDice("1d6/2"), { count: 1, sides: 6, half: true });
  assert.equal(parseHumanityDice("0"), null);
  assert.deepEqual(rollHumanityLoss("2d6", () => 0.99), { rolls: [6, 6], total: 12 });
  assert.equal(rollHumanityLoss("1d6/2", () => 0.99).total, 3);
  assert.equal(rollHumanityLoss("0").total, 0);
});

test("armas, armaduras e campos do inventário por categoria", () => {
  const pistol = CPR_WEAPONS.find((weapon) => weapon.name === "Pistola pesada");
  assert.deepEqual([weaponPrice(pistol, "Ruim"), weaponPrice(pistol, "Padrão"), weaponPrice(pistol, "Excelente")], [50, 100, 500]);
  const item = weaponItem(pistol, "Excelente");
  assert.equal(item.name, "Pistola pesada (excelente)");
  assert.equal(item.custom_values.cp_dano, "3d6");
  assert.equal(armorItem(CPR_ARMOR[1]).custom_values.cp_sp, 7);
  assert.equal(inventoryFieldFor("cp_dano", "weapon"), true);
  assert.equal(inventoryFieldFor("cp_dano", "armor"), false);
  assert.equal(inventoryFieldFor("cp_custo_eb", "armor"), true);
  assert.equal(inventoryFieldFor("tn_outro_sistema", "weapon"), true);
  assert.equal(new Set(CPR_BODY_REGIONS.map((region) => region.id)).size, CPR_BODY_REGIONS.length);
});

test("o mobile tem a mesma loja", () => {
  assert.equal(readFileSync(new URL("../../mobile/src/lib/cpr-shop-data.ts", import.meta.url), "utf8"),
    readFileSync(new URL("../lib/cpr-shop-data.ts", import.meta.url), "utf8"));
});
