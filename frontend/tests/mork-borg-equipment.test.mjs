import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARMORS, IMPROVISED, REPAIR_COST, SHIELD, SHOP, SHOP_RANGES, STARTING_WEAPONS, UNARMED, WEAPONS, weaponById,
} from "../../shared/rules/mork-borg/equipment.ts";

// id, lados, preço, ataque, mãos, munição: digitados a partir do livro.
const row = (w) => [w.id, w.damage.sides, w.price, w.attack, w.hands, w.ammoBase ?? null];

test("tabela d10 de armas, na ordem", () => {
  assert.deepEqual(STARTING_WEAPONS.map(row), [
    ["femur", 4, null, "corpo", 1, null],
    ["bastao", 4, 5, "corpo", 1, null],
    ["espada-curta", 4, 20, "corpo", 1, null],
    ["faca", 4, 10, "corpo", 1, null],
    ["martelo-de-guerra", 6, 30, "corpo", 1, null],
    ["espada", 6, 30, "corpo", 1, null],
    ["arco", 6, 25, "distancia", 2, 10],
    ["mangual", 8, 35, "corpo", 1, null],
    ["besta", 8, 40, "distancia", 2, 10],
    ["montante", 10, 60, "corpo", 2, null],
  ]);
});

test("armas só da loja, desarmado e improvisada", () => {
  assert.deepEqual(WEAPONS.slice(10).map(row), [
    ["machado-de-batalha", 8, 35, "corpo", 1, null],
    ["tacape", 6, 10, "corpo", 1, null],
    ["machado", 6, 15, "corpo", 1, null],
    ["maca", 6, 25, "corpo", 1, null],
    ["arco-curto", 4, 13, "distancia", 2, null],
    ["funda", 4, 8, "distancia", 1, null],
    ["chicote", 2, 5, "corpo", 1, null],
  ]);
  assert.deepEqual([UNARMED.damage, IMPROVISED.damage], [{ count: 1, sides: 2 }, { count: 1, sides: 4 }]);
  assert.equal(weaponById("desarmado"), UNARMED);
  assert.equal(weaponById("improvisada"), IMPROVISED);
  assert.equal(weaponById("besta")?.name, "Besta");
  assert.equal(weaponById("nada"), null);
});

test("armaduras, escudo e reparo", () => {
  assert.deepEqual(
    ARMORS.map((a) => [a.tier, a.reductionDie, a.agilityDc, a.defenseDc, a.price]),
    [[0, 0, 0, 0, null], [1, 2, 0, 0, 20], [2, 4, 2, 2, 100], [3, 6, 4, 2, 200]],
  );
  assert.deepEqual(SHIELD, { price: 20, reduction: 1 });
  assert.deepEqual(REPAIR_COST, { 1: 25, 2: 40 });
});

test("preços da loja", () => {
  assert.deepEqual(Object.fromEntries(SHOP.map((g) => [g.id, g.price])), {
    mochila: 6, "armadilha-de-urso": 20, cobertor: 4, estrepe: 7, giz: 1, "tabaco-de-mascar": 1, "pe-de-cabra": 8,
    "crucifixo-de-prata": 60, "crucifixo-de-madeira": 8, "comida-seca": 1, "perfume-exotico": 25, pederneira: 4,
    "gancho-de-escalar": 12, martelo: 8, "corrente-pesada": 10, "pregos-de-ferro": 5, escada: 7, "oleo-de-candeia": 5,
    banha: 5, "grande-gancho-de-ferro": 9, gazuas: 5, "tira-de-magnesio": 4, algemas: 10, colchao: 3, cutelo: 15,
    "caixa-de-remedios": 15, "lixa-de-metal": 10, espelho: 15, focinheira: 6, laco: 5, "lamparina-a-oleo": 10,
    "veneno-negro": 20, "veneno-vermelho": 20, corda: 4, "pequeno-vagao": 25, tenda: 12, "caixa-de-ferramentas": 20,
    tocha: 2, saco: 3, sal: 4, tesoura: 9, pergaminho: null, "agulha-afiada": 3, odre: 4, flechas: 10, virotes: 10,
    "noite-no-hospicio": 3, bebida: 1, "refeicao-decente": 2, "cao-treinado": 25, "cao-selvagem": 10, cavalo: 80,
    mula: 10, "rato-adestrado": 8,
  });
});

test("dados, doses e CD da loja", () => {
  const found = SHOP.filter((g) => g.uses !== undefined || g.damage || g.check)
    .map((g) => [g.id, g.uses ?? null, g.damage?.sides ?? null, g.check ? `${g.check.ability} ${g.check.dc}` : null]);
  assert.deepEqual(found, [
    ["armadilha-de-urso", null, 8, "presenca 14"],
    ["estrepe", null, 4, null],
    ["comida-seca", 1, null, null],
    ["pregos-de-ferro", 10, null, null],
    ["oleo-de-candeia", { presencePlus: 6 }, null, null],
    ["banha", 5, null, null],
    ["caixa-de-remedios", { presencePlus: 4 }, null, null],
    ["veneno-negro", 3, 6, "resistencia 14"],
    ["veneno-vermelho", 3, 10, "resistencia 12"],
    ["odre", 4, null, null],
    ["flechas", 20, null, null],
    ["virotes", 10, null, null],
  ]);
  assert.match(SHOP.find((g) => g.id === "corrente-pesada").name, /5 metros/);
});

test("preços em faixa", () => {
  assert.deepEqual(SHOP_RANGES.map((r) => [r.id, r.min, r.max]), [
    ["suborno-guarda", 20, 40],
    ["suborno-funcionario", 30, 60],
    ["suborno-rale", 5, 15],
    ["corpo-preservado", 67, 72],
  ]);
  assert.deepEqual(SHOP_RANGES[3].roll, { count: 1, sides: 6, plus: 66 });
});

test("ids únicos", () => {
  const ids = [...WEAPONS, UNARMED, IMPROVISED, ...SHOP, ...SHOP_RANGES].map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
});
