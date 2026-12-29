// Impedido: um pé que tenta dar o passo dentro do lodo, com fios pegajosos, e setas que avançam um pouco e
// voltam. Ideia do Effekseer (MagicWater): várias camadas de líquido sobre a mesma base, cada emissor com
// vida e intervalo próprios (aqui: poça, bolhas e pingos).
import { Canvas, TAU, curve, emit, lerp } from "../engine.mjs";

const INK = "#0f1a10";
const MUD = ["#2c4220", "#4d6b2a", "#7a9a35", "#b5cf55", "#e6f59a"];
const LEATHER = { h: "#e0a56a", l: "#b06e3c", m: "#80482a", s: "#54301f", k: "#2e1b14", y: "#f2cf6b" };

const BOOT = [
  "...hhhhhhhll....",
  "...kkkkkkkkk....",
  "...hlllllmms....",
  "...hlllyyyms....",
  "...hllllmmms....",
  "...hlllyyyms....",
  "...hllllmmms....",
  "...hlllyyymms...",
  "...hllllmmmmmm..",
  "..hhllllmmmmmmm.",
  "..hllllmmmmmmmms",
  "..hlllmmmmmmmsss",
  "..mmmmmmmmssssss",
  "..kkkkkkkkkkkkkk",
  "..kkkkk..kkkkkk.",
];

/** Gira a bota pela ponta: o calcanhar sobe primeiro. */
function boot(angle, lift, shift) {
  const flat = new Canvas();
  flat.sprite(BOOT, LEATHER, 28, 67);
  const own = new Canvas();
  const [ox, oy] = [35, 73];
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  for (let y = 40; y < 84; y++) for (let x = 8; x < 52; x++) {
    const dx = x - shift - ox;
    const dy = y + lift - oy;
    const sx = Math.round(ox + dx * c + dy * s);
    const sy = Math.round(oy - dx * s + dy * c);
    const at = (sy * flat.width + sx) * 4;
    if (sx >= 0 && sy >= 0 && sx < 72 && sy < 84 && flat.data[at + 3]) own.px(x, y, [flat.data[at], flat.data[at + 1], flat.data[at + 2]]);
  }
  own.outline(INK);
  return own;
}

function puddle(canvas, phase) {
  const own = new Canvas();
  const swell = Math.sin(phase * TAU);
  own.ellipse(34, 76, 24 + swell, 6, MUD[1]);
  own.ellipse(17, 77, 9 - swell, 4, MUD[1]);
  own.ellipse(51, 77, 10 + swell, 4, MUD[1]);
  own.ellipse(34, 75, 19 + swell, 3.5, MUD[2]);
  own.outline(INK);
  own.ring(34, 76, 17, MUD[3], { from: 0.55, to: 0.72, flatten: 0.25 });
  own.ring(34, 76, 21, MUD[3], { from: 0.08, to: 0.2, flatten: 0.22 });
  canvas.paste(own);
}

/** Lábio de lodo por cima da sola: o pé está atolado, não pousado. */
function lip(canvas, phase) {
  const own = new Canvas();
  for (const [x, rx, k] of [[22, 6, 0], [30, 7, 0.3], [38, 5, 0.6]]) own.ellipse(x, 76 - Math.sin((phase + k) * TAU) * 0.6, rx, 2.8, MUD[2]);
  own.outline(INK);
  own.line(19, 75, 24, 74, MUD[4]);
  own.line(29, 75, 32, 74, MUD[3]);
  canvas.paste(own);
}

/** Fio de lodo: grosso nas pontas, fino no meio quando estica. */
function strand(canvas, from, to, stretch) {
  const own = new Canvas();
  const points = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [lerp(from[0], to[0], t) + Math.sin(t * Math.PI) * 1.5, lerp(from[1], to[1], t)];
  });
  const waist = lerp(2.6, 1, stretch);
  own.ribbon(points, { width: (t) => lerp(waist, 3.6, Math.abs(t - 0.5) ** 1.5 * 2.8), color: MUD[3] });
  own.line(from[0] - 1, from[1] + 1, points[3][0] - 1, points[3][1], MUD[4]);
  own.outline(INK);
  canvas.paste(own);
}

/** Seta curta e gorda (chevron), apontando para a direita. */
function arrow(canvas, x, y, tone) {
  const own = new Canvas();
  own.sprite(["hhhh....", ".llll...", "..llll..", "...llll.", "....llll", "...mmmm.", "..mmmm..", ".mmmm...", "ssss...."], tone, x, y);
  own.outline(INK);
  canvas.paste(own);
}

export default {
  id: "hindered",
  label: "Impedido",
  frames: 24,
  still: 9,
  severity: 1,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Recua, ergue o calcanhar com esforço, quase solta, e o lodo puxa de volta.
    const step = curve([[0, 0], [0.1, -0.15], [0.38, 1], [0.54, 0.9], [0.66, -0.1], [0.76, 0.05], [1, 0]], phase);
    const up = Math.max(0, step);
    puddle(canvas, phase);
    const angle = up * 0.46;
    const shift = up * 4 + Math.min(0, step) * 8;
    const lift = up * 7;
    canvas.paste(boot(angle, lift, shift));
    // Fios por cima da sola, do calcanhar e do meio do pé até a poça.
    if (up > 0.12) {
      strand(canvas, [23 + shift, 72 - lift - up * 7], [18, 77], up);
      strand(canvas, [32 + shift, 73 - lift - up * 3], [33, 77], up * 0.6);
    }
    lip(canvas, phase);

    // Setas: empurram para a frente e são puxadas de volta, a segunda atrasada.
    for (const [index, base] of [48, 59].entries()) {
      const push = curve([[0, 0], [0.12, -2], [0.38, 6], [0.5, 5], [0.62, -1], [0.72, 1], [1, 0]], phase - index * 0.07);
      const lit = push > 3;
      arrow(canvas, base + push, 64, lit ? { h: "#fff6c4", l: "#ffd75a", m: "#e0a32e", s: "#9c6a1c" } : { h: "#f0e2b0", l: "#cfae55", m: "#a5842f", s: "#6f5820" });
    }

    // Bolhas que incham na poça e estouram.
    for (const [x, y, born, size] of [[47, 75, 0, 3.6], [14, 75, 9, 2.8], [55, 77, 15, 2.2]]) {
      const age = ((frame - born + frames) % frames) / 14;
      const own = new Canvas();
      if (age < 0.8) {
        const r = lerp(1, size, age / 0.8);
        own.disc(x, y - r * 0.6, r, MUD[2]);
        own.px(x - r * 0.4, y - r, MUD[4]);
        own.outline(INK);
      } else if (age < 1) {
        for (const side of [-1, 1]) own.line(x + side * 2, y - size - 1, x + side * 3.5, y - size - 3, MUD[3]);
      }
      canvas.paste(own);
    }
    // Pingos que caem da sola enquanto o pé está no alto.
    emit(canvas, {
      seed: 4, count: 4, life: 7, frame, frames,
      spawn: (random) => ({ x: 20 + random() * 12, y: 70, vy: 0.2, ay: 0.3 }),
      draw: (c, p) => { if (up > 0.5 && p.y < 77) c.sprite([".o.", "oho", "olo", ".o."], { o: INK, h: MUD[4], l: MUD[2] }, p.x, p.y); },
    });
  },
};
