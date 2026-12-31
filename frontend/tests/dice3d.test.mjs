import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { faceForValue, kiteLayout, solid, symmetryBetween } from "../../shared/dice3d/geometry.ts";
import { MIN_POWER, aimFromSamples } from "../../shared/dice3d/aim.ts";
import { canThrowV5, v5Dice, v5Glyph } from "../../shared/dice3d/v5.ts";
import { landedValue, simulateThrow } from "../../shared/dice3d/simulate.ts";
import { seedFrom } from "../../shared/dice3d/random.ts";
import { sotdlDice, sotdlFateDice } from "../../shared/dice3d/sotdl.ts";
import { diceStyleFor } from "../../shared/dice3d/styles.ts";
import { hunterDice } from "../../shared/dice3d/hunter.ts";
import { diceQualityProfile } from "../../shared/dice3d/quality.ts";
import { shadowlordsDamageDice, shadowlordsDice } from "../../shared/dice3d/shadowlords.ts";
import { equation, expressionResult, poolResult, resultText, shadowlordsResult, sotdlFateResult, sotdlResult } from "../../shared/dice3d/result.ts";

test("sólidos têm normais para fora e faces opostas somando faces + 1", () => {
  for (const kind of ["d20", "d6", "d10"]) {
    const shape = solid(kind);
    assert.deepEqual([...shape.values].sort((a, b) => a - b), shape.faces.map((_, index) => index + 1));
    shape.faces.forEach((face, index) => {
      const center = face.reduce((sum, vertex) => sum.add(shape.vertices[vertex]), shape.vertices[0].clone().multiplyScalar(0));
      assert.ok(center.dot(shape.normals[index]) > 0, `${kind} face ${index} aponta para dentro`);
      const opposite = shape.normals.findIndex((normal) => normal.dot(shape.normals[index]) < -0.999);
      assert.equal(shape.values[index] + shape.values[opposite], shape.faces.length + 1);
    });
  }
});

test("existe uma simetria levando qualquer face a qualquer outra", () => {
  for (const kind of ["d20", "d6", "d10"]) {
    const shape = solid(kind);
    for (let from = 0; from < shape.faces.length; from++) {
      const to = (from * 7 + 3) % shape.faces.length;
      const rotation = symmetryBetween(kind, from, to);
      assert.ok(shape.normals[from].clone().applyQuaternion(rotation).distanceTo(shape.normals[to]) < 1e-6);
    }
  }
});

const requestsFor = (seed, d6) => [
  { kind: "d20", value: (seed % 20) + 1, role: "main" },
  ...Array.from({ length: d6 }, (_, index) => ({ kind: "d6", value: ((seed + index) % 6) + 1, role: "boon" })),
];

test("cada dado pousa na face pedida, com 1, 3 e 11 dados", () => {
  for (const d6 of [0, 2, 10]) {
    for (let seed = 1; seed <= 6; seed++) {
      const thrown = simulateThrow(requestsFor(seed, d6), seed * 101 + d6);
      assert.equal(thrown.tracks.length, d6 + 1);
      for (const track of thrown.tracks) assert.equal(landedValue(track), track.request.value);
      for (const track of thrown.tracks) {
        const [x, , z] = track.frames.at(-1).position;
        assert.ok(Math.abs(x) < thrown.halfExtent && Math.abs(z) < thrown.halfExtent, "dado fora da bandeja");
      }
      assert.ok(thrown.frameCount < 60 * 7, "os dados não pararam a tempo");
    }
  }
});

test("mesma rolagem e mesmo seed geram a mesma trajetória", () => {
  const seed = seedFrom("rolagem-123");
  const first = simulateThrow(requestsFor(4, 3), seed);
  const second = simulateThrow(requestsFor(4, 3), seed);
  assert.deepEqual(first.tracks.map((track) => track.frames.at(-1)), second.tracks.map((track) => track.frames.at(-1)));
  assert.equal(first.frameCount, second.frameCount);
});

test("valores fora do dado e bandeja vazia ou cheia são recusados", () => {
  assert.throws(() => faceForValue("d6", 7));
  assert.throws(() => simulateThrow([], 1));
  assert.throws(() => simulateThrow(requestsFor(1, 15), 1));
});

test("mapeadores do SotDL marcam o d6 que vale e o papel de cada dado", () => {
  assert.deepEqual(sotdlDice({ d20: 14, boonDice: [2, 5, 3], netBoons: 3 }), [
    { kind: "d20", value: 14, role: "main" },
    { kind: "d6", value: 2, role: "boon", kept: false },
    { kind: "d6", value: 5, role: "boon", kept: true },
    { kind: "d6", value: 3, role: "boon", kept: false },
  ]);
  assert.equal(sotdlDice({ d20: 3, boonDice: [4], netBoons: -1 })[1].role, "bane");
  assert.deepEqual(sotdlFateDice(6), [{ kind: "d6", value: 6, role: "fate" }]);
  assert.equal(diceStyleFor("shadow-demon-lord").splatter, "#8f1d14");
  assert.equal(diceStyleFor("sistema-sem-estilo").id, "shadow-demon-lord");
});

test("Caçador preserva todos os dados de Desespero ao limitar a bandeja", () => {
  const normal = Array.from({ length: 30 }, (_, index) => index % 10 + 1);
  const desperate = [1, 2, 3, 4, 10];
  const { requests, omitted } = hunterDice(normal, desperate);
  assert.equal(requests.length, 15);
  assert.equal(omitted, 20);
  assert.deepEqual(requests.slice(-5).map((request) => request.value), desperate);
  assert.ok(requests.slice(-5).every((request) => request.role === "desperation"));
  assert.equal(diceStyleFor("hunter").bodies.desperation.color, "#17191c");
  assert.throws(() => hunterDice([11], []));
});

test("d10 é um trapezoedro de faces planas, simétrico e com 10 faces numeradas", () => {
  const shape = solid("d10");
  assert.equal(shape.vertices.length, 12);
  assert.equal(shape.faces.length, 10);
  shape.faces.forEach((face, index) => {
    const points = face.map((vertex) => shape.vertices[vertex]);
    for (const point of points) assert.ok(Math.abs(point.clone().sub(points[0]).dot(shape.normals[index])) < 1e-9, `face ${index} não é plana`);
    assert.ok(points[0].y === 1 || points[0].y === -1, "o polo vem primeiro");
  });
  const cells = kiteLayout(3);
  assert.equal(cells.length, 4);
  assert.ok(cells.every(([u, v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1));
});

test("V5: o mapeador usa os dados já sorteados e marca os dados de Fome primeiro", () => {
  const rolls = [10, 3, 7, 1, 6];
  const requests = v5Dice(rolls, 2);
  assert.deepEqual(requests.map((request) => request.value), rolls);
  assert.deepEqual(requests.map((request) => request.role), ["hunger", "hunger", "main", "main", "main"]);
  assert.ok(requests.every((request) => request.kind === "d10"));
  assert.throws(() => v5Dice([0], 0));
  assert.throws(() => v5Dice([5, 5], 3));
  assert.throws(() => v5Dice(Array(16).fill(5), 0));
  assert.equal(canThrowV5(15), true);
  assert.equal(canThrowV5(16), false);
});

test("V5: ankh nos comuns, caveira na Fome e ankh coroado no 10 de ambos", () => {
  assert.equal(v5Glyph("main", 4), "ankh");
  assert.equal(v5Glyph("hunger", 4), "skull");
  assert.equal(v5Glyph("main", 10), "crowned-ankh");
  assert.equal(v5Glyph("hunger", 10), "crowned-ankh");
  assert.throws(() => v5Glyph("main", 11));
  const style = diceStyleFor("vampire-v5");
  assert.equal(style.bodies.main.color, "#0d0d0f");
  assert.ok(style.bodies.hunger.roughness < style.bodies.main.roughness, "Fome brilha mais que o dado fosco");
});

test("V5: cada d10 pousa na face sorteada, com qualquer mira e com a bandeja cheia", () => {
  const rolls = Array.from({ length: 15 }, (_, index) => (index * 7) % 10 + 1);
  const requests = v5Dice(rolls, 5);
  for (const aim of [undefined, { angle: 0, power: 0.5 }, { angle: Math.PI / 2, power: 1 }, { angle: -2.4, power: 0.3 }]) {
    const thrown = simulateThrow(requests, 42, aim);
    for (const track of thrown.tracks) assert.equal(landedValue(track), track.request.value);
    assert.ok(thrown.frameCount < 60 * 7, "os dados não pararam a tempo");
  }
  const first = simulateThrow(requests, 9, { angle: 1, power: 0.7 });
  const second = simulateThrow(requests, 9, { angle: 1, power: 0.7 });
  assert.deepEqual(first.tracks.map((track) => track.frames.at(-1)), second.tracks.map((track) => track.frames.at(-1)));
});

test("a mira sai do arrasto: toque lança sem mira, flick define direção e força", () => {
  const at = (x, y, t) => ({ x, y, t });
  assert.equal(aimFromSamples([]), null);
  assert.equal(aimFromSamples([at(10, 10, 0), at(12, 11, 90)]), null);
  const right = aimFromSamples([at(0, 0, 0), at(60, 0, 60), at(240, 0, 120)]);
  assert.ok(Math.abs(right.angle) < 1e-9);
  assert.equal(right.power, 1);
  const down = aimFromSamples([at(0, 0, 0), at(0, 40, 200), at(0, 70, 400)]);
  assert.ok(Math.abs(down.angle - Math.PI / 2) < 1e-9);
  assert.ok(down.power >= MIN_POWER && down.power < 0.5, "arrasto lento é lançamento fraco");
  // Só o final do gesto conta: mudar de direção no fim muda a mira.
  const bent = aimFromSamples([at(0, 0, 0), at(200, 0, 500), at(200, 100, 560)]);
  assert.ok(Math.abs(bent.angle - Math.PI / 2) < 1e-9);
});

test("redução de movimento: sem animação o resultado já está na face certa", () => {
  const requests = v5Dice([8, 2, 10], 1);
  const thrown = simulateThrow(requests, 5);
  const last = thrown.frameCount - 1;
  // O quadro final é o mesmo que o modo reduzido desenha: dados parados na face sorteada.
  for (const track of thrown.tracks) assert.equal(landedValue(track), track.request.value);
  assert.ok(last > 0);
});

test("resultado SotDL soma d20, atributo e dádiva ou perdição", () => {
  const boon = sotdlResult({ d20: 14, modifier: 2, boonValue: 5, netBoons: 2, total: 21, target: 10, success: true, critical: true });
  assert.deepEqual(boon.parts, [{ label: "d20", value: 14 }, { label: "Atributo", value: 2 }, { label: "Dádiva", value: 5 }]);
  assert.equal(equation(boon), "14 + 2 + 5 = 21");
  assert.equal(boon.tone, "critical");
  assert.equal(resultText(boon), "Crítico · 14 + 2 + 5 = 21 · Alvo 10");
  const bane = sotdlResult({ d20: 9, modifier: -1, boonValue: -4, netBoons: -1, total: 4, target: 10, success: false, critical: false, verdict: "Falha" });
  assert.deepEqual(bane.parts.map((part) => part.label), ["d20", "Atributo", "Perdição"]);
  assert.equal(equation(bane), "9 − 1 − 4 = 4");
  assert.equal(bane.tone, "failure");
  const plain = sotdlResult({ d20: 17, modifier: 0, boonValue: 0, netBoons: 0, total: 17, target: 10, success: true, critical: false });
  assert.equal(plain.parts.length, 1);
  assert.equal(equation(plain), "17");
  assert.equal(sotdlFateResult(1, "dying", "Morrendo").tone, "failure");
});

test("resultado de parada soma os dados com 6 ou mais e dois por par de 10", () => {
  const result = poolResult({ dice: [10, 10, 7, 3, 6, 1], criticalPairs: 1, successes: 6, difficulty: 3, verdict: "Crítico", tone: "critical" });
  assert.deepEqual(result.parts, [{ label: "Dados com 6+", value: 4 }, { label: "Par de 10", value: 2 }]);
  assert.equal(resultText(result), "Crítico · 4 + 2 = 6 sucessos · Dificuldade 3");
  const single = poolResult({ dice: [6, 2], criticalPairs: 0, successes: 1 });
  assert.equal(single.unit, "sucesso");
  assert.equal("against" in single, false);
});

test("expressão livre soma os termos e o modificador com sinal", () => {
  const result = expressionResult([{ label: "2d6", subtotal: 7 }, { label: "-1d4", subtotal: -3 }, { label: "+2", subtotal: 2 }, { label: "modificador -1", subtotal: -1 }], 5);
  assert.deepEqual(result.parts.map((part) => part.label), ["2d6", "1d4", "Fixo", "Modificador"]);
  assert.equal(equation(result), "7 − 3 + 2 − 1 = 5");
});

test("total que não bate com as parcelas esconde a conta em vez de mostrar soma errada", () => {
  const result = sotdlResult({ d20: 14, modifier: 2, boonValue: 0, netBoons: 0, total: 19, target: 10, success: true, critical: false });
  assert.deepEqual(result.parts, []);
  assert.equal(result.total, 19);
  assert.equal(equation(result), "19");
  assert.deepEqual(poolResult({ dice: [6, 7], criticalPairs: 0, successes: 5 }).parts, []);
});

test("Shadowlords: estilo registrado, mapeadores e d6 na face pedida", () => {
  assert.equal(diceStyleFor("shadowlords").label, "Osso antigo");
  assert.equal(diceStyleFor("shadowlords").spikes, 0);
  assert.deepEqual(shadowlordsDice([4, 6, 1]), [4, 6, 1].map((value) => ({ kind: "d6", value, role: "main" })));
  assert.deepEqual(shadowlordsDamageDice([2]), [{ kind: "d6", value: 2, role: "fate" }]);
  const thrown = simulateThrow([...shadowlordsDice([4, 6, 1]), ...shadowlordsDamageDice([2, 5, 3])], 13);
  for (const track of thrown.tracks) assert.equal(landedValue(track), track.request.value);
});

test("resultado Shadowlords soma as parcelas e omite as zeradas", () => {
  const roll = { dice: [4, 6, 5], modifier: 2, skillBonus: 1, situational: -1, total: 17, target: 13, success: true, verdict: "Sucesso" };
  const full = shadowlordsResult(roll);
  assert.deepEqual(full.parts.map((part) => part.label), ["3d6", "Modificador", "Habilidade", "Situação"]);
  assert.equal(resultText(full), "Sucesso · 15 + 2 + 1 − 1 = 17 · Dificuldade 13");
  assert.equal(full.tone, "success");
  const plain = shadowlordsResult({ ...roll, modifier: 0, skillBonus: 0, situational: 0, total: 15 });
  assert.deepEqual(plain.parts, [{ label: "3d6", value: 15 }]);
});

test("resultado Shadowlords: falha, e PV gastos somam ao total final", () => {
  const roll = { dice: [1, 2, 3], modifier: 1, skillBonus: 1, situational: 0, total: 8, target: 13, success: false, verdict: "Falha" };
  const failed = shadowlordsResult(roll);
  assert.equal(failed.tone, "failure");
  assert.equal(failed.total, 8);
  const paid = shadowlordsResult({ ...roll, hitPoints: 5, success: true, verdict: "Sucesso" });
  assert.equal(paid.total, 13);
  assert.deepEqual(paid.parts.at(-1), { label: "PV gastos", value: 5 });
  assert.equal(equation(paid), "6 + 1 + 1 + 5 = 13");
  assert.equal(paid.tone, "success");
});

test("quadros vizinhos da gravação são próximos o bastante para interpolar", () => {
  const thrown = simulateThrow(v5Dice([8, 2, 10, 5, 7], 2), 77);
  for (const track of thrown.tracks) {
    for (let index = 1; index < track.frames.length; index++) {
      const [a, b] = [track.frames[index - 1].position, track.frames[index].position];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.2, "salto entre quadros");
    }
  }
});

test("three, cannon-es e @types/three têm a mesma versão exata no web, no mobile e na raiz", () => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const manifests = [read("../package.json"), read("../../mobile/package.json"), read("../../package.json")];
  for (const name of ["three", "cannon-es", "@types/three"]) {
    const versions = manifests.map((manifest) => manifest.dependencies?.[name] ?? manifest.devDependencies?.[name]);
    assert.ok(versions.every((version) => /^\d+\.\d+\.\d+$/.test(version)), `${name} sem versão exata: ${versions}`);
    assert.equal(new Set(versions).size, 1, `${name} diverge: ${versions}`);
  }
});

test("perfil de qualidade 3D alivia celular e hardware modesto sem reduzir desktop", () => {
  const desktop = diceQualityProfile({ innerWidth: 1440, coarsePointer: false, hardwareConcurrency: 8, deviceMemory: 16 });
  assert.equal(desktop.isMobile, false);
  assert.equal(desktop.maxPixelRatio, 2);
  assert.equal(desktop.shadowMapSize, 2048);
  assert.equal(desktop.shadowMapType, "soft");
  assert.equal(desktop.atlasSize, 1024);
  assert.equal(desktop.antialias, true);

  const mobile = diceQualityProfile({ innerWidth: 390, coarsePointer: true, hardwareConcurrency: 6, deviceMemory: 6 });
  assert.equal(mobile.isMobile, true);
  assert.equal(mobile.maxPixelRatio, 1.5);
  assert.equal(mobile.shadowMapSize, 512);
  assert.equal(mobile.shadowMapType, "standard");
  assert.equal(mobile.atlasSize, 512);
  assert.equal(mobile.spikeSegments, 5);
  assert.equal(mobile.antialias, true);

  const lowEnd = diceQualityProfile({ innerWidth: 360, coarsePointer: true, hardwareConcurrency: 2, deviceMemory: 2 });
  assert.equal(lowEnd.isMobile, true);
  assert.equal(lowEnd.antialias, false);
});
