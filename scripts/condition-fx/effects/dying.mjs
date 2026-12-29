// Moribundo. Guia do Effekseer: 01_Pierre01/Flame (chama em camadas, cada uma com seu tempo, e fumaça que
// sobe).
// Uma vela grande quase apagando e a linha de batimento que falha: um pico forte, um fraco, quase nada.
import { Canvas, TAU, clamp, curve, emit, fade, lerp } from "../engine.mjs";

const INK = "#10090f";
const WAX = { h: "#fff6e0", l: "#e8d7b4", b: "#c2a883", s: "#846a55" };
const PULSE = { dim: "#7c1a30", base: "#e0304a", light: "#ff8a8c", white: "#fff1ee" };

const BASE = 72;
/** Traçado: [x, y]. O coração perde força da esquerda para a direita e vira linha reta. */
const TRACE = [[1, 0], [7, 0], [10, -3], [13, 0], [15, 3], [18, -17], [22, 9], [25, 0], [30, -3], [34, 0], [38, 1], [41, -8], [44, 4], [46, 0], [52, 0], [54, -3], [56, 1], [58, 0], [70, 0]];

function level(x) {
  const next = TRACE.findIndex(([at]) => at >= x);
  if (next <= 0) return BASE;
  const [[x0, y0], [x1, y1]] = [TRACE[next - 1], TRACE[next]];
  return BASE + lerp(y0, y1, (x - x0) / (x1 - x0));
}

/** A ponta varre a tela uma vez por ciclo; o rastro esfria atrás dela, como num monitor. */
function monitor(canvas, frame, frames) {
  const head = 1 + ((frame + 4) % frames) * (69 / frames);
  const layer = new Canvas();
  const points = TRACE.map(([x, y]) => [x, BASE + y]);
  // onde o coração já não responde, a linha falha em traços
  for (let i = 1; i < points.length; i++) if (points[i - 1][0] < 58) layer.line(...points[i - 1], ...points[i], PULSE.dim, 1, 2);
  for (let x = 60; x <= 68; x += 5) layer.line(x, BASE, x + 1, BASE, PULSE.dim, 1, 2);
  for (let x = 1; x <= 70; x += 0.25) {
    const behind = (head - x + 69) % 69;
    if (behind > 30 || (x > 58 && x % 5 >= 2.5)) continue;
    const color = behind < 4 ? PULSE.light : PULSE.base;
    const to = Math.min(70, x + 0.25);
    layer.line(x, level(x), to, level(to), color, 1, 2);
  }
  layer.outline(INK);
  canvas.paste(layer);
  const dot = new Canvas();
  dot.disc(head, level(head), 2.3, PULSE.light);
  dot.disc(head, level(head), 1, PULSE.white);
  dot.outline(INK);
  canvas.paste(dot);
}

/** Força da chama: dá um salto quando o coração bate e míngua na linha reta. */
const LIFE = [[0, 0.3], [0.08, 0.95], [0.25, 0.45], [0.36, 0.7], [0.52, 0.3], [0.62, 0.42], [0.74, 0.08], [0.86, 0.04], [1, 0.3]];

function candle(canvas, phase) {
  const life = curve(LIFE, phase);
  const wax = new Canvas();
  // poça de cera derretida
  wax.ellipse(36, 25, 12, 2.4, WAX.b);
  wax.ellipse(33, 24.5, 7, 1.3, WAX.l);
  for (let y = 13; y <= 24; y++) for (let x = 31; x <= 41; x++) {
    // topo gasto, mais baixo de um lado
    if (y < 13 + (x > 37 ? 3 : x > 34 ? 1 : 0)) continue;
    wax.px(x, y, x < 33 ? WAX.h : x < 36 ? WAX.l : x < 39 ? WAX.b : WAX.s);
  }
  // pingos escorridos
  for (const [x, top, long] of [[30, 14, 7], [42, 17, 5], [35, 14, 4]]) { wax.line(x, top, x, top + long, WAX.l); wax.disc(x, top + long, 1.1, WAX.h); }
  wax.line(36, 11, 36, 14, INK);
  wax.outline(INK);
  canvas.paste(wax);
  const flame = new Canvas();
  const tall = 2 + 9 * life;
  const lean = Math.sin(phase * TAU * 3) * (1 + 2 * (1 - life));
  const at = (k) => [36 + lean * k * k, 11 - tall * k];
  flame.ribbon([at(0), at(0.3), at(0.65), at(1)], { width: (t) => lerp(3.5 + 4.5 * life, 0.8, t), color: (t) => (t < 0.6 ? "#ffa62e" : "#f0601f") });
  if (life > 0.2) flame.ribbon([at(0), at(0.45)], { width: (t) => lerp(1 + 2.5 * life, 0.6, t), color: "#fff0a0" });
  // raiz azulada: a chama está por um fio
  flame.px(36, 11, "#6fa8ff");
  flame.px(35, 11, "#6fa8ff");
  flame.outline("#5a1a12");
  canvas.paste(flame);
  // faíscas de calor que só existem enquanto há vida
  if (life > 0.55) for (const [dx, dy] of [[-7, 6], [7, 6], [-6, 1], [6, 1]]) canvas.line(36 + dx, dy, 36 + dx + Math.sign(dx), dy - 1, "#ff9a2e", life);
}

/** Fio de fumaça, mais forte quando a chama quase morre. */
function smoke(canvas, frame, frames) {
  emit(canvas, {
    seed: 7, count: 12, life: 16, frame, frames,
    spawn: (random) => ({ x: 40, y: 10, vy: -0.6, vx: 0.2, wave: random() * 0.6 }),
    draw: (c, p) => {
      const x = p.x + Math.sin(p.age * 6 + p.wave + 2) * 5 * p.age;
      c.disc(x, p.y, 0.8 + 1.4 * p.age, "#9a93a6", fade(p.age, 0.25, 0.6) * (1 - curve(LIFE, (frame - p.age * 16) / frames) * 0.7));
    },
  });
}

/** Penumbra em volta do retrato: fecha quando a vida cai, com duas batidas fracas. */
function dusk(canvas, phase) {
  const beat = curve([[0, 0], [0.1, 1], [0.2, 0.2], [0.3, 0.55], [0.45, 0], [1, 0]], phase);
  const inner = 17 + 2 * curve(LIFE, phase);
  for (let y = 28; y <= 72; y++) for (let x = 14; x <= 58; x++) {
    const r = Math.hypot(x - 36, y - 50);
    if (r > 22 || r < inner) continue;
    canvas.px(x, y, "#2a0a1c", r > inner + 2 ? 0.5 : 0.25);
  }
  const layer = new Canvas();
  layer.ring(36, 50, 22, beat > 0.5 ? PULSE.base : PULSE.dim, { width: 2 });
  layer.outline(INK);
  canvas.paste(layer);
}

/** Cinzas frias que caem. */
function ash(canvas, frame, frames) {
  emit(canvas, {
    seed: 19, count: 8, life: 22, frame, frames,
    spawn: (random, index) => ({ x: (index % 2 ? 56 : 3) + random() * 13, y: 12 + random() * 30, vy: 0.35 + random() * 0.25, vx: (random() - 0.5) * 0.2 }),
    draw: (c, p) => { const a = clamp(fade(p.age)); c.px(p.x, p.y, "#b7aebd", a); c.px(p.x, p.y + 1, "#5d5566", a); },
  });
}

export default {
  id: "dying",
  label: "Moribundo",
  frames: 24,
  still: 14,
  severity: 5,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    dusk(canvas, phase);
    ash(canvas, frame, frames);
    candle(canvas, phase);
    smoke(canvas, frame, frames);
    monitor(canvas, frame, frames);
  },
};
