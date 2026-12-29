// Desabilitado: a manopla tenta se abrir, presa por corrente curta e cadeado vermelho; o esforço falha.
// Do MagicShield (Effekseer) veio a camada de barreira que responde ao impacto: arcos que acendem no tranco
// e se apagam devagar, num ritmo separado do símbolo central.
import { Canvas, TAU, curve, fade, lerp } from "../engine.mjs";

const INK = "#141018";
const IRON = { h: "#f2f5fa", l: "#b9c3d4", b: "#7d879c", d: "#485066" };
const RED = { h: "#ffb3a0", l: "#f0604e", b: "#c22f38", d: "#741827" };

/** Placa arredondada com luz em cima e sombra embaixo, com contorno próprio. */
function plate(target, x0, y0, w, h, tone, round = 2) {
  const layer = new Canvas();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = Math.max(round - x, x - (w - 1 - round), 0);
    const cy = Math.max(round - y, y - (h - 1 - round), 0);
    if (Math.hypot(cx, cy) > round + 0.3) continue;
    const color = y === 0 || (x === 0 && y < h - 2) ? tone.h : y >= h - 2 || x >= w - 1 ? tone.d : y < h * 0.4 ? tone.l : tone.b;
    layer.px(x0 + x, y0 + y, color);
  }
  layer.outline(INK);
  target.paste(layer);
}

/** Manopla fechada de frente: quatro dedos, polegar cruzado e punho largo. */
function gauntlet(canvas, open) {
  // Punho e braçadeira saindo por baixo.
  plate(canvas, 26, 78, 21, 6, IRON, 1);
  for (let x = 28; x < 46; x += 4) { canvas.px(x, 80, IRON.h); canvas.px(x, 81, IRON.d); }
  plate(canvas, 23, 74, 27, 5, IRON, 2);
  // Dorso.
  plate(canvas, 20, 68, 32, 8, IRON, 3);
  // Dedos: tentam levantar, um depois do outro.
  [0, 1, 2, 3].forEach((i) => {
    const lift = Math.round(open * [2, 3, 3, 2][i]);
    const x = 20 + i * 8;
    const y = [59, 57, 57, 60][i] - lift;
    plate(canvas, x, y, 8, 70 - y, IRON, 3);
    // Junta da falange.
    canvas.line(x + 1, y + 6, x + 6, y + 6, INK);
    canvas.line(x + 1, y + 7, x + 6, y + 7, IRON.h);
  });
  // Polegar dobrado por fora.
  plate(canvas, 15 - Math.round(open), 63, 13, 8, IRON, 3);
}

/** Elos alternados (de frente e de perfil) ao longo de uma reta. */
function chain(canvas, x0, y0, x1, y1, sag) {
  const count = Math.round(Math.hypot(x1 - x0, y1 - y0) / 6);
  const at = (i) => [lerp(x0, x1, i / count), lerp(y0, y1, i / count) + Math.sin((i / count) * Math.PI) * sag];
  for (const front of [false, true]) for (let i = 0; i <= count; i++) {
    if ((i % 2 === 1) !== front) continue;
    const [x, y] = at(i).map(Math.round);
    const [ax, ay] = at(i - 0.5);
    const [bx, by] = at(i + 0.5);
    const layer = new Canvas();
    if (front) layer.ribbon([[ax - (bx - ax) * 0.2, ay - (by - ay) * 0.2], [bx + (bx - ax) * 0.2, by + (by - ay) * 0.2]], { width: () => 2.4, color: "#8d93a6" });
    else {
      layer.ellipse(x, y, 4, 3.4, "#6a7084");
      for (let dx = -1; dx <= 1; dx++) layer.data[((y) * layer.width + x + dx) * 4 + 3] = 0;
      layer.px(x - 1, y - 3, "#e6eaf4");
      layer.px(x, y - 3, "#e6eaf4");
      layer.px(x - 2, y - 2, "#c4cbdc");
    }
    layer.outline(INK);
    canvas.paste(layer);
  }
}

const LOCK = [
  "....ooooooo....",
  "...ohhlllbdo...",
  "..ohlooooolbo..",
  "..ohlo...olbo..",
  "..ohlo...olbo..",
  ".ooooooooooooo.",
  "oHHHHHHHHHHHHRo",
  "oHLLLLLLLLLLLDo",
  "oHLLLLkkkLLLBDo",
  "oHLLLkkkkkLLBDo",
  "oHBBBkkkkkBBBDo",
  "oHBBBBkkkBBBBDo",
  "oHBBBBkkkBBBBDo",
  "oBDDDDDDDDDDDDo",
  ".ooooooooooooo.",
];
const PAINT = { o: INK, h: IRON.h, l: IRON.l, b: IRON.b, d: IRON.d, H: RED.h, L: RED.l, B: RED.b, D: RED.d, R: RED.l, k: "#2a0710" };

function lock(canvas, x, y, swing) {
  LOCK.forEach((row, v) => [...row].forEach((letter, u) => {
    if (PAINT[letter]) canvas.px(x - 7 + u + Math.round(v * swing), y + v, PAINT[letter]);
  }));
}

/** Interdito: arcos vermelhos que acendem no tranco e se apagam, dos dois lados do aro. */
function barrier(canvas, since) {
  const age = since / 17;
  if (age >= 1) return;
  const layer = new Canvas();
  const radius = 25 + 3 * Math.sqrt(age);
  for (const [from, to] of [[0.53, 0.65], [0.68, 0.82], [0.85, 0.97]]) {
    layer.ring(36, 50, radius, RED.l, { from, to, width: 2 });
    layer.ring(36, 50, radius + 1, RED.h, { from: from + 0.02, to: to - 0.05 });
  }
  layer.outline("#4a0d18");
  canvas.paste(layer, 0, 0, fade(age, 0, 0.7));
}

/** Aviso no alto: aro com risco, que dá um pulo quando a corrente segura. */
function forbidden(canvas, bump) {
  const layer = new Canvas();
  const y = 13 - bump;
  layer.ring(36, y, 6, RED.b, { width: 3 });
  layer.ring(36, y, 8, RED.l, { from: 0.5, to: 0.8 });
  layer.ribbon([[31, y - 5], [41, y + 5]], { width: () => 3, color: RED.l });
  layer.px(30, y - 4, RED.h);
  layer.px(31, y - 5, RED.h);
  layer.outline(INK);
  canvas.paste(layer);
}

function spark(canvas, x, y, age, side) {
  if (age < 0 || age > 3) return;
  const layer = new Canvas();
  for (const turn of [-0.14, 0, 0.14]) {
    const a = (side < 0 ? 0.5 : 0) * TAU + turn * TAU * side;
    const from = 1 + age * 2;
    const to = from + [3, 4, 2.5, 1][age];
    layer.line(x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to, y + Math.sin(a) * to, age < 2 ? "#fff3c0" : "#ffad45");
  }
  layer.outline("#7a300c");
  canvas.paste(layer);
}

export default {
  id: "disabled",
  label: "Desabilitado",
  frames: 24,
  still: 11,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Junta força devagar, abre, bate no limite da corrente e desaba.
    const open = curve([[0, 0], [0.12, -0.35], [0.38, 1], [0.44, 0.75], [0.52, 1], [0.68, 0], [1, 0]], phase);
    const jerk = frame >= 9 && frame < 15 ? [1, -1, 1, -1, 1, 0][frame - 9] : 0;
    barrier(canvas, (frame - 9 + frames) % frames);
    const body = new Canvas();
    gauntlet(body, open);
    const sag = lerp(3, 0, Math.max(0, open));
    chain(body, 6, 71, 66, 71, sag);
    canvas.paste(body, jerk, 0);
    const swing = curve([[0, 0], [0.38, 0], [0.45, 0.14], [0.55, -0.12], [0.66, 0.09], [0.76, -0.06], [0.87, 0.03], [1, 0]], phase);
    lock(canvas, 36 + jerk, 67 + Math.round(sag * 0.6), swing);
    forbidden(canvas, frame >= 9 && frame < 12 ? 2 : frame === 12 ? 1 : 0);
    spark(canvas, 8, 71, frame - 9, -1);
    spark(canvas, 64, 71, frame - 10, 1);
  },
};
