// Petrificado. Ideia do Effekseer (MagicCold): cristais que nascem em grupos e crescem no lugar (escala
// que sobe com desaceleração) enquanto partículas miúdas caem sem parar. Aqui viram placas de pedra
// que sobem pelo retrato, assentam e soltam lascas e poeira.
import { Canvas, FRAME, TAU, rng, curve, emit, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#1b1a1f";
const STONE = { o: INK, s: "#54525a", b: "#7d7a78", l: "#a8a399", h: "#d6d0bf" };

const BUST = [
  "........hhhll.........",
  "......hhhlllllbs......",
  ".....hhlhllhllbbs.....",
  ".....hlllllllllbs.....",
  "....hhhhhhhlhhhhbs....",
  "....hlsssllsllsssbs...",
  "....hllllhhlllllbs....",
  ".....hlllhhllllbs.....",
  ".....hlllhslllbbs.....",
  ".....hllsssssllbs.....",
  "......hllllllbbs......",
  ".......slllssss.......",
  ".......hhllllbs.......",
  "....hhhhllllllbbbs....",
  "..hhhllllhhllllllbbs..",
  ".hhlllllllslllllllbbs.",
  "hhllllbllllllllblllbbs",
  "sssssssssssssssssssss.",
  "...hhhhhhhhhhhhhhbs...",
  "...bbbbbbbbbbbbbbss...",
];

// Fissuras do busto, na ordem em que se abrem.
const CRACK = [[13, 1], [12, 2], [12, 3], [11, 4], [10, 5], [13, 4], [14, 6], [15, 7], [6, 14], [7, 15], [8, 15], [8, 16], [9, 17], [9, 18], [15, 14], [16, 15]];

// Fendas largas na crosta (coordenadas do quadro).
const FISSURES = [
  [[36, 72], [34, 68], [37, 64], [35, 60], [38, 56], [36, 52], [39, 48]],
  [[35, 60], [30, 59], [27, 55], [22, 54], [19, 50], [20, 45]],
  [[37, 64], [43, 63], [46, 59], [51, 58], [52, 53], [55, 50]],
];

// Sementes das placas: grade sorteada sobre o retrato. Cada pixel é da semente mais próxima.
const SEEDS = (() => {
  const random = rng(4127);
  const list = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
    list.push({
      x: CX - 27 + col * 9 + (row % 2) * 4.5 + (random() - 0.5) * 4,
      y: CY - 24 + row * 7.5 + (random() - 0.5) * 4,
      tone: Math.floor(random() * 3),
      lag: (random() - 0.5) * 3,
    });
  }
  return list;
})();

function nearest(x, y) {
  let best = 0; let distance = Infinity;
  for (let i = 0; i < SEEDS.length; i++) {
    const d = (SEEDS[i].x - x) ** 2 + ((SEEDS[i].y - y) * 1.15) ** 2;
    if (d < distance) { distance = d; best = i; }
  }
  return best;
}

/** Crosta: as placas surgem inteiras quando a maré passa por elas. Nas bordas do retrato sobe mais. */
function crust(canvas, level) {
  const R = 22;
  const cell = new Int16Array(FRAME.width * FRAME.height).fill(-1);
  for (let y = CY - R; y <= CY + R; y++) for (let x = CX - R; x <= CX + R; x++) {
    if (Math.hypot(x - CX, y - CY) > R) continue;
    const id = nearest(x, y);
    const seed = SEEDS[id];
    const side = Math.min(1, Math.abs(seed.x - CX) / 17);
    if (seed.y + seed.lag >= level - side ** 2 * 15) cell[y * FRAME.width + x] = id;
  }
  const at = (x, y) => cell[y * FRAME.width + x];
  const layer = new Canvas();
  for (let y = CY - R; y <= CY + R; y++) for (let x = CX - R; x <= CX + R; x++) {
    const id = at(x, y);
    if (id < 0) continue;
    const tone = SEEDS[id].tone;
    let color = [STONE.b, "#928e87", STONE.l][tone];
    if (at(x + 1, y) !== id && at(x + 1, y) >= 0 || at(x, y + 1) !== id && at(x, y + 1) >= 0) color = "#34323a";
    else if (at(x, y - 1) !== id) color = at(x, y - 1) < 0 ? STONE.h : [STONE.b, STONE.l, STONE.h][tone];
    else if (at(x - 1, y) !== id) color = [STONE.b, STONE.l, STONE.h][tone];
    else if (at(x, y + 2) !== id) color = [STONE.s, STONE.s, STONE.b][tone];
    else {
      const grain = (x * 37 + y * 91 + x * y * 7) % 23;
      if (grain === 0) color = STONE.s;
      else if (grain === 5) color = STONE.h;
    }
    layer.px(x, y, color);
  }
  for (const points of FISSURES) {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let step = 0; step <= steps; step++) {
        const x = Math.round(lerp(x0, x1, step / steps));
        const y = Math.round(lerp(y0, y1, step / steps));
        if (at(x, y) < 0) continue;
        layer.px(x, y, INK);
        if (at(x - 1, y) >= 0) layer.px(x - 1, y, INK);
        if (at(x + 1, y) >= 0) layer.px(x + 1, y, STONE.h);
      }
    }
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Aro de blocos talhados, com chanfro claro em cima e sombra embaixo. */
function blocks(canvas, jolt) {
  const count = 12;
  const layer = new Uint8Array(FRAME.width * FRAME.height);
  const random = rng(77);
  const bump = Array.from({ length: count }, () => (random() < 0.5 ? 0 : 1));
  for (let y = 0; y < FRAME.height; y++) for (let x = 0; x < FRAME.width; x++) {
    const d = Math.hypot(x - CX, y - CY);
    const turn = (Math.atan2(y - CY, x - CX) / TAU + 1) % 1;
    const id = Math.floor(turn * count);
    const gap = Math.min(turn * count - id, id + 1 - turn * count) * (TAU / count) * d;
    if (d >= 22 && d <= 25.5 + bump[id] && gap > 0.65) layer[y * FRAME.width + x] = id + 1;
  }
  const rim = new Canvas();
  for (let y = 0; y < FRAME.height; y++) for (let x = 0; x < FRAME.width; x++) {
    const id = layer[y * FRAME.width + x];
    if (!id) continue;
    const lit = layer[(y - 1) * FRAME.width + x] !== id || layer[y * FRAME.width + x - 1] !== id;
    const dark = layer[(y + 1) * FRAME.width + x] !== id || layer[y * FRAME.width + x + 1] !== id;
    let color = id % 3 === 0 ? "#68656b" : STONE.s;
    if (lit) color = STONE.l;
    if (dark) color = "#38363e";
    else if ((x * 13 + y * 29) % 17 === 0) color = STONE.b;
    rim.px(x, y + (jolt && id % 4 === 1 ? 1 : 0), color);
  }
  rim.outline(INK);
  canvas.paste(rim);
}

const CHIPS = [
  [".oo.", "ohlo", "olso", ".oo."],
  [".o.", "oho", "oso", ".o."],
  ["oo", "hs"],
];

export default {
  id: "petrified",
  label: "Petrificado",
  frames: 24,
  still: 14,
  severity: 5,
  coversPortrait: true,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Recua um pouco (antecipação), avança em dois trancos, assenta no alto e volta devagar.
    const level = curve([[0, 62], [0.08, 64], [0.26, 55], [0.34, 56], [0.52, 47], [0.6, 49], [0.76, 49], [1, 62]], phase);
    crust(canvas, level);
    blocks(canvas, frame === 13 || frame === 14);

    // Poeira que sai da base quando a pedra assenta.
    emit(canvas, {
      seed: 21, count: 8, life: 12, frame, frames,
      spawn: (random, i) => {
        const side = i % 2 ? 1 : -1;
        return { x: CX + side * (12 + random() * 10), y: CY + 22 + random() * 4, vx: side * (0.2 + random() * 0.4), vy: -0.3 - random() * 0.2, ay: 0.03 };
      },
      draw: (c, p) => {
        const r = lerp(1.2, 3, p.age);
        const alpha = p.age < 0.5 ? 1 : p.age < 0.75 ? 0.75 : 0.5;
        c.disc(p.x, p.y, r, "#8f887a", alpha);
        c.disc(p.x - 0.5, p.y - 0.8, r * 0.6, "#c4bcaa", alpha);
      },
    });

    // Lascas caindo das bordas.
    emit(canvas, {
      seed: 9, count: 9, life: 14, frame, frames,
      spawn: (random, i) => {
        const side = i % 2 ? 1 : -1;
        const spread = 17 + random() * 9;
        return { x: CX + side * spread, y: CY - 22 + random() * 24, vx: side * random() * 0.25, vy: -0.4, ay: 0.2, kind: Math.floor(random() * 3) };
      },
      draw: (c, p) => { if (p.y < FRAME.height - 2) c.sprite(CHIPS[p.kind], STONE, p.x, p.y, { alpha: p.age > 0.85 ? 0.5 : 1 }); },
    });

    // Busto de pedra: dá um tranco quando a crosta trava e racha aos poucos.
    const lift = Math.round(curve([[0, 0], [0.4, 0], [0.48, -1], [0.54, 1], [0.62, 0], [1, 0]], phase));
    const bust = new Canvas();
    bust.sprite(BUST, STONE, CX, 13 + lift);
    bust.outline(INK);
    const open = Math.round(curve([[0, 3], [0.3, 3], [0.55, CRACK.length], [0.85, CRACK.length], [1, 3]], phase));
    const left = CX - 11;
    const top = 13 + lift - 10;
    for (const [x, y] of CRACK.slice(0, open)) {
      bust.px(left + x, top + y, INK);
      bust.px(left + x + 1, top + y, STONE.h);
    }
    canvas.paste(bust);
  },
};
