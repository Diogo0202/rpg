import assert from "node:assert/strict";
import { test } from "node:test";
import { STATE_FX, STATE_FX_LIST } from "../../shared/state-fx/catalog.ts";
import { drawFx, drawIcon } from "../../shared/state-fx/draw.ts";
import { MAX_PARTICLES, colorAt, createFx, curveAt, fxDone, fxParticles, stepFx, warmupFx } from "../../shared/state-fx/engine.ts";

const node = (extra = {}) => ({ life: 1, every: 1, max: 1, spawn: { shape: "point" }, draw: { as: "sprite", shape: "dot", size: 0.2 }, color: [[0, "#ff0000"]], ...extra });
const effect = (nodes, extra = {}) => ({ id: "sangrando", label: "Teste", group: "corpo", tone: "#ff0000", icon: "dot", loop: true, duration: 2, nodes, ...extra });
const run = (instance, frames, dt = 1 / 60) => { for (let frame = 0; frame < frames; frame++) stepFx(instance, dt); return instance; };
const snapshot = (instance) => ["back", "front"].flatMap((layer) => fxParticles(instance, layer).map((p) => [layer, p.x, p.y, p.size, p.rotation, p.alpha, p.color]));

test("mesma semente e mesmos passos dão o mesmo quadro", () => {
  for (const fx of STATE_FX_LIST) {
    assert.deepEqual(snapshot(run(createFx(fx, 7), 150)), snapshot(run(createFx(fx, 7), 150)), fx.id);
  }
  const noisy = effect([node({ every: 0.1, max: 10, motion: { radial: [0.1, 1] } })]);
  assert.notDeepEqual(snapshot(run(createFx(noisy, 1), 60)), snapshot(run(createFx(noisy, 2), 60)));
});

test("há no máximo 60 partículas vivas, somando os filhos, e o conjunto é reaproveitado", () => {
  const child = node({ life: 2, every: 0.01, max: 50 });
  const instance = createFx(effect([node({ life: [0.5, 2], every: 0.01, max: 500, burst: 9, children: [child] })]), 3);
  const seen = new Set();
  for (let frame = 0; frame < 600; frame++) {
    stepFx(instance, 1 / 60);
    assert.ok(instance.live.length <= MAX_PARTICLES);
    assert.equal(instance.live.length + instance.free.length, MAX_PARTICLES);
    instance.live.forEach((particle) => seen.add(particle));
  }
  assert.equal(seen.size, MAX_PARTICLES);
});

test("max limita as instâncias vivas de um nó", () => {
  const instance = run(createFx(effect([node({ life: 5, every: 0.05, max: 3 })]), 1), 120);
  assert.equal(instance.live.length, 3);
});

test("a partícula expira ao fim da vida e libera a vaga sem falhar o período", () => {
  const instance = createFx(effect([node({ life: 0.5, every: 0.5 })]), 1);
  for (let frame = 0; frame < 300; frame++) {
    stepFx(instance, 1 / 60);
    assert.equal(instance.live.length, 1);
    assert.ok(instance.live[0].age < 0.5);
  }
  const once = run(createFx(effect([node({ life: 0.2, every: 99 })]), 1), 30);
  assert.equal(once.live.length, 0);
});

test("o filho nasce na posição do pai e segue sozinho", () => {
  const instance = createFx(effect([node({ life: 9, every: 9, motion: { velocity: { x: 0.5 } }, children: [node({ delay: 0.5, life: 3, every: 9 })] })]), 1);
  while (instance.live.length < 2) stepFx(instance, 0.05);
  const [parent, child] = instance.live;
  assert.equal(child.x, parent.x);
  run(instance, 10);
  assert.ok(parent.x > child.x);
});

test("curvas interpolam linearmente e prendem nas pontas", () => {
  const curve = [[0.2, 0], [0.6, 1], [1, 0.5]];
  assert.equal(curveAt(curve, 0), 0);
  assert.ok(Math.abs(curveAt(curve, 0.4) - 0.5) < 1e-9);
  assert.ok(Math.abs(curveAt(curve, 0.8) - 0.75) < 1e-9);
  assert.equal(curveAt(curve, 2), 0.5);
  assert.equal(curveAt(undefined, 0.3), 1);
  assert.equal(colorAt([[0, "#000000"], [1, "#ffffff"]], 0.5), "#808080");
  assert.equal(colorAt([[0, "#123456"]], 0.9), "#123456");
});

test("dt é limitado a 0,05 s e valores inválidos não avançam", () => {
  const instance = createFx(effect([node()]), 1);
  stepFx(instance, 3);
  assert.equal(instance.time, 0.05);
  stepFx(instance, -1);
  stepFx(instance, Number.NaN);
  assert.equal(instance.time, 0.05);
});

test("efeito sem repetição para de gerar e termina", () => {
  const instance = createFx(effect([node({ life: 0.3, every: 0.1, max: 4 })], { loop: false, duration: 1 }), 1);
  run(instance, 30);
  assert.equal(fxDone(instance), false);
  run(instance, 60);
  assert.equal(instance.live.length, 0);
  assert.equal(fxDone(instance), true);
});

test("o aquecimento entrega um quadro já povoado em todo efeito de partículas", () => {
  for (const fx of STATE_FX_LIST.filter((item) => !item.sheet)) {
    const instance = warmupFx(createFx(fx, 1));
    assert.ok(snapshot(instance).filter((item) => item[5] > 0.2).length >= 3, `${fx.id} quase vazio no quadro parado`);
  }
});

test("ids são únicos, a chave bate com o id e as cores são #rrggbb", () => {
  assert.equal(new Set(STATE_FX_LIST.map((fx) => fx.id)).size, STATE_FX_LIST.length);
  const nodes = (list) => list.flatMap((item) => [item, ...nodes(item.children ?? [])]);
  for (const fx of STATE_FX_LIST) {
    assert.equal(fx.nodes.length === 0, Boolean(fx.sheet), fx.id);
    assert.equal(STATE_FX[fx.id], fx);
    assert.match(fx.tone, /^#[0-9a-f]{6}$/i, fx.id);
    assert.ok(fx.duration > 0 && fx.label, fx.id);
    for (const item of nodes(fx.nodes)) {
      assert.ok(item.color.length, fx.id);
      for (const [at, color] of item.color) {
        assert.ok(at >= 0 && at <= 1, fx.id);
        assert.match(color, /^#[0-9a-f]{6}$/i, fx.id);
      }
      for (const curve of [item.alpha ?? [], item.scale ?? [], item.color]) {
        assert.deepEqual(curve.map(([at]) => at), curve.map(([at]) => at).sort((a, b) => a - b), `${fx.id}: chaves fora de ordem`);
      }
    }
  }
});

test("sem contexto de canvas o desenho não faz nada", () => {
  const instance = warmupFx(createFx(STATE_FX_LIST[0], 1));
  assert.doesNotThrow(() => { drawFx(null, instance, "front", { size: 64, pixelRatio: 2 }); drawIcon(null, "skull", "#000000", 16); });
});

test("os arcos que giram sem esmaecer não saltam quando a partícula renasce", () => {
  const dt = 1 / 60;
  for (const id of ["alucinando", "nauseado"]) {
    const instance = createFx(STATE_FX[id], 1);
    const angles = new Map();
    for (let frame = 0; frame < 25 / dt; frame++) {
      stepFx(instance, dt);
      for (const particle of instance.live) {
        const { node } = particle;
        if (node.draw.as !== "ring" || !node.spin) continue;
        const before = angles.get(node);
        if (before !== undefined) {
          const turn = particle.rotation - before;
          const jump = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
          assert.ok(jump <= Math.abs(node.spin) * dt * 2 + 1e-6, `${id}: salto de ${jump} em ${frame * dt}s`);
        }
        angles.set(node, particle.rotation);
      }
    }
    assert.ok(angles.size > 0, id);
  }
});
