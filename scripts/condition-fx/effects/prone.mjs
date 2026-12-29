/**
 * Derrubado: um boneco escorrega, cai de costas, quica e fica no chão até se levantar.
 * Ideia do Effekseer (01_Pierre01/MonsterRoar): no impacto, rajada de partículas que nascem juntas,
 * saem rápido e freiam, crescem enquanto somem, com um anel de choque curto por cima.
 */
import { Canvas, clamp, curve, easeIn, easeInOut, easeOut, lerp, rng, TAU } from "../engine.mjs";

const FRAMES = 24;
const FLOOR = 23;
const INK = "#1c1210";

// Junta: cabeça, pescoço, quadril, joelho/pé da frente, joelho/pé de trás, cotovelo/mão da frente e de trás.
const P = (head, neck, hip, kf, ff, kb, fb, ef, hf, eb, hb) => [head, neck, hip, kf, ff, kb, fb, ef, hf, eb, hb];
const STAND = P([1, -18], [0, -13], [0, -8], [2, -5], [3, -1], [-2, -5], [-3, -1], [0, -10], [0, -6], [-3, -10], [-4, -7]);
const LEAN = P([3, -17], [2, -13], [-1, -8], [4, -6], [6, -2], [-2, -4], [-4, -1], [-2, -10], [-4, -7], [5, -11], [7, -9]);
const SLIP = P([-5, -17], [-3, -14], [0, -9], [5, -9], [10, -10], [1, -5], [4, -1], [2, -16], [6, -19], [-8, -13], [-10, -18]);
const AIR = P([-11, -13], [-7, -12], [0, -10], [4, -15], [8, -19], [6, -11], [11, -13], [-5, -17], [-1, -20], [-10, -16], [-12, -20]);
const HIT = P([-13, -3], [-8, -3], [1, -2], [7, -7], [13, -10], [9, -3], [15, -4], [-6, -9], [-4, -13], [-13, -8], [-16, -11]);
const BOUNCE = P([-13, -9], [-8, -7], [1, -5], [7, -11], [12, -14], [9, -6], [15, -8], [-5, -10], [-2, -13], [-12, -12], [-15, -15]);
const REST = P([-14, -4], [-9, -3], [1, -2], [7, -9], [11, -1], [10, -2], [17, -1], [-4, -5], [1, -3], [-14, -1], [-19, -1]);
const HEAVE = P([-14, -4], [-9, -4], [1, -2], [7, -10], [11, -1], [10, -2], [17, -1], [-4, -6], [0, -5], [-14, -1], [-19, -1]);
const SIT = P([-5, -14], [-4, -10], [-1, -2], [6, -9], [10, -1], [8, -3], [14, -1], [0, -6], [5, -6], [-8, -5], [-9, -1]);
const CROUCH = P([3, -14], [2, -10], [-2, -6], [4, -5], [3, -1], [0, -2], [-4, -1], [5, -7], [6, -4], [-3, -6], [-1, -3]);

// [quadro, pose, suavização do trecho que termina nele]
const KEYS = [
  [0, STAND], [2, STAND], [3, LEAN, easeInOut], [5, SLIP, easeIn], [7, AIR, easeOut], [8, HIT, easeIn],
  [10, BOUNCE, easeOut], [11, HIT, easeIn], [12, REST, easeOut], [15, HEAVE, easeInOut], [17, REST, easeInOut],
  [19, SIT, easeInOut], [21, CROUCH, easeInOut], [23, STAND, easeOut], [24, STAND],
];

function poseAt(frame) {
  const next = KEYS.findIndex(([at]) => at >= frame);
  if (KEYS[next][0] === frame) return KEYS[next][1];
  const [start, from] = KEYS[next - 1];
  const [end, to, ease = easeInOut] = KEYS[next];
  const t = ease((frame - start) / (end - start));
  return from.map((joint, index) => [lerp(joint[0], to[index][0], t), lerp(joint[1], to[index][1], t)]);
}

/** Cola uma camada com luz em cima, sombra embaixo e contorno próprio. */
function shaded(canvas, layer, [light, base, dark]) {
  const lit = new Canvas();
  for (let y = 0; y < layer.height; y++) for (let x = 0; x < layer.width; x++) {
    if (!layer.alphaAt(x, y)) continue;
    lit.px(x, y, !layer.alphaAt(x, y - 1) ? light : !layer.alphaAt(x, y + 1) || !layer.alphaAt(x + 1, y) ? dark : base);
  }
  lit.outline(INK);
  canvas.paste(lit);
}

const part = (canvas, tones, paint) => {
  const layer = new Canvas();
  paint(layer);
  shaded(canvas, layer, tones);
};

const SHIRT = ["#ffc48a", "#e0763c", "#99401f"];
const SHIRT_BACK = ["#c9703f", "#9c4a27", "#662a18"];
const PANTS = ["#9fb4d6", "#5c739f", "#364468"];
const PANTS_BACK = ["#67799f", "#445478", "#28324d"];
const SKIN = ["#ffe6c4", "#eeb98a", "#b9775a"];
const BOOT = ["#a8835c", "#6d4b32", "#432c1f"];
const HAIR = ["#8b5a37", "#5b3521", "#351d12"];

function figure(canvas, frame) {
  const pose = poseAt(frame).map(([x, y]) => [x + 36, y + FLOOR]);
  const [head, neck, hip, kf, ff, kb, fb, ef, hf, eb, hb] = pose;
  const shoulder = [lerp(neck[0], hip[0], 0.15), lerp(neck[1], hip[1], 0.15)];
  const limb = (points, width) => (layer) => layer.ribbon(points, { width: () => width, color: "#fff" });
  const boot = ([x, y]) => (layer) => layer.ellipse(x + 0.5, y, 2, 1.5, "#fff");
  const hand = ([x, y]) => (layer) => layer.disc(x, y, 1.2, "#fff");

  part(canvas, SHIRT_BACK, limb([shoulder, eb, hb], 2.6));
  part(canvas, SKIN, hand(hb));
  part(canvas, PANTS_BACK, limb([hip, kb, fb], 3));
  part(canvas, BOOT, boot(fb));
  part(canvas, SHIRT, limb([neck, hip], 6));
  part(canvas, PANTS, limb([hip, kf, ff], 3.2));
  part(canvas, BOOT, boot(ff));
  part(canvas, SKIN, (layer) => layer.disc(head[0], head[1], 4, "#fff"));
  // Cabelo na nuca: acompanha a inclinação do tronco.
  const length = Math.hypot(head[0] - neck[0], head[1] - neck[1]) || 1;
  const up = [(head[0] - neck[0]) / length, (head[1] - neck[1]) / length];
  const front = [-up[1], up[0]];
  const hair = new Canvas();
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
    const px = Math.round(head[0]) + x, py = Math.round(head[1]) + y;
    const dx = px - head[0], dy = py - head[1];
    if (Math.hypot(dx, dy) > 4.2) continue;
    const high = dx * up[0] + dy * up[1], fore = dx * front[0] + dy * front[1];
    if (high > 1.4 || (fore < -1.6 && high > -2)) hair.px(px, py, high > 2.6 && fore < 1 ? HAIR[0] : fore < -2 ? HAIR[2] : HAIR[1]);
  }
  canvas.paste(hair);
  // Olho: fechado em X enquanto está estatelado.
  const eye = [head[0] + front[0] * 2 + up[0] * -0.2, head[1] + front[1] * 2 + up[1] * -0.2].map(Math.round);
  if (frame >= 8 && frame <= 17) for (const [dx, dy] of [[-1, -1], [0, 0], [1, 1], [1, -1], [-1, 1]]) canvas.px(eye[0] + dx, eye[1] + dy, INK);
  else { canvas.px(eye[0], eye[1], INK); canvas.px(eye[0], eye[1] - 1, INK); }
  part(canvas, SHIRT, limb([shoulder, ef, hf], 2.6));
  part(canvas, SKIN, hand(hf));
}

function floor(canvas) {
  for (let x = 9; x <= 62; x++) {
    const end = x < 12 || x > 59;
    canvas.px(x, FLOOR + 1, "#d9cfbb", end ? 0.5 : 1);
    canvas.px(x, FLOOR + 2, x % 11 === 3 ? "#4a4038" : "#9a8c76", end ? 0.5 : 1);
    canvas.px(x, FLOOR + 3, INK, end ? 0.5 : 1);
    if (x % 9 === 5) { canvas.px(x, FLOOR + 4, "#6b5f50"); canvas.px(x - 1, FLOOR + 5, "#6b5f50", 0.75); }
  }
}

/** Seta gravada numa placa no pé do aro. */
const ARROW = [
  "..ooooooooo..",
  ".oHHHHHHHHHo.",
  "oHmmkkkkkmmso",
  "oHmmkiiikmmso",
  "oHmmkiiikmmso",
  "oHkkkiiikkkso",
  "oHmkiiiiikmso",
  ".omkkiiikkso.",
  "..osmkikmso..",
  "...ossksso...",
  "....ooooo....",
];
const PLATE = { o: INK, H: "#d8d2c4", m: "#948c80", s: "#5e574f", k: "#2e2724", i: "#f2e7c9" };

function rim(canvas) {
  const layer = new Canvas();
  for (let y = 24; y < 78; y++) for (let x = 8; x < 65; x++) {
    const d = Math.hypot(x - 36, y - 50);
    if (d < 21.5 || d > 24.5) continue;
    const light = (-(x - 36) - (y - 50) * 1.4) / (d * 1.72);
    const color = d > 23.6 ? (light > 0.3 ? "#b4aa9a" : "#6a6258") : d < 22.4 ? "#453d37" : light > 0.55 ? "#cfc8ba" : light > -0.3 ? "#948c80" : "#6a6258";
    layer.px(x, y, color);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function arrow(canvas, frame) {
  const jolt = frame === 8 ? 2 : frame === 9 || frame === 11 ? 1 : 0;
  const palette = frame >= 8 && frame <= 11 ? { ...PLATE, i: "#ffffff", k: "#1c1210" } : PLATE;
  canvas.sprite(ARROW, palette, 36, 74 + jolt);
}

/** Nuvem: bolhas com luz em cima e sombra embaixo, contorno só em volta do conjunto. */
function cloud(canvas, blobs, alpha) {
  const layer = new Canvas();
  for (const [x, y, r] of blobs) {
    if (r < 0.7) continue;
    layer.disc(x, y, r, "#a8957a");
    layer.disc(x - 0.3, y - 0.5, r * 0.82, "#d3c3a4");
    layer.disc(x - 0.8, y - 1.1, r * 0.4, "#f4ead3");
  }
  layer.outline("#4d3e30");
  canvas.paste(layer, 0, 0, alpha);
}

/** Rajada: nasce junta, sai rápida, freia, sobe um pouco e encolhe até sumir. */
function burst(canvas, { frame, born, life, x, y, reach, size, count, seed }) {
  const age = (frame - born) / life;
  if (age < 0 || age >= 1) return;
  const random = rng(seed);
  const blobs = [];
  for (let index = 0; index < count; index++) {
    const side = index % 2 ? 1 : -1;
    const speed = 0.35 + 0.65 * ((index >> 1) / Math.max(1, (count >> 1) - 1));
    const travel = easeOut(age) * reach * speed + 2;
    const rise = easeOut(age) * (1.5 + random() * 4) + (1 - speed) * 2;
    const radius = size * (0.7 + random() * 0.5) * curve([[0, 0.6], [0.2, 1], [0.55, 0.85], [1, 0.1]], Math.min(age, 0.999));
    blobs.push([x + side * travel, y - rise * 0.7, radius]);
  }
  cloud(canvas, blobs, age > 0.7 ? 0.5 : age > 0.55 ? 0.75 : 1);
}

function draw(canvas, frame) {
  rim(canvas);
  // Poeira na base do aro: grande no baque, menor no quique, resto assentando.
  burst(canvas, { frame, born: 8, life: 10, x: 36, y: 76, reach: 26, size: 3.7, count: 8, seed: 3 });
  burst(canvas, { frame, born: 11, life: 8, x: 36, y: 77, reach: 16, size: 2.3, count: 4, seed: 9 });
  arrow(canvas, frame);
  floor(canvas);

  // Riscos de movimento atrás do escorregão.
  if (frame >= 5 && frame <= 7) {
    const fadeOut = frame === 7 ? 0.5 : 1;
    for (const [x0, y0, x1, y1] of [[44, 18, 50, 20], [46, 12, 52, 12], [42, 22, 49, 23]]) {
      canvas.line(x0, y0 + 1, x1, y1 + 1, INK, fadeOut);
      canvas.line(x0, y0, x1, y1, "#f4ead3", fadeOut);
    }
  }

  figure(canvas, frame);
  burst(canvas, { frame, born: 8, life: 7, x: 33, y: FLOOR, reach: 21, size: 3, count: 4, seed: 17 });

  // Estalo do impacto: traços que se abrem e somem (o anel de choque curto).
  if (frame >= 8 && frame <= 10) {
    const grow = (frame - 8) * 3;
    for (const turn of [0.54, 0.62, 0.72, 0.83, 0.96]) {
      const from = 13 + grow, to = from + 5 - (frame - 8) * 1.5;
      const at = (r) => [31 + Math.cos(turn * TAU) * r * 1.3, FLOOR - 3 + Math.sin(turn * TAU) * r * 0.9];
      const [a, b] = [at(from), at(to)];
      canvas.line(a[0] + 1, a[1] + 1, b[0] + 1, b[1] + 1, INK);
      canvas.line(...a, ...b, "#fff6d6");
    }
  }
}

export default { id: "prone", label: "Derrubado", frames: FRAMES, still: 14, severity: 2, draw: (canvas, frame) => draw(canvas, clamp(frame, 0, FRAMES - 1)) };
