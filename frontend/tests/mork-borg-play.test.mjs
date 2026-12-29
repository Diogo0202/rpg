import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { morkBorgResult } from "../../shared/dice3d/mork-borg.ts";
import { creationRolls } from "../../shared/rules/creation-rolls.ts";
import { creationRuleViolations } from "../../shared/rules/creation-grants.ts";
import * as mb from "../../shared/rules/mork-borg/index.ts";
import { reconcileDependentValues, validateField } from "../../shared/rules/sheet-creation.ts";
import { stepHelp } from "../../shared/rules/step-help.ts";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { statesOf } from "../../shared/state-fx/match.ts";

const starter = SYSTEM_STARTERS.find((item) => item.id === "mork-borg");
const { template } = starter;
const hero = (changes = {}) => ({
  name: "Grin", classId: null, abilities: { agilidade: 0, presenca: 1, forca: 2, resistencia: 0 }, hpMax: 6, hp: 6, omens: 2, powersLeft: 1,
  armorOriginal: 1, armorCurrent: 1, shield: true, silver: 100, foodDays: 2, infected: false, hungryDays: 0, dazed: false,
  scrolls: [], specialties: [], origin: null, items: [{ id: "espada", name: "Espada", quantity: 1, weapon: mb.weaponById("espada") }], ...changes,
});
const sheet = (character) => ({ ...starter.values, nome: character.name, ...mb.valuesFromCharacter(character) });
/** Gerador fixo, para repetir a mesma sequência em toda execução. */
const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

function assertValid(values, where) {
  for (const field of template.fields) if (values[field.id] !== undefined && field.id !== "nome") {
    assert.deepEqual(validateField(field, values[field.id]), { valid: true }, `${where}: ${field.id} = ${JSON.stringify(values[field.id])}`);
  }
}

test("modelo: chaves, sem XP, ajuda em cada etapa e a mesma amostra do servidor", () => {
  assert.equal(template.system_key, "mork-borg");
  assert.equal(starter.values.sistema, "MÖRK BORG");
  assert.equal(template.experience_field ?? null, null);
  assert.equal(template.fields.some((field) => field.id === "experiencia"), false);
  for (const field of template.fields) if (!["sistema", "ativo_na_sessao"].includes(field.id)) assert.ok(stepHelp("mork-borg", field.creation_step), field.id);
  const stored = new Set(Object.keys(mb.valuesFromCharacter(hero())));
  for (const id of stored) assert.ok(template.fields.some((field) => field.id === id), id);
  const fixture = JSON.parse(readFileSync(new URL("../../backend/tests/fixtures/mork_borg_starter.json", import.meta.url), "utf8"));
  assert.deepEqual(fixture, JSON.parse(JSON.stringify(template)));
});

test("personagem criado volta idêntico da ficha, nas sete opções de classe", () => {
  for (const classId of [null, ...mb.CLASSES.map((item) => item.id)]) for (let seed = 1; seed <= 300; seed += 1) {
    const dice = mb.randomDice(seeded(seed));
    const character = mb.createCharacter(dice, { classId, name: "Grin", ...(classId ? {} : { bestOfFour: ["forca", "agilidade"] }) });
    const values = sheet(character);
    assertValid(values, `${classId} ${seed}`);
    const back = mb.characterFromValues(values);
    const plain = ({ items, ...rest }) => ({ ...rest, items: items.map(({ name, quantity, uses, weapon, broken }) => ({ name, quantity, uses, broken, damage: weapon?.damage, attack: weapon?.attack, hands: weapon?.hands, fixedDc: weapon?.fixedDc })) });
    const armed = (list) => [...list.filter((item) => item.weapon), ...list.filter((item) => !item.weapon)];
    assert.deepEqual(plain(back), plain({ ...character, items: armed(character.items) }));
  }
});

test("texto dos itens: quantidade, usos, quebrada, arma digitada e anotação", () => {
  const read = (armas, equipamento = []) => mb.characterFromValues({ armas, equipamento }).items;
  const [bow, scythe, dart, broken] = read(["Arco · usos 12", "Foice (d8)", "Dardo (d4, à distância) ×3", "Espada · quebrada"]);
  assert.deepEqual([bow.id, bow.uses, bow.weapon.attack], ["arco", 12, "distancia"]);
  assert.deepEqual([scythe.weapon.damage, scythe.weapon.attack], [{ count: 1, sides: 8 }, "corpo"]);
  assert.deepEqual([dart.quantity, dart.weapon.attack], [3, "distancia"]);
  assert.equal(broken.broken, true);
  assert.equal(read(["Pedaço de pau"])[0].weapon, undefined);
  for (const text of ["Arco · usos 12", "Foice (d8)", "Dardo (d4, à distância) ×3", "Espada · quebrada", "Corda · presente da avó"]) {
    assert.equal(mb.itemText(mb.parseItem(text, true)), text);
  }
});

test("ficha vazia ou estragada não derruba a leitura", () => {
  const character = mb.characterFromValues({ pv_max: "x", agilidade: 99, armadura_original: 9, armadura_atual: 7, armas: "faca", pressagios: -4 });
  assert.deepEqual([character.hpMax, character.abilities.agilidade, character.armorOriginal, character.armorCurrent, character.items, character.omens], [1, 6, 3, 3, [], 0]);
});

test("applyChange grava só o que mudou e devolve null quando nada muda", () => {
  const values = { ...sheet(hero()), notas: "minha nota", armas: ["espada"] };
  assert.equal(mb.applyChange(values, { message: "" }), null);
  const next = mb.applyChange(values, mb.adjustAction(mb.characterFromValues(values), "hp", -2));
  assert.deepEqual([next.pv_atual, next.notas, next.armas], [4, "minha nota", ["espada"]]);
});

test("Caído fica na ficha, 4 mata e sair de 0 PV apaga o resultado", () => {
  const down = sheet(hero({ hp: 0 }));
  assert.equal(mb.sheetHealth(down), "caido");
  const fainted = mb.applyChange(down, mb.brokenAction(mb.fixedDice([1, 2, 3])));
  assert.deepEqual(mb.readBroken(fainted.caido), { text: "1: inconsciente por 2 turnos; volta com 3 PV.", dead: false, hpBack: 3 });
  const up = mb.applyChange(fainted, mb.standUpAction(mb.characterFromValues(fainted), 3));
  assert.deepEqual([up.pv_atual, up.caido, mb.sheetHealth(up)], [3, "", "vivo"]);
  assert.equal(mb.sheetHealth(mb.applyChange(down, mb.brokenAction(mb.fixedDice([4])))), "morto");
  assert.equal(mb.sheetHealth(sheet(hero({ hp: -1 }))), "morto");
});

test("Estados da ficha", () => {
  const ids = (changes, extra = {}) => statesOf("mork-borg", { ...sheet(hero(changes)), ...extra }).map((item) => item.id).sort();
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ hp: 0 }), ["caido"]);
  assert.deepEqual(ids({ hp: -2 }), ["morto"]);
  assert.deepEqual(ids({ infected: true, dazed: true, hungryDays: 1 }), ["atordoado", "doente", "faminto"]);
  assert.deepEqual(statesOf(null, sheet(hero({ dazed: true }))).map((item) => item.label), ["Zonzo"]);
});

test("dados do servidor: sem fila pede dados, com fila segue a ordem de cada tipo", () => {
  const attack = (dice) => mb.attackAction(dice, hero(), mb.weaponsOf(hero())[0]);
  assert.throws(() => attack(mb.streamDice(null)), mb.DiceNeeded);
  const dice = mb.streamDice({ 20: [15, 1], 6: [4, 2] });
  const change = attack(dice);
  assert.deepEqual([change.check.natural, change.check.success], [15, true]);
  assert.deepEqual(dice.log.map(({ sides, value }) => [sides, value]), [[20, 15], [6, 4]]);
  assert.match(change.message, /Dano 4/);
  assert.throws(() => mb.streamDice({ 6: [] }).roll(6, "x"), /não mandou/);
});

test("40 faces por tipo bastam para toda ação da sessão", () => {
  for (let seed = 1; seed <= 400; seed += 1) {
    const random = mb.randomDice(seeded(seed));
    const streams = () => mb.streamDice(Object.fromEntries([2, 4, 6, 8, 10, 12, 20, 100].map((sides) => [sides, Array.from({ length: 40 }, () => random.roll(sides, ""))])));
    const scum = hero({ classId: "escoria", specialties: mb.classById("escoria").specialties.slice(0, 2).map((item) => item.id) });
    mb.advanceAction(streams(), hero());
    mb.scumAction(streams(), scum, "todas");
    mb.defenseAction(streams(), hero(), { count: 10, sides: 6 });
    mb.calendarAction(streams(), { die: 2, day: 3, active: ["1:1", "2:2", "3:3", "4:4", "5:5"], ended: false });
  }
});

test("presságio: a reação parte da ficha de antes e cobra um", () => {
  const change = mb.defenseAction(mb.fixedDice([5, 6, 1]), hero(), { count: 1, sides: 6 });
  assert.equal(change.character.hp < 6, true);
  const again = change.after.find((item) => item.label.includes("rolar de novo")).action(mb.fixedDice([19]));
  assert.deepEqual([again.character.hp, again.character.omens], [6, 1]);
  assert.throws(() => mb.payOmen(hero({ omens: 0 }), { omenLowersDc: true }), /presságios/);
});

test("punho e mordida não quebram, e a arma quebrada sai da lista", () => {
  const deserter = hero({ classId: "desertor" });
  const bite = mb.weaponsOf(deserter).find((item) => item.key === "corpo");
  assert.ok(bite);
  assert.doesNotMatch(mb.attackAction(mb.fixedDice([1]), deserter, bite).message, /quebra/);
  const sword = mb.attackAction(mb.fixedDice([1]), hero(), mb.weaponsOf(hero())[0]);
  assert.equal(sword.character.items[0].broken, true);
  assert.deepEqual(mb.weaponsOf(sword.character).map((item) => item.key), ["desarmado", "improvisada"]);
});

test("loja: desconta a prata, soma repetidos, troca armadura e recusa o que não cabe", () => {
  const buy = (character, id) => mb.buyAction(mb.fixedDice([]), character, id).character;
  const once = buy(hero(), "corda");
  // Passa pela ficha gravada: o id do item é refeito a partir do nome.
  const twice = buy(mb.characterFromValues(sheet(once)), "corda");
  assert.deepEqual([twice.silver, twice.items.at(-1).quantity, twice.items.length], [92, 2, 2]);
  assert.equal(buy(hero(), "arco").items.at(-1).uses, 11);
  assert.deepEqual([buy(hero(), "armadura-2").armorCurrent, buy(hero(), "comida-seca").foodDays], [2, 3]);
  assert.throws(() => buy(hero(), "armadura-3"), /custa 200/);
  assert.throws(() => buy(hero(), "escudo"), /já há um escudo/);
  for (const entry of mb.SHOP_ENTRIES) {
    const bought = mb.buyAction(mb.randomDice(seeded(3)), hero({ silver: 999, shield: false }), entry.id).character;
    assertValid(sheet(bought), entry.id);
    assert.equal(bought.silver, 999 - entry.price);
  }
});

test("munição e ajustes não passam de zero", () => {
  const archer = hero({ items: [mb.parseItem("Arco · usos 1", true)] });
  const empty = mb.consumeAction(archer, 0).character;
  assert.equal(empty.items[0].uses, 0);
  assert.throws(() => mb.consumeAction(empty, 0), /acabou/);
  assert.throws(() => mb.adjustAction(hero(), "silver", -101), /insuficiente/);
  assert.equal(mb.adjustAction(hero({ hp: 1 }), "hp", 50).character.hp, 6);
});

test("criação guiada: cada botão preenche campos válidos da etapa, em toda classe", () => {
  const buttons = ["identity", "attributes", "traits", "resources"].flatMap((step) => creationRolls("mork-borg", step));
  assert.deepEqual(buttons.map((item) => item.id), ["classe", "origem", "tudo", "habilidades", "equipamento", "recursos"]);
  for (const classe of mb.CLASS_NAMES) for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed);
    for (const start of ["tudo", "etapas"]) {
      let values = { ...starter.values, nome: "Grin", classe };
      for (const item of buttons.filter(({ id }) => (start === "tudo" ? id === "tudo" : !["tudo", "classe"].includes(id)))) {
        const result = item.roll(random, values);
        assert.deepEqual(Object.keys(result.values).sort(), [...item.fields].sort());
        assert.ok(result.detail);
        values = reconcileDependentValues(template, { ...values, ...result.values }).values;
      }
      assertValid(values, `${classe} ${seed}`);
      assert.deepEqual(creationRuleViolations(template, values), []);
      assert.equal(values.classe, classe);
    }
  }
});

test("criação: o par de 4d6 escolhido é respeitado e o PV usa a Resistência da ficha", () => {
  const roll = (id, values, faces) => {
    const item = ["attributes", "resources"].flatMap((step) => creationRolls("mork-borg", step)).find((entry) => entry.id === id);
    let next = 0;
    return item.roll(() => faces[next++], values);
  };
  const abilities = roll("habilidades", { classe: mb.NO_CLASS, habilidades_4d6: "Agilidade e Força" }, Array(14).fill(0));
  assert.equal(abilities.values.agilidade, -3);
  assert.equal(roll("recursos", { classe: mb.NO_CLASS, resistencia: 3 }, Array(8).fill(0)).values.pv_max, 4);
  assert.equal(roll("recursos", { classe: mb.NO_CLASS, resistencia: -3 }, Array(8).fill(0)).values.pv_max, 1);
});

test("calendário guardado: ida e volta, e texto estragado vira null", () => {
  const calendar = { die: 6, day: 4, active: ["1:2", "7:7"], ended: false };
  assert.deepEqual(mb.readCalendar(JSON.stringify(calendar)), calendar);
  for (const text of [null, "", "{", "{}", '{"die":7,"day":1,"active":[]}', '{"die":6,"day":1,"active":["9:9"]}']) assert.equal(mb.readCalendar(text), null);
});

test("bandeja: mostra a conta do teste, e some quando a reação não rola d20", () => {
  const dice = mb.fixedDice([15, 4]);
  const change = mb.attackAction(dice, hero(), mb.weaponsOf(hero())[0]);
  assert.deepEqual(morkBorgResult(change.check, dice.log), {
    parts: [{ label: "d20", value: 15 }, { label: "Habilidade", value: 2 }], total: 17, against: { label: "CD", value: 12 }, verdict: "Sucesso", tone: "success",
  });
  assert.equal(morkBorgResult(change.check, []), undefined);
  assert.equal(morkBorgResult(undefined, dice.log), undefined);
});
