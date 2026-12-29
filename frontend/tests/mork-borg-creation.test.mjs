import test from "node:test";
import assert from "node:assert/strict";
import { createCharacter, rollClass } from "../../shared/rules/mork-borg/creation.ts";
import { fixedDice, randomDice } from "../../shared/rules/mork-borg/dice.ts";

const item = (id, name, quantity = 1, uses) => (uses === undefined ? { id, name, quantity } : { id, name, quantity, uses });
const odre = item("odre", "Odre", 1, 4);

function arm(id, name, page, count, sides, price, more = {}) {
  return { id, name, quantity: 1, weapon: { id, name, page, damage: { count, sides }, attack: "corpo", hands: 1, price, ...more } };
}

const abilities = (agilidade, presenca, forca, resistencia) => ({ agilidade, presenca, forca, resistencia });

function sheet(fields) {
  const { hp, armor, ...rest } = fields;
  return {
    name: "", hpMax: hp, hp, powersLeft: 0, armorOriginal: armor, armorCurrent: armor, shield: false,
    infected: false, hungryDays: 0, dazed: false, scrolls: [], specialties: [], origin: null, ...rest,
  };
}

/** Os valores seguem a ordem documentada em creation.ts, uma linha por passo. */
function build(options, values) {
  const dice = fixedDice(values.flat());
  const character = createCharacter(dice, options);
  assert.equal(dice.log.length, values.flat().length, "sobrou dado");
  return { character, sides: dice.log.map((roll) => roll.sides) };
}

test("sem classe, com 4d6 em Força e Resistência", () => {
  const { character, sides } = build({ classId: null, name: "Uta", bestOfFour: ["forca", "resistencia"] }, [
    [3, 3, 4], [5, 5, 4], [1, 6, 6, 5], [2, 2, 3, 1], // 10, 14, 17, 7
    [5], [3, 4], // PV d8, prata
    [2, 3, 2, 12], // comida, mochila, tochas, tenda
    [7], [3], [2], // arco, armadura média, presságios
  ]);
  assert.deepEqual(sides, [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 8, 6, 6, 4, 6, 12, 12, 10, 4, 2]);
  const arco = arm("arco", "Arco", 21, 1, 6, 25, { attack: "distancia", hands: 2, ammoBase: 10 });
  assert.deepEqual(character, sheet({
    name: "Uta", classId: null, abilities: abilities(0, 1, 3, -1), hp: 4, omens: 2, armor: 2, silver: 70, foodDays: 2,
    items: [odre, item("mochila", "Mochila (7 itens)"), item("tocha", "Tocha", 5), item("tenda", "Tenda"), { ...arco, uses: 11 }],
  }));
});

test("Desertor: rerrola pergaminho e recebe a cimitarra", () => {
  const { character } = build({ classId: "desertor" }, [
    [3, 3, 4], [2, 2, 2], [5, 5, 5], [4, 4, 5],
    [6], [6, 6],
    [1, 1, 5, 1, 2, 9], // A: pergaminho, depois corda; B: pergaminho, depois escudo
    [10], [4], [2], [4], [1],
  ]);
  assert.deepEqual(character, sheet({
    classId: "desertor", abilities: abilities(0, -2, 3, 1), hp: 7, omens: 1, armor: 3, silver: 120, foodDays: 1,
    shield: true, specialties: ["desertor-cimitarra-marrom"], origin: 4,
    items: [
      odre, item("corda", "Corda (10 m)"), arm("montante", "Montante", 22, 1, 10, 60, { hands: 2 }),
      arm("desertor-cimitarra-marrom", "Cimitarra Marrom de Galgenbeck", 47, 1, 6, null, { fixedDc: { attack: 10, defense: 10 } }),
    ],
  }));
});

test("Escória: PV mínimo 1 e gazuas com Dedos Imundos", () => {
  const { character } = build({ classId: "escoria" }, [
    [6, 6, 5], [3, 3, 3], [1, 1, 2], [1, 1, 1],
    [2], [5],
    [4, 4, 8, 4, 3], // saco, gazuas, 3 macacos
    [4], [2], [2], [6], [1],
  ]);
  assert.deepEqual(character, sheet({
    classId: "escoria", abilities: abilities(3, 0, -3, -3), hp: 1, omens: 1, armor: 1, silver: 50, foodDays: 4,
    specialties: ["escoria-dedos-imundos"], origin: 6,
    items: [
      odre, item("saco", "Saco (10 itens)"), item("lima-e-gazuas", "Lima de metal e gazuas"),
      item("macaco", "Macaco (PV d4+2, dano d4)", 3), arm("faca", "Faca", 21, 1, 4, 10), item("gazuas", "Gazuas"),
    ],
  }));
});

test("Eremita: pergaminho extra, arma d4 e armadura d2", () => {
  const { character, sides } = build({ classId: "eremita" }, [
    [4, 4, 4], [5, 5, 4], [3, 3, 3], [2, 2, 2],
    [4], [1],
    [3, 2, 7, 1, 2], // nada, baú de remédios, elixir com 2 doses
    [2, 3], // sagrado 3
    [1], [1], [6], [1], [4],
  ]);
  assert.deepEqual(sides.slice(-7), [2, 10, 4, 2, 6, 6, 4]);
  assert.deepEqual(character, sheet({
    classId: "eremita", abilities: abilities(0, 2, -1, -2), hp: 2, omens: 4, armor: 0, silver: 10, foodDays: 3,
    scrolls: ["sagrado-3"], specialties: ["eremita-falcao-como-arma"], origin: 1,
    items: [
      odre, item("caixa-de-remedios", "Baú de remédios (cura d6)", 1, 6), item("elixir-de-vida", "Elixir de vida (cura d6)", 1, 2),
      arm("femur", "Fêmur", 20, 1, 4, null),
    ],
  }));
});

test("Realeza: rerrola armadura pesada e especialidade repetida", () => {
  const { character } = build({ classId: "realeza" }, [
    [4, 4, 3], [1, 2, 3], [4, 5, 4], [6, 6, 6],
    [3], [1, 2, 3, 4],
    [2, 6, 11, 4, 5], // burro, veneno com 4 doses, perfume
    [8], [4, 4, 2], [4, 4, 1], [3], [2],
  ]);
  assert.deepEqual(character, sheet({
    classId: "realeza", abilities: abilities(0, -2, 1, 3), hp: 6, omens: 2, armor: 1, silver: 100, foodDays: 2,
    specialties: ["realeza-hamfund", "realeza-lamina-dos-ancestrais"], origin: 3,
    items: [
      odre, item("burro", "Burro"), item("veneno-vermelho", "Veneno vermelho (CD 12, d10)", 1, 4),
      item("perfume-exotico", "Perfume exótico"), arm("mangual", "Mangual", 22, 1, 8, 35),
      arm("realeza-eurekia", "Eurekia", 53, 2, 6, null),
      { ...arm("realeza-lamina-dos-ancestrais", "A Lâmina de Seus Ancestrais", 53, 1, 6, null, { fixedDc: { attack: 10, defense: 10 } }),
        weapon: {
          id: "realeza-lamina-dos-ancestrais", name: "A Lâmina de Seus Ancestrais", page: 53, damage: { count: 1, sides: 6, plus: 1 },
          attack: "corpo", hands: 1, price: null, fixedDc: { attack: 10, defense: 10 },
        } },
    ],
  }));
});

test("Sacerdote com pergaminho no equipamento: d6, d2 e crucifixo", () => {
  const { character } = build({ classId: "sacerdote" }, [
    [2, 3, 3], [4, 4, 4], [4, 4, 4], [3, 4, 6],
    [8], [2, 2, 2],
    [1, 5, 5, 10, 10], // vagão, pergaminho sujo 10, pé de cabra
    [6], [2], [6, 5], [2], [3], // o 6 da especialidade não existe na tabela
  ]);
  const crowbar = arm("pe-de-cabra", "Pé de cabra", 19, 1, 4, null);
  assert.deepEqual(character, sheet({
    classId: "sacerdote", abilities: abilities(-1, 1, 0, 1), hp: 9, omens: 3, armor: 1, silver: 60, foodDays: 1,
    scrolls: ["sujo-10"], specialties: ["sacerdote-pedras-de-thel-emas"], origin: 2,
    items: [odre, item("pequeno-vagao", "Pequeno vagão"), crowbar, arm("espada", "Espada", 21, 1, 6, 30), item("crucifixo", "Crucifixo")],
  }));
});

test("Herbalista: sem especialidade, origem em d8", () => {
  const { character, sides } = build({ classId: "herbalista" }, [
    [3, 4, 5], [1, 1, 2], [2, 2, 2], [6, 6, 4],
    [6], [6, 5],
    [4, 1, 3, 11], // nada, lanterna, banha
    [2], [1], [8], [2],
  ]);
  assert.deepEqual(sides.slice(-4), [6, 2, 8, 2]);
  assert.deepEqual(character, sheet({
    classId: "herbalista", abilities: abilities(0, -3, -3, 3), hp: 9, omens: 2, armor: 0, silver: 110, foodDays: 4, origin: 8,
    items: [
      odre, item("lamparina-a-oleo", "Lanterna com óleo (horas)", 1, 3), item("banha", "Banha (refeições)", 1, 5),
      arm("bastao", "Bastão", 21, 1, 4, 5), item("laboratorio-portatil", "Laboratório portátil"),
    ],
  }));
});

test("rollClass segue o número do d6", () => {
  const ids = [1, 2, 3, 4, 5, 6].map((face) => rollClass(fixedDice([face])));
  assert.deepEqual(ids, ["desertor", "escoria", "eremita", "realeza", "sacerdote", "herbalista"]);
});

test("2.000 criações respeitam os limites", () => {
  let seed = 1;
  const dice = randomDice(() => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  });
  const silver = {
    null: [20, 120], desertor: [20, 120], escoria: [10, 60], eremita: [10, 60],
    realeza: [40, 240], sacerdote: [30, 180], herbalista: [20, 120],
  };
  const classes = [null, "desertor", "escoria", "eremita", "realeza", "sacerdote", "herbalista"];
  for (let index = 0; index < 2000; index++) {
    const classId = classes[index % classes.length];
    const c = createCharacter(dice, { classId });
    const where = `${classId} #${index}`;
    for (const value of Object.values(c.abilities)) assert.ok(value >= -3 && value <= 3, where);
    assert.ok(c.hp >= 1 && c.hp === c.hpMax, where);
    const [min, max] = silver[classId];
    assert.ok(c.silver >= min && c.silver <= max && c.silver % 10 === 0, where);
    if (classId === "desertor") assert.equal(c.scrolls.length, 0, where);
    if (classId === "eremita") assert.ok(c.scrolls.length >= 1, where);
    if (classId === "realeza") assert.ok(c.armorOriginal < 3, where);
    if (["escoria", "eremita", "herbalista"].includes(classId) || c.scrolls.length) assert.ok(c.armorOriginal <= 1, where);
    for (const entry of c.items) assert.ok((entry.uses ?? 0) >= 0 && entry.quantity >= 0, where);
    assert.equal(c.specialties.length, classId === "realeza" ? 2 : classId === null || classId === "herbalista" ? 0 : 1, where);
    assert.equal(new Set(c.specialties).size, c.specialties.length, where);
    assert.equal(c.origin === null, classId === null, where);
  }
});
