// Transformado. Guia do Effekseer: 01_NextSoft01/MagicTornade (voltas que sobem em torno do alvo, em camadas),
// aqui nos fios do casulo e nas partículas em espiral.
// Um casulo de energia envolve o retrato; no alto a forma muda: garra, asa, folha.
import { Canvas, TAU, clamp, emit, fade, lerp, pulse } from "../engine.mjs";

const INK = "#0b1020";
const ENERGY = ["#145a62", "#1f9e96", "#4fe0c4", "#d6fff2"];
const GOLD = ["#c9801c", "#ffc94a", "#fff2b8"];

const bezier = (a, b, c, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n;
  return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k]);
});

/** Formas desenhadas em volta de (0, 0); `sx` estreita a figura quando ela vira em outra. */
function shape(layer, kind, sx) {
  const at = ([x, y]) => [36 + x * sx, 14 + y];
  const ribbon = (points, width, color) => layer.ribbon(points.map(at), { width: (t) => Math.max(1, width(t) * Math.max(sx, 0.35)), color });
  if (kind === 0) {
    // Garra: pata de fera, três dedos e unhas em gancho.
    layer.ellipse(...at([-2, 6]), 11 * sx, 6, "#8a4a24");
    for (const [x, y] of [[-9, 0], [0, -3], [9, 0]]) {
      ribbon([[x * 0.4, 6], [x, y]], () => 7, "#8a4a24");
      layer.ellipse(...at([x - 1, y - 1]), 2.6 * sx, 2.2, "#c07a3c");
      ribbon(bezier([x, y - 2], [x + 1, y - 12], [x + 8, y - 8]), (t) => lerp(4.5, 0.8, t), "#fff1d0");
      ribbon(bezier([x + 1, y - 2], [x + 3, y - 9], [x + 8, y - 8]), () => 1, "#c9a878");
    }
    layer.ellipse(...at([-3, 6]), 6 * sx, 3.5, "#c07a3c");
  } else if (kind === 1) {
    // Asa: borda de ataque em arco e penas em leque.
    for (const [from, tip, width] of [[[-9, 1], [-4, 12], 5], [[-5, -4], [3, 11], 5], [[0, -7], [10, 8], 5], [[5, -8], [15, 3], 5], [[8, -8], [17, -4], 4]]) {
      ribbon(bezier(from, [lerp(from[0], tip[0], 0.3), tip[1] - 2], tip), (t) => (t < 0.7 ? width : lerp(width, 1, (t - 0.7) / 0.3)), "#a99be8");
      ribbon(bezier([from[0], from[1] - 0.5], [lerp(from[0], tip[0], 0.3) - 1, tip[1] - 3], [tip[0] - 1, tip[1] - 2]), () => 1.6, "#f4efff");
    }
    ribbon(bezier([-15, 9], [-11, -15], [17, -8], 16), (t) => lerp(6, 2, t), "#d9d0ff");
    ribbon(bezier([-15, 8], [-11, -16], [15, -9], 16), () => 1.5, "#ffffff");
  } else {
    // Folha: lâmina pontuda, nervura e cabo.
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const [cx, cy] = [lerp(-9, 13, t), lerp(9, -13, t)];
      const half = 10.5 * Math.sin(Math.PI * t ** 0.8) ** 0.9;
      layer.ribbon([at([cx - half * 0.7, cy - half * 0.7]), at([cx, cy])], { width: () => 2.4, color: "#8ee05a" });
      layer.ribbon([at([cx, cy]), at([cx + half * 0.7, cy + half * 0.7])], { width: () => 2.4, color: "#3f9e46" });
    }
    ribbon([[-14, 12], [-9, 9], [9, -9]], () => 2, "#e8ffb0");
    for (const k of [-4, 1, 6]) { ribbon([[k - 1, -k + 1], [k - 1, -k - 5]], () => 1, "#e8ffb0"); ribbon([[k - 1, -k + 1], [k + 5, -k + 1]], () => 1, "#2c7a3a"); }
  }
}

/** 8 quadros por forma; nas pontas ela gira de perfil e volta já sendo a próxima. */
const TURN = [0.35, 0.75, 1, 1.06, 1, 1, 0.75, 0.35];

function emblem(canvas, frame) {
  const shifted = (frame + 2) % 24;
  const kind = Math.floor(shifted / 8);
  const sx = TURN[shifted % 8];
  const layer = new Canvas();
  shape(layer, kind, sx);
  layer.outline(INK);
  layer.outline(ENERGY[2], 0.75);
  canvas.paste(layer, 0, Math.round(Math.sin((frame / 24) * TAU * 2)));
  // fagulhas que se soltam na troca
  const step = (shifted + 1) % 8;
  if (step < 4) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + kind * 0.4;
    const r = 8 + step * 3.5;
    const x = 36 + Math.cos(a) * r * 1.25;
    const y = 14 + Math.sin(a) * r * 0.75;
    canvas.sprite(step < 2 ? [".a.", "aba", ".a."] : ["a"], { a: GOLD[1], b: GOLD[2] }, x, y);
  }
}

/** Meia largura do casulo em cada altura: ovo de ponta no alto. */
const egg = (y) => {
  const v = (y - 53) / (y < 53 ? 29 : 27);
  return Math.abs(v) > 1 ? 0 : 31 * Math.sqrt(1 - v * v) * (y < 53 ? 1 - 0.12 * v * v : 1);
};

/** Casca: energia translúcida entre o retrato e a borda do ovo, com brilho que respira. */
function shell(canvas, phase) {
  const swell = pulse(phase * 2);
  const layer = new Canvas();
  for (let y = 24; y <= 80; y++) for (let x = 4; x <= 68; x++) {
    const half = egg(y) + swell;
    const off = Math.abs(x - 36);
    if (off > half || Math.hypot(x - 36, y - 50) < 22) continue;
    const near = half - off;
    layer.px(x, y, near < 2 ? (x < 36 ? ENERGY[2] : ENERGY[1]) : ENERGY[0], near < 2 ? 1 : 0.5);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Fios de seda: arcos que cruzam a casca de fora para dentro, nos dois sentidos, sem passar no rosto. */
function silk(canvas, phase) {
  const layer = new Canvas();
  for (const way of [1, -1]) for (let i = 0; i < 3; i++) {
    const start = (i / 3 + way * phase / 3 + (way > 0 ? 0 : 0.17) + 1) % 1;
    for (let step = 0; step <= 90; step++) {
      const t = step / 90;
      const a = (start + way * t * 0.36) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let far = 22;
      while (far < 34 && Math.abs(c) * (far + 1) <= egg(50 + s * (far + 1))) far++;
      const r = lerp(far, 17.5, t);
      const [x, y] = [36 + c * r, 50 + s * r];
      layer.px(x, y, t > 0.3 && t < 0.7 ? ENERGY[3] : ENERGY[2]);
      layer.px(x, y + 1, ENERGY[2]);
    }
  }
  // a base já está enfaixada: duas voltas largas que sobem e somem
  for (let band = 0; band < 2; band++) {
    const age = (band / 2 + phase) % 1;
    const base = 76 - age * 12;
    for (let x = 6; x <= 66; x += 0.5) {
      const u = (x - 36) / 30;
      const y = Math.round(base + 5 * Math.sqrt(Math.max(0, 1 - u * u)) + (x - 36) * (band ? 0.12 : -0.12));
      if (Math.abs(x - 36) > egg(y) || Math.hypot(x - 36, y - 50) < 17) continue;
      layer.px(x, y - 1, ENERGY[3], fade(age, 0.2, 0.2));
      layer.px(x, y, ENERGY[2], fade(age, 0.2, 0.2));
      layer.px(x, y + 1, ENERGY[1], fade(age, 0.2, 0.2));
    }
  }
  layer.outline(INK, 0.75);
  canvas.paste(layer);
}

/** Partículas que sobem em espiral, da base até a figura. */
function motes(canvas, frame, frames) {
  emit(canvas, {
    seed: 23, count: 14, life: 18, frame, frames,
    spawn: (random, index) => ({ x: 36, y: 0, turn: index / 14 + random() * 0.1, gold: index % 3 === 0 }),
    draw: (c, p) => {
      const angle = (p.turn + p.age * 0.9) * TAU;
      const r = 33 - 12 * p.age * p.age;
      const x = 36 + Math.cos(angle) * r;
      const y = lerp(80, 24, p.age) + Math.sin(angle) * 5;
      if (Math.hypot(x - 36, y - 50) < 22) return;
      const alpha = clamp(fade(p.age, 0.15, 0.3));
      const colors = p.gold ? GOLD : ENERGY.slice(1);
      const back = (p.turn + (p.age - 0.07) * 0.9) * TAU;
      c.line(36 + Math.cos(back) * r, lerp(80, 24, p.age - 0.07) + Math.sin(back) * 5, x, y, colors[0], alpha * 0.75);
      const dot = new Canvas();
      dot.sprite(["ab", "bb"], { a: colors[2], b: colors[1] }, x, y);
      dot.outline(INK, 0.75);
      c.paste(dot, 0, 0, alpha);
    },
  });
}

export default {
  id: "transformed",
  label: "Transformado",
  frames: 24,
  still: 2,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    shell(canvas, phase);
    silk(canvas, phase);
    motes(canvas, frame, frames);
    emblem(canvas, frame);
  },
};
