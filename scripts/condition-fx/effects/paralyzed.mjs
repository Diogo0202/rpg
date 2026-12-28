// Paralisado. Ideia do Effekseer (LightningStrike e MagicThunder): raios curtos que se sucedem, cada um
// com forma nova, em fitas com núcleo claro e halo, e faíscas breves que caem e encolhem.
// Aqui os arcos correm o aro e trocam de desenho a cada 2 quadros, com brilho constante.
import { Canvas, FRAME, TAU, rng, curve, emit, fade, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#1d1405";

const HAND = [
  "........hh.........",
  "...hh...hl...hh....",
  "...hls..hl...hls...",
  "...hls..hl..hls....",
  "....hls.hl..hls..hh",
  "....hls.hl.hls..hls",
  "....hls.hls.hls.hls",
  ".....hls.hls.hlshls",
  ".....hls.hls.hlhls.",
  "......hllhllhllls..",
  "hh....hllllllllls..",
  "hls...hllllllllls..",
  ".hls..hlllllllls...",
  "..hls.hlllllllls...",
  "...hlhllllllllss...",
  "....hlllllllllls...",
  ".....hllllllllss...",
  "......hlllllllss...",
  ".......hllllss.....",
  ".......hllllss.....",
  "......hllllllss....",
  "......hllllllss....",
];
const SKIN = { h: "#fff3d2", l: "#e2bd86", s: "#a5764c" };

const BOLT = [
  "...ooo",
  "..owyo",
  ".owyo.",
  "owyyoo",
  "ooowyo",
  "..wyo.",
  ".oyo..",
  ".oo...",
];
const ZAP = { o: INK, w: "#fffbe0", y: "#ffd21f" };

/** Pontos de um raio entre dois ângulos do aro, com quebras sorteadas. */
function arcPoints(random, from, to, radius, jag) {
  const count = 6;
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = lerp(from, to, i / count) * TAU;
    const off = i === 0 || i === count ? 0 : (i % 2 ? 1 : -1) * (0.8 + random() * jag);
    return [CX + Math.cos(angle) * (radius + off), CY + Math.sin(angle) * (radius + off)];
  });
}

function bolt(canvas, points) {
  const layer = new Canvas();
  layer.ribbon(points, { color: "#f2a900", width: (t) => (t > 0.12 && t < 0.88 ? 2.4 : 1) });
  layer.ribbon(points, { color: "#ffe23d", width: () => 1.4 });
  for (let i = 2; i < points.length - 2; i++) layer.line(...points[i], ...points[i + 1], "#fffbe0");
  layer.outline(INK);
  canvas.paste(layer);
}

/** Meia faixa de contenção: a de trás passa por baixo da mão, a da frente por cima. */
function band(canvas, x, y, rx, front) {
  const [from, to] = front ? [0, 0.5] : [0.5, 1];
  const flat = 3 / rx;
  canvas.ring(x, y + 1, rx, INK, { from, to, flatten: flat });
  canvas.ring(x, y, rx, front ? "#ffc629" : "#9a6a12", { from, to, flatten: flat });
  if (front) {
    canvas.ring(x, y, rx, "#fff2a8", { from: 0.27, to: 0.42, flatten: flat });
    for (const side of [-1, 1]) canvas.sprite([".oo.", "oywo", "oyyo", ".oo."], ZAP, x + side * rx, y);
  }
}

export default {
  id: "paralyzed",
  label: "Paralisado",
  frames: 24,
  still: 4,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    const shape = Math.floor(frame / 2);

    // Aro preso: anel escuro com filete âmbar e quatro grampos.
    canvas.ring(CX, CY, 21, INK, { width: 4 });
    canvas.ring(CX, CY, 22, "#8a6414", { width: 2 });
    canvas.ring(CX, CY, 22, "#c9971f");
    for (const turn of [0.125, 0.375, 0.625, 0.875]) {
      const x = CX + Math.cos(turn * TAU) * 23;
      const y = CY + Math.sin(turn * TAU) * 23;
      canvas.sprite([".ooo.", "ohhlo", "ohlso", "olsso", ".ooo."], { o: INK, h: "#e9edf5", l: "#a3adc2", s: "#59627a" }, x, y);
    }

    // Três trechos de raio dão uma volta por ciclo; o desenho muda a cada 2 quadros.
    [[0, 0.17], [0.36, 0.13], [0.68, 0.15]].forEach(([start, length], index) => {
      const random = rng(911 + shape * 31 + index * 7);
      const from = start + phase;
      const points = arcPoints(random, from, from + length, 24, 3);
      bolt(canvas, points);
      const [fx, fy] = points[3];
      const out = Math.atan2(fy - CY, fx - CX) + (random() - 0.5) * 1.6;
      const tip = [fx + Math.cos(out) * 5, fy + Math.sin(out) * 5];
      bolt(canvas, [[fx, fy], [(fx + tip[0]) / 2 + 1, (fy + tip[1]) / 2 - 1], tip]);
    });

    // Faíscas: saltam do aro e caem.
    emit(canvas, {
      seed: 5, count: 8, life: 9, frame, frames,
      spawn: (random) => {
        const a = random() * TAU;
        return { x: CX + Math.cos(a) * 25, y: CY + Math.sin(a) * 25, vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.7 - 0.3, ay: 0.14 };
      },
      draw: (c, p) => {
        if (fade(p.age, 0, 0.3) < 0.5) return;
        c.sprite(p.age < 0.45 ? [".o.", "owo", ".o."] : ["y"], ZAP, p.x, p.y);
      },
    });

    // Mão travada: quieta, com surtos de tremor de 1 px, como quem tenta se mexer e não consegue.
    const straining = curve([[0, 0], [0.12, 1], [0.34, 1], [0.42, 0], [0.56, 0], [0.64, 1], [0.84, 1], [0.92, 0], [1, 0]], phase) > 0.5;
    const shake = straining ? [1, 0, -1, 0][frame % 4] : 0;
    const x = CX + shake;
    const tight = curve([[0, 15], [0.1, 17], [0.2, 13], [0.42, 14], [0.5, 15], [0.6, 17], [0.7, 13], [0.92, 14], [1, 15]], phase);

    band(canvas, CX, 17, tight - 5, false);
    band(canvas, CX, 22, tight - 1, false);
    const hand = new Canvas();
    hand.sprite(HAND, SKIN, x, 12);
    hand.outline(INK);
    hand.sprite(BOLT, ZAP, x + 1, 12);
    canvas.paste(hand);
    band(canvas, CX, 17, tight - 5, true);
    band(canvas, CX, 22, tight - 1, true);
  },
};
