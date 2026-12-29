import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES, CLASSLESS, DECOCTIONS, classById, specialtyById } from "../../shared/rules/mork-borg/classes.ts";

const DESERTOR_BITE = classById("desertor").naturalWeapon;

// [id, página, ajuste (agi, pre, for, res), pv, d6 de prata, presságios, arma, armadura, CD (agi, def, pre),
//  especialidades na tabela, quantas recebe, dado de origem, página da origem]
const EXPECTED = [
  ["desertor", 46, [-1, -1, 2, 0], 10, 2, 2, 10, 4, [2, 0, 0], 6, 1, 6, 47],
  ["escoria", 48, [0, 0, -2, 0], 6, 1, 2, 6, 2, [-2, -2, -2], 6, 1, 6, 48],
  ["eremita", 50, [0, 2, -2, 0], 4, 1, 4, 4, 2, [0, 0, 0], 6, 1, 6, 51],
  ["realeza", 53, [0, 0, 0, 0], 6, 4, 2, 8, 4, [0, 0, 0], 6, 2, 6, 53],
  ["sacerdote", 55, [0, 2, -2, 0], 8, 3, 4, 8, 4, [0, 0, 0], 5, 1, 6, 55],
  ["herbalista", 56, [0, 0, -2, 2], 6, 2, 2, 6, 2, [0, 0, 0], 0, 0, 8, 57],
];
const specialties = CLASSES.flatMap((item) => item.specialties);

test("números de cada classe", () => {
  assert.deepEqual(CLASSES.map((c) => [
    c.id, c.page,
    ["agilidade", "presenca", "forca", "resistencia"].map((a) => c.abilityRoll[a] ?? 0),
    c.hpDie, c.silver.count, c.omenDie, c.weaponDie, c.armorDie,
    [c.dc.agilidade, c.dc.defesa, c.dc.presenca],
    c.specialties.length, c.startingSpecialties, c.origins.die, c.origins.page,
  ]), EXPECTED);
  assert.ok(CLASSES.every((c) => c.silver.sides === 6 && c.silver.times === 10));
  assert.deepEqual(CLASSLESS, { hpDie: 8, silver: { count: 2, sides: 6, times: 10 }, omenDie: 2, weaponDie: 10, armorDie: 4 });
});

test("traços exclusivos", () => {
  const who = (key) => CLASSES.filter((c) => c[key]).map((c) => c.id);
  assert.deepEqual(who("illiterate"), ["desertor"]);
  assert.deepEqual(who("extraScroll"), ["eremita"]);
  assert.deepEqual(who("rerollsHeavyArmor"), ["realeza"]);
  assert.deepEqual(who("powersInMediumArmor"), ["sacerdote"]);
  assert.deepEqual(CLASSES.flatMap((c) => c.alwaysGets), ["Crucifixo", "Laboratório portátil"]);
});

test("armas concedidas", () => {
  const weapons = [...specialties.filter((s) => s.weapon).map((s) => s.weapon), DESERTOR_BITE];
  assert.deepEqual(weapons.map((w) => [
    w.id, w.damage.count, w.damage.sides, w.damage.plus ?? 0, w.attack, w.fixedDc?.attack ?? null, w.fixedDc?.defense ?? null,
  ]), [
    ["desertor-cimitarra-marrom", 1, 6, 0, "corpo", 10, 10],
    ["desertor-funda-de-sigurd", 2, 4, 0, "distancia", null, null],
    ["desertor-ferradura-da-morte", 1, 4, 0, "distancia", 10, null],
    ["realeza-lamina-dos-ancestrais", 1, 6, 1, "corpo", 10, 10],
    ["realeza-eurekia", 2, 6, 0, "corpo", null, null],
    ["realeza-adaga-pele-de-cobra", 1, 4, 0, "corpo", null, null],
    ["sacerdote-cajado-do-pastor", 2, 4, 0, "corpo", null, null],
    ["desertor-mordida", 1, 6, 0, "corpo", 10, null],
  ]);
});

test("CD e usos das especialidades", () => {
  assert.deepEqual(specialties.filter((s) => s.check).map((s) => [s.id, s.check.ability, s.check.dc]), [
    ["escoria-golpe-covarde", "agilidade", 10],
    ["escoria-dedos-imundos", "agilidade", 8],
    ["escoria-cuspidor-de-gosma", "presenca", 8],
    ["escoria-furtividade-fecal", "presenca", 16],
    ["eremita-mestre-do-destino", "presenca", 8],
    ["realeza-berrante-de-celesvik", "presenca", 12],
    ["sacerdote-lista-de-pecados", "presenca", 10],
    ["sacerdote-pedras-de-thel-emas", "presenca", 10],
  ]);
  assert.deepEqual(specialties.filter((s) => s.uses).map((s) => [s.id, s.uses.per, s.uses.count]), [
    ["escoria-cuspidor-de-gosma", "combate", { count: 1, sides: 2 }],
    ["eremita-livro-de-sangue-fervente", "dia", 1],
    ["eremita-orador-das-verdades", "dia", 2],
    ["eremita-iniciado-do-colegio-invisivel", "dia", 1],
    ["realeza-hamfund", "combate", 1],
    ["realeza-berrante-de-celesvik", "dia", 1],
    ["sacerdote-biblia-de-nechrubel", "dia", 1],
  ]);
});

test("decocções", () => {
  assert.deepEqual(DECOCTIONS.map((d) => [d.number, d.name, d.page, d.check?.dc ?? null]), [
    [1, "Veneno Vermelho", 56, 12], [2, "Vapor de Ezumiel", 56, null], [3, "Caldo de Sapos do Sul", 56, null],
    [4, "Elixir Vitalis", 56, null], [5, "Sopa de Coruja-aranha", 56, null], [6, "Panaceia de Fernor", 56, null],
    [7, "Rapé Estimulante de Ipho", 56, null], [8, "Veneno Negro", 56, 14],
  ]);
});

test("ids únicos, números sem buraco, páginas e textos curtos", () => {
  const ids = [...CLASSES.map((c) => c.id), ...specialties.map((s) => s.id)];
  assert.equal(new Set(ids).size, ids.length);
  const weaponIds = specialties.flatMap((s) => (s.weapon ? [s.weapon.id] : []));
  assert.equal(new Set(weaponIds).size, weaponIds.length);
  for (const list of [CLASSES, DECOCTIONS, ...CLASSES.map((c) => c.specialties)]) {
    assert.deepEqual(list.map((item) => item.number), list.map((_, index) => index + 1));
  }
  const paged = [...CLASSES, ...CLASSES.map((c) => c.origins), ...specialties, ...DECOCTIONS,
    ...specialties.flatMap((s) => (s.weapon ? [s.weapon] : [])), DESERTOR_BITE];
  assert.ok(paged.every((item) => item.page >= 46 && item.page <= 57));
  const texts = [
    ...paged.flatMap((item) => (item.name ? [item.name] : [])),
    ...specialties.flatMap((s) => (s.modifiers ?? []).map((m) => m.label)),
    ...CLASSES.flatMap((c) => [...c.alwaysGets, ...c.notes]),
  ];
  assert.deepEqual(texts.filter((text) => text.length > 60), []);
});

test("busca por id", () => {
  assert.equal(classById("realeza")?.name, "Realeza Arruinada");
  assert.equal(classById(null), null);
  assert.equal(specialtyById("desertor-funda-de-sigurd")?.number, 4);
  assert.equal(specialtyById("nada"), null);
});
