import assert from "node:assert/strict";
import { test } from "node:test";

import { itemPoints } from "../../shared/rules/creation-grants.ts";
import { MM_EFFECTS, MM_MODIFIERS } from "../../shared/rules/mm-power-data.ts";
import { emptyPower, formatPower, parsePower, powerCost } from "../../shared/rules/mm-powers.ts";

const extra = (name, value, ranks) => ({ name, kind: "extra", mode: "perRank", value, ...(ranks === undefined ? {} : { ranks }) });
const flaw = (name, value, ranks) => ({ ...extra(name, value, ranks), kind: "flaw" });
const flat = (mod) => ({ ...mod, mode: "flat" });
const part = (effect, ranks, modifiers = [], baseCost = MM_EFFECTS.find((entry) => entry.name === effect)?.costs[0]) => ({ effect, ranks, baseCost, modifiers });
const power = (components, more = {}) => ({ name: "Poder", components, alternate: null, removable: null, ...more });
const cost = (components, more) => {
  const result = powerCost(power(components, more));
  assert.deepEqual(result.problems, []);
  return result.cost;
};

const impervious = (ranks) => extra("Impenetrável", 1, ranks);
const ranged = extra("Distância Aumentada", 1);
const limited = flaw("Limitado", 1);

test("fichas prontas das páginas 36-50: custo impresso de cada poder", () => {
  const boost = (ranks, base, modifiers) => part("Característica Aumentada", ranks, modifiers, base);
  const cases = [
    [22, [part("Proteção", 11, [impervious()])]],
    [17, [part("Proteção", 11, [impervious(6)])]],
    [16, [part("Voo", 8)]],
    [8, [part("Comunicação", 2)]],
    [10, [part("Imunidade", 10)]],
    [12, [part("Aura de Energia", 3)]],
    [20, [part("Proteção", 10, [impervious(), extra("Sustentado", 0)])]],
    [24, [part("Dano", 12, [ranged])]],
    [2, [part("Rapidez", 4, [limited])]],
    [20, [part("Mover Objeto", 8, [flat(extra("Acurado", 1, 4))])]],
    [20, [part("Leitura Mental", 5), part("Comunicação", 2, [extra("Área", 1)])]],
    [32, [part("Sentido Remoto", 10, [flat(extra("Sutil", 2))], 3)]],
    [22, [boost(10, 2), boost(2, 2, [limited])]],
    [10, [part("Dano", 10, [extra("Área", 1), limited])]],
    [1, [part("Movimento", 1, [limited])]],
    [2, [part("Movimento", 2, [limited])]],
    [22, [boost(11, 1), boost(11, 1)]],
    [28, [boost(3, 1), part("Rapidez", 10), part("Velocidade", 15)]],
    [10, [part("Imunidade", 1), part("Natação", 6), part("Movimento", 1), part("Sentidos", 1)]],
    [20, [part("Imortalidade", 5), part("Regeneração", 10)]],
    [20, [part("Intangibilidade", 4)]],
    [72, [part("Variável", 9, [extra("Ação de Movimento", 1)])]],
    [5, [part("Salto", 1), part("Movimento", 2)]],
  ];
  for (const [expected, components] of cases) assert.equal(cost(components), expected, formatPower(power(components)));
});

test("Removível conta blocos completos de 5 sobre o custo com fixos (p. 41 e 43)", () => {
  assert.equal(cost([part("Proteção", 10, [impervious(), flat(extra("Preciso", 1))])], { removable: "removable" }), 17);
  assert.equal(cost([part("Voo", 5)], { removable: "removable" }), 8);
  for (const effect of [part("Aflição", 7), part("Deflexão", 7), part("Variável", 1)]) assert.equal(cost([effect], { removable: "easily" }), 5);
  assert.equal(cost([part("Voo", 2)], { removable: "easily" }), 4);
  assert.equal(cost([part("Dano", 10)], { removable: "easily" }), 6);
});

test("custo abaixo de 1 PP por graduação arredonda para cima (p. 130)", () => {
  const protection = (ranks, value) => [part("Proteção", ranks, [impervious(), flaw("Limitado", 1), flaw("Distração", 1), flaw("Inconstante", value)].slice(0, value + 1))];
  assert.equal(cost([part("Dano", 7, [limited])]), 4); // 1:2
  assert.equal(cost([part("Dano", 8, [limited])]), 4);
  assert.equal(cost(protection(9, 1)), 9); // base 1, +1 e -1
  assert.equal(cost([part("Dano", 9, [limited, flaw("Distração", 1)])]), 3); // 1:3
  assert.equal(cost([part("Dano", 10, [limited, flaw("Distração", 1)])]), 4);
  assert.equal(cost([part("Dano", 3, [limited, flaw("Distração", 1)])]), 1); // três terços exatos
  assert.equal(cost([part("Dano", 9, [limited, flaw("Distração", 1), flaw("Inconstante", 1)])]), 3); // 1:4
});

test("modificador parcial vale só para as graduações dele", () => {
  // Exemplo da p. 130: Dano à Distância 7 com Área em 4 graduações.
  assert.equal(cost([part("Dano", 7, [ranged, extra("Área", 1, 4)])]), 18);
  // Faixas fracionárias somam antes de arredondar: 3 a 1:2 mais 2 a 1:1.
  assert.equal(cost([part("Dano", 5, [flaw("Limitado", 1, 3)])]), 4);
  assert.equal(cost([part("Voo", 6, [flaw("Limitado", 1, 2), flaw("Distração", 1, 4)])]), 7); // 2 a 1:2, 2 a 1, 2 a 2
});

test("fixos entram depois e nada custa menos de 1 PP", () => {
  assert.equal(cost([part("Proteção", 8, [impervious(), flaw("Limitado", 1, 4), flat(flaw("Ativação", 2))])]), 10);
  assert.equal(cost([part("Voo", 1, [flat(flaw("Ativação", 2))])]), 1);
  assert.equal(cost([part("Dano", 1, [limited, flaw("Distração", 1)])], { removable: "easily" }), 1);
});

test("Efeito Alternativo custa 1 ou 2 PP e guarda o custo cheio", () => {
  const blast = [part("Dano", 12, [ranged])];
  assert.deepEqual(powerCost(power(blast, { alternate: "static" })), { cost: 1, fullCost: 24, problems: [] });
  assert.deepEqual(powerCost(power(blast, { alternate: "dynamic" })), { cost: 2, fullCost: 24, problems: [] });
});

test("texto canônico, contado por itemPoints", () => {
  const value = power(
    [part("Dano", 5, [ranged, limited, flaw("Distração", 1, 3), flat(extra("Acurado", 1, 2))]), part("Ilusão", 2, [], 3)],
    { name: "Raio", removable: "easily" },
  );
  const text = formatPower(value);
  assert.equal(text, "Raio: Dano 5 [Distância Aumentada +1; Limitado -1; Distração -1 em 3; Acurado fixo +1 x2] + Ilusão 2 base 3 | Facilmente Removível (8)");
  assert.equal(itemPoints(text), powerCost(value).cost);
  assert.deepEqual(parsePower(text), value);
});

test("parsePower devolve null para texto livre", () => {
  for (const item of [
    "", "Voo 5 (10)", "Rajada de Fogo (4)", "Voo: asas enormes (10)", "Voo: Voo 5", "Arma: Laser 5 (10)",
    "Voo: Voo 5 (11)", "Voo: Voo 05 (10)", "Voo: Voo 5 [asas] (10)", "Voo: Voo 5 | Voador (10)", "Voo: Voo 5  (10)",
  ]) assert.equal(parsePower(item), null, item);
});

test("problemas em português", () => {
  const problems = (components, more) => powerCost(power(components, more)).problems.join(" ");
  assert.match(problems([part("Laser", 1, [], 1)]), /Efeito desconhecido: Laser/);
  for (const ranks of [0, -1, 1.5, NaN]) assert.match(problems([part("Voo", ranks)]), /Graduação inválida em Voo/);
  assert.match(problems([part("Intangibilidade", 5)]), /Graduação inválida/);
  assert.match(problems([part("Voo", 1, [], 3)]), /Custo base fora da tabela/);
  assert.match(problems([part("Voo", 1, [extra("Área", 2)])]), /fora da tabela: Área/);
  assert.match(problems([part("Voo", 1, [flaw("Área", 1)])]), /fora da tabela: Área/);
  assert.match(problems([part("Voo", 1, [flat(extra("Área", 1))])]), /fora da tabela: Área/);
  assert.match(problems([part("Voo", 1, [extra("Inexistente", 1)])]), /fora da tabela: Inexistente/);
  assert.match(problems([part("Voo", 2, [extra("Área", 1, 3)])]), /Área passa da graduação de Voo/);
  assert.match(problems([part("Voo", 2, [flat(flaw("Peculiaridade", 1, 3))])]), /passa da graduação/);
  assert.match(problems([part("Voo", 2, [flat(extra("Sutil", 1, 2))])]), /Graduação inválida em Sutil/);
  assert.doesNotMatch(problems([part("Voo", 2, [flat(extra("Acurado", 1, 3))])]), /./);
  assert.match(problems([part("Voo", 50)]), /99 PP/);
  assert.doesNotMatch(problems([part("Voo", 50)], { alternate: "static" }), /99 PP/);
  assert.match(problems([part("Voo", 1)], { name: "a".repeat(300) }), /300 caracteres/);
  assert.match(problems([part("Voo", 1)], { name: "  " }), /nome/);
  assert.match(problems([part("Voo", 1)], { name: "Asas •" }), /•/);
  assert.match(problems([]), /efeito/);
  assert.equal(itemPoints(formatPower(power([part("Voo", 5)], { name: "Asas ••" }))), 10);
  assert.ok(powerCost(emptyPower()).problems.length);
});

test("ida e volta em poderes sorteados", () => {
  let seed = 20261228;
  const random = (limit) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * limit);
  };
  const pick = (list) => list[random(list.length)];
  const pieces = ["Voo", " ", ": ", " + ", " | ", "; ", " [", "]", " (", ")", "12", "Removível", "Dano 5", " base 2", " em 3", "\n", "ç"];
  for (let round = 0; round < 3000; round += 1) {
    const components = Array.from({ length: 1 + random(3) }, () => {
      const effect = pick(MM_EFFECTS);
      const ranks = 1 + random(20);
      const modifiers = Array.from({ length: random(4) }, () => {
        const entry = pick(MM_MODIFIERS);
        const mode = entry.flat ? "flat" : "perRank";
        const own = random(3) === 0 ? 1 + random(ranks) : undefined;
        return { name: entry.name, kind: entry.kind, mode, value: pick(entry[mode]), ...(own === undefined ? {} : { ranks: own }) };
      });
      return { effect: effect.name, ranks, baseCost: pick(effect.costs), modifiers };
    });
    const value = power(components, {
      name: Array.from({ length: random(6) }, () => pick(pieces)).join(""),
      alternate: pick([null, "static", "dynamic"]),
      removable: pick([null, "removable", "easily"]),
    });
    const text = formatPower(value);
    assert.deepEqual(parsePower(text), value, text);
    const result = powerCost(value);
    assert.ok(Number.isInteger(result.cost) && result.cost >= 1, text);
    if (result.cost <= 99) assert.equal(itemPoints(text), result.cost, text);
  }
});
