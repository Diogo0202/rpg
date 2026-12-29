import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { STATE_FX, STATE_FX_LIST } from "../../shared/state-fx/catalog.ts";
import { MAX_SCREEN_PARTICLES, mountFx } from "../../shared/state-fx/loop.ts";

const frames = new Map();
let nextFrame = 0;
let now = 0;
const observers = new Set();
const listeners = { visibility: new Set(), motion: new Set() };
const media = { matches: false, addEventListener: (_, fn) => listeners.motion.add(fn), removeEventListener: (_, fn) => listeners.motion.delete(fn) };
globalThis.window = { devicePixelRatio: 3, matchMedia: () => media };
globalThis.document = {
  visibilityState: "visible",
  createElement: () => canvas(),
  addEventListener: (_, fn) => listeners.visibility.add(fn),
  removeEventListener: (_, fn) => listeners.visibility.delete(fn),
};
globalThis.requestAnimationFrame = (fn) => { frames.set(++nextFrame, fn); return nextFrame; };
globalThis.cancelAnimationFrame = (id) => { frames.delete(id); };
globalThis.IntersectionObserver = class {
  constructor(callback) { this.callback = callback; }
  observe(target) { this.target = target; observers.add(this); this.set(true); }
  disconnect() { observers.delete(this); }
  set(isIntersecting) { this.callback([{ isIntersecting }]); }
};

/** Sheet image: loads only when the test says so. */
const loading = [];
globalThis.Image = class {
  constructor() { this.complete = false; this.naturalWidth = 0; this.on = {}; loading.push(this); }
  addEventListener(type, fn) { (this.on[type] ??= []).push(fn); }
  load() { this.complete = true; this.naturalWidth = 1728; this.on.load?.forEach((fn) => fn()); }
};
const loadAll = () => loading.splice(0).forEach((image) => image.load());

/** Counts draws: each repaint starts with one clearRect. */
function canvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({ draws: 0, painted: 0 }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "clearRect") return () => { target.draws++; };
      if (key === "createRadialGradient") return () => gradient;
      if (key === "drawImage") return (...args) => { target.painted++; target.lastImage = args; };
      if (key === "fill" || key === "stroke") return () => { target.painted++; };
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  return { width: 0, height: 0, context, getContext: () => context };
}
const step = (seconds = 1 / 60) => {
  now += seconds * 1000;
  const due = [...frames.values()];
  frames.clear();
  due.forEach((fn) => fn(now));
};
const run = (count, seconds) => { for (let index = 0; index < count; index++) step(seconds); };
const hide = (hidden) => {
  document.visibilityState = hidden ? "hidden" : "visible";
  listeners.visibility.forEach((fn) => fn());
};
const reduce = (matches) => {
  media.matches = matches;
  listeners.motion.forEach((fn) => fn());
};

const mounted = [];
const mount = (id = "sangrando", target = { front: canvas() }, size = 64) => {
  const dispose = mountFx(target, id, { size });
  mounted.push(dispose);
  return { ...target, dispose, observer: [...observers].find((item) => item.target === target.front) };
};

beforeEach(() => {
  mounted.splice(0).forEach((dispose) => dispose());
  media.matches = false;
  document.visibilityState = "visible";
});

test("ajusta o canvas com teto 2x e desenha já na montagem", () => {
  const { front } = mount();
  assert.equal(front.width, 128);
  assert.equal(front.height, 128);
  assert.equal(front.context.draws, 1);
  assert.ok(front.context.painted > 0);
});

test("um único requestAnimationFrame serve todos os selos", () => {
  const first = mount();
  const second = mount("em_chamas");
  assert.equal(frames.size, 1);
  run(3);
  assert.equal(frames.size, 1);
  assert.equal(first.front.context.draws, 4);
  assert.equal(second.front.context.draws, 4);
});

test("com canvas de fundo, cada camada vai para o seu", () => {
  const { front, back } = mount("sangrando", { back: canvas(), front: canvas() });
  step();
  assert.equal(back.width, 128);
  assert.equal(back.context.draws, 2);
  assert.equal(front.context.draws, 2);
});

test("pausa fora da tela e com a aba oculta", () => {
  const item = mount();
  item.observer.set(false);
  assert.equal(frames.size, 0);
  item.observer.set(true);
  assert.equal(frames.size, 1);
  hide(true);
  assert.equal(frames.size, 0);
  const draws = item.front.context.draws;
  run(5);
  assert.equal(item.front.context.draws, draws);
  hide(false);
  step();
  assert.equal(item.front.context.draws, draws + 1);
});

test("com movimento reduzido desenha um quadro só, mesmo se a preferência mudar depois", () => {
  media.matches = true;
  const item = mount();
  assert.equal(frames.size, 0);
  assert.equal(item.front.context.draws, 1);
  reduce(false);
  step();
  assert.equal(item.front.context.draws, 2);
  reduce(true);
  assert.equal(frames.size, 0);
  assert.equal(item.front.context.draws, 3);
  run(5);
  assert.equal(item.front.context.draws, 3);
});

test("acima do teto de partículas o selo fica parado, e anima quando abre vaga", () => {
  // em_chamas reserves 45: eight fit in the ceiling, the ninth does not.
  const items = Array.from({ length: 9 }, () => mount("em_chamas"));
  assert.ok(8 * 45 <= MAX_SCREEN_PARTICLES && 9 * 45 > MAX_SCREEN_PARTICLES);
  step();
  assert.deepEqual(items.map((item) => item.front.context.draws), [2, 2, 2, 2, 2, 2, 2, 2, 1]);
  items[0].observer.set(false);
  step();
  assert.equal(items[8].front.context.draws, 2);
});

test("efeito sem repetição volta ao começo depois de 1,5 s", () => {
  const fx = STATE_FX.sangrando;
  STATE_FX.sangrando = { ...fx, loop: false, duration: 0.5, nodes: [{ life: 0.2, every: 9, max: 1, spawn: { shape: "point" }, draw: { as: "sprite", shape: "dot", size: 0.4 }, color: [[0, "#ff0000"]] }] };
  try {
    const { front } = mount();
    run(20, 0.05); // 1 s: the only particle is long gone
    const painted = front.context.painted;
    run(8, 0.05);
    assert.equal(front.context.painted, painted);
    run(40, 0.05);
    assert.ok(front.context.painted > painted);
  } finally {
    STATE_FX.sangrando = fx;
  }
});

test("desmontar para o laço e solta observadores e ouvintes, também ao montar de novo", () => {
  const target = { front: canvas() };
  const first = mount("sangrando", target);
  first.dispose();
  first.dispose();
  const again = mount("sangrando", target);
  assert.equal(frames.size, 1);
  assert.equal(observers.size, 1);
  again.dispose();
  assert.equal(frames.size, 0);
  assert.equal(observers.size, 0);
  assert.equal(listeners.visibility.size + listeners.motion.size, 0);
});

test("a folha aparece quando a imagem chega, anda com o tempo e para no quadro representativo", () => {
  media.matches = true;
  const { sheet } = STATE_FX.deafened;
  const { front } = mount("deafened");
  assert.equal(front.context.painted, 0);
  loadAll();
  assert.equal(front.context.lastImage[1], sheet.still * sheet.frameW);
  reduce(false);
  step();
  const start = front.context.lastImage[1];
  run(2, 0.05);
  assert.notEqual(front.context.lastImage[1], start);
  assert.ok(front.context.lastImage[1] < sheet.frames * sheet.frameW);
  reduce(true);
  assert.equal(front.context.lastImage[1], sheet.still * sheet.frameW);
});

test("a folha cabe inteira no canvas, na etiqueta e no retrato", () => {
  const badge = mount("deafened");
  const portrait = mount("deafened", { back: canvas(), front: canvas() });
  loadAll();
  step();
  for (const { front } of [badge, portrait]) {
    const [, , , , , x, y, width, height] = front.context.lastImage;
    assert.ok(x >= 0 && y >= 0 && x + width <= 128 && y + height <= 128);
  }
  assert.equal(portrait.back.context.painted, 0);
});

test("sem canvas 2D ou com estado desconhecido não faz nada", () => {
  mountFx({ front: { getContext: () => null } }, "sangrando", { size: 64 })();
  mountFx({ front: { getContext: () => { throw new Error("jsdom"); } } }, "sangrando", { size: 64 })();
  mountFx({ front: canvas() }, "inexistente", { size: 64 })();
  assert.equal(frames.size, 0);
  assert.equal(observers.size, 0);
});

test("todos os estados montam e animam", () => {
  for (const fx of STATE_FX_LIST) {
    const item = mount(fx.id);
    loadAll();
    run(30, 0.05);
    assert.ok(item.front.context.painted > 0, fx.id);
    item.dispose();
  }
});
