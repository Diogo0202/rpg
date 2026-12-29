// Enfraquecido: setas pesadas descem dos dois lados e a energia escorre num fio até uma poça.
// Do PowerUp (Effekseer) veio a coluna de formas repetidas em fila com riscos de movimento, aqui invertida:
// tudo desce, em vez de subir.
import { Canvas, TAU, clamp, emit, fade, lerp, pulse } from "../engine.mjs";

const INK = "#1a1030";
const VIOLET = { h: "#efe0ff", l: "#bb8cf0", b: "#8a55cc", d: "#553088" };
const SAP = { h: "#f0ffff", l: "#8ff0ea", b: "#35b4c4", d: "#1c6a88" };

/** Seta para baixo: haste curta e ponta larga. */
const ARROW = [
  "...hhhhhhh...",
  "...hllllbd...",
  "...hllllbd...",
  "...hllllbd...",
  "...hllllbd...",
  "...hlllbbd...",
  "hhhhlllbbdddd",
  "hllllllbbbbbd",
  ".hllllbbbbbd.",
  "..hllbbbbbd..",
  "...hlbbbbd...",
  "....hbbbd....",
  ".....bbd.....",
  "......d......",
];

function arrow(canvas, x, phase) {
  const t = ((phase % 1) + 1) % 1;
  // Cai acelerando e se achata ao sumir embaixo.
  const y = lerp(19, 64, t * t * 0.7 + t * 0.3);
  const layer = new Canvas();
  layer.sprite(ARROW, VIOLET, x, y);
  layer.outline(INK);
  const alpha = fade(t, 0.16, 0.24);
  canvas.paste(layer, 0, 0, alpha);
  // Riscos de arrasto acima.
  for (const [dx, long] of [[-3, 5], [0, 8], [3, 4]]) {
    const top = y - 9 - long * t;
    canvas.line(x + dx, top, x + dx, y - 9, VIOLET.l, alpha * 0.5);
  }
}

/** Fio que escapa de uma fenda do aro, ondula, afina e cai na poça. */
function thread(canvas, frame, frames) {
  const phase = frame / frames;
  const layer = new Canvas();
  const points = Array.from({ length: 34 }, (_, i) => {
    const t = i / 33;
    const x = lerp(52, 36, t * t * (3 - 2 * t)) + Math.sin(t * 9 - phase * TAU * 2) * 1.5 * Math.sin(Math.PI * t);
    return [x, lerp(64, 78, t)];
  });
  // Contas de luz correm para baixo dentro do fio.
  const bead = (t) => pulse(t * 2.5 - phase * 3);
  layer.ribbon(points, { width: (t) => lerp(2.6, 1.4, t) + 1.4 * Math.pow(bead(t), 4), color: (t) => (bead(t) > 0.8 ? SAP.h : bead(t) > 0.4 ? SAP.l : SAP.b) });
  // A fenda por onde vaza.
  layer.line(49, 60, 52, 64, SAP.h);
  layer.line(52, 64, 57, 62, SAP.l);
  layer.line(52, 64, 54, 69, SAP.l);
  layer.outline("#0e3248");
  canvas.paste(layer);
}

const DROP = ["..h..", "..l..", ".hlb.", "hhlbb", "hllbd", ".bbd."];

function puddle(canvas, frame, frames) {
  const phase = frame / frames;
  const layer = new Canvas();
  const swell = pulse(phase * 2);
  layer.ellipse(36, 80, 11 + swell, 2.6, SAP.b);
  layer.ellipse(36, 79.4, 8 + swell, 1.4, SAP.l);
  layer.line(30, 79, 33, 79, SAP.h);
  layer.outline("#0e3248");
  canvas.paste(layer);
  // Gota que se forma, estica e cai a cada meia volta.
  const half = (frame % 12) / 12;
  const drop = new Canvas();
  drop.sprite(DROP, SAP, 36, half < 0.55 ? 71 : lerp(71, 78, ((half - 0.55) / 0.45) ** 2));
  drop.outline("#0e3248");
  canvas.paste(drop, 0, 0, clamp(half * 4));
  if (half < 0.3) canvas.ring(36, 80, 8 + half * 24, SAP.l, { flatten: 0.25, alpha: 1 - half / 0.3 });
}

/** Faíscas de vigor que escapam do aro e caem. */
function motes(canvas, frame, frames) {
  emit(canvas, {
    seed: 17, count: 8, life: 16, frame, frames,
    spawn: (random, index) => ({ x: 36 + (index % 2 ? 1 : -1) * (14 + random() * 8), y: 62 + random() * 6, vx: (random() - 0.5) * 0.3, vy: 0.2, ay: 0.06 }),
    draw: (c, p) => {
      c.px(p.x, p.y, SAP.h, fade(p.age, 0.1, 0.4));
      c.px(p.x, p.y - 1, SAP.b, fade(p.age, 0.1, 0.4));
    },
  });
}

/** Aro que perde cor: em cima apagado, embaixo ainda escorre verde. */
function rim(canvas) {
  const layer = new Canvas();
  layer.ring(36, 50, 22, "#5c5370", { width: 2, from: 0.56, to: 0.94 });
  layer.ring(36, 50, 22, SAP.d, { width: 2, from: 0.06, to: 0.44 });
  layer.ring(36, 50, 23, SAP.b, { from: 0.15, to: 0.35 });
  layer.outline(INK);
  canvas.paste(layer);
}

export default {
  id: "weakened",
  label: "Enfraquecido",
  frames: 24,
  still: 9,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    rim(canvas);
    puddle(canvas, frame, frames);
    thread(canvas, frame, frames);
    motes(canvas, frame, frames);
    // Duas setas por lado, meia volta de defasagem; os lados não caem juntos.
    for (const [x, offset] of [[9, 0.15], [63, 0.4]]) for (const half of [0, 0.5]) arrow(canvas, x, phase + offset + half);
  },
};
