// Morto. Guia: 01_AndrewFM01/boss_death (coisas que sobem acelerando e esmaecem, e
// cinzas lentas). Caveira com ossos cruzados, véu cinza, almas subindo e uma vela que se apaga.
import { Canvas, FRAME, TAU, curve, emit, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#0e0d12";
const BONE = { h: "#fbf6e4", l: "#e3d9bd", b: "#b9ad93", s: "#7f7566", d: "#17131a" };
const ASH = { dark: "#24232b", shade: "#45434f", base: "#6c6a77", light: "#a3a2ae", pale: "#d9dbe4" };

const SKULL = [
  ".....hhhhh.....",
  "...hhhhhlllb...",
  "..hhhlllllllb..",
  ".hhlllllllllbb.",
  ".hlllllllllllb.",
  ".lddddlllddddb.",
  ".ldddddlddddds.",
  ".ldddddldddddb.",
  ".llddlldllddbs.",
  "..blllddllbbs..",
  "...sbllllbss...",
  "...hdldldlds...",
  "...ldldldbds...",
  "....bbbbbss....",
];

function bone(layer, x0, y0, x1, y1) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const [ux, uy] = [(x1 - x0) / length, (y1 - y0) / length];
  const [nx, ny] = [-uy, ux];
  layer.ribbon([[x0, y0], [x1, y1]], { width: () => 3.4, color: BONE.b });
  layer.line(x0, y0 - 1, x1, y1 - 1, BONE.l);
  for (const [x, y] of [[x0, y0], [x1, y1]]) for (const side of [-1, 1]) {
    const [kx, ky] = [x + nx * side * 2, y + ny * side * 2];
    layer.disc(kx, ky, 2.2, BONE.b);
    layer.disc(kx - 0.5, ky - 0.5, 1.4, BONE.l);
    layer.px(kx - 1, ky - 1, BONE.h);
  }
}

function emblem(canvas, phase) {
  const dy = Math.round(curve([[0, 0], [0.25, -1], [0.45, -1], [0.75, 1], [0.9, 1], [1, 0]], phase));
  const cross = new Canvas();
  bone(cross, 23, 6 + dy, 49, 22 + dy);
  bone(cross, 49, 6 + dy, 23, 22 + dy);
  cross.outline(INK);
  canvas.paste(cross);
  const head = new Canvas();
  head.sprite(SKULL, BONE, 36, 13 + dy);
  head.outline(INK);
  head.outline(INK, 0.5);
  canvas.paste(head);
}

/** Véu de luto: desce cinza sobre o retrato, mais denso em cima, com dobras que balançam devagar. */
function veil(canvas, phase) {
  for (let y = CY - 21; y <= CY + 21; y++) for (let x = CX - 21; x <= CX + 21; x++) {
    const r = Math.hypot(x - CX, y - CY);
    if (r > 21.5) continue;
    const sway = Math.sin(phase * TAU + y * 0.12) * 1.5;
    const fold = Math.cos(((x - CX + sway) * TAU) / 12);
    const hem = CY - 13 + Math.abs(Math.sin(((x + sway) * Math.PI) / 12)) * 4;
    // O pano cai no alto; no rosto sobra só uma névoa cinza que deixa as feições.
    if (y < hem) canvas.px(x, y, fold > 0.55 ? ASH.light : fold < -0.5 ? ASH.dark : ASH.shade, 0.75);
    else if (y < hem + 1.5) canvas.px(x, y, ASH.pale, 0.75);
    else canvas.px(x, y, r > 16 || fold < -0.7 ? ASH.shade : ASH.base, r > 16 ? 0.5 : 0.25);
  }
}

function aro(canvas, phase) {
  const layer = new Canvas();
  layer.ring(CX, CY, 22, ASH.base, { width: 2, alpha: 1 });
  layer.ring(CX, CY, 22, ASH.light, { from: 0.5, to: 0.78 });
  layer.ring(CX, CY, 23, ASH.shade, { from: 0.0, to: 0.3 });
  layer.outline(INK);
  canvas.paste(layer);
  // Fita de luto presa no aro.
  const bow = new Canvas();
  bow.sprite([
    "....llll....",
    "..llbbbbbb..",
    ".llbsssssbb.",
    ".lbs....sbb.",
    ".lbs....sbb.",
    ".llbs..sbbs.",
    "..lbbssbbs..",
    "...lbbbbs...",
    "....lbbs....",
    "...sbbbbl...",
    "..lbbsslbb..",
    ".lbbs..slbb.",
    "lbbs....slbb",
    "lbs......sbb",
    ".s........s.",
  ], { l: ASH.base, b: "#2a2733", s: "#17151d" }, 15, 66);
  bow.outline(INK);
  bow.outline(ASH.pale, 0.75);
  canvas.paste(bow);
}

/** Almas: cabeça pálida de olhos vazios e cauda ondulante; sobem pelos lados, acelerando, e se desfazem. */
function souls(canvas, frame, frames) {
  const lanes = [[7, 56, -1], [63, 48, 1]];
  lanes.forEach(([x0, y0, side], index) => {
    const age = ((((frame / frames) + index * 0.5) % 1) + 1) % 1;
    const rise = 38 * (0.45 * age + 0.55 * age * age);
    const alpha = curve([[0, 0], [0.15, 1], [0.6, 1], [0.9, 0.25], [1, 0]], age);
    if (alpha <= 0.02) return;
    const sway = (a) => Math.sin(a * TAU * 1.5 + index * 2) * 2.5 * side;
    const x = x0 + sway(age);
    const y = y0 - rise;
    const layer = new Canvas();
    const tail = Array.from({ length: 8 }, (_, k) => [x0 + sway(age - k * 0.045) - (k > 4 ? side : 0), y + k * 2]);
    layer.ribbon(tail, { width: (t) => lerp(6, 1, t), color: (t) => (t < 0.45 ? ASH.pale : t < 0.75 ? ASH.light : ASH.base) });
    layer.disc(x, y, 3.8, ASH.light);
    layer.disc(x - 0.5, y - 0.5, 3, ASH.pale);
    layer.px(x - 2, y - 2, "#ffffff");
    // Órbitas caídas e boca aberta num lamento.
    for (const eye of [-2, 1]) { layer.px(x + eye, y - 1, INK); layer.px(x + eye + (eye < 0 ? -1 : 1), y, INK); layer.px(x + eye, y, INK); }
    for (let row = 2; row <= 3; row++) layer.px(x, y + row, ASH.dark);
    layer.outline(INK, 0.75);
    canvas.paste(layer, 0, 0, alpha);
  });
}

/** Vela: queima, a chama encolhe e morre, a fumaça sobe e o pavio reacende para fechar a volta. */
function candle(canvas, phase) {
  const x = 55;
  const wax = new Canvas();
  wax.sprite([
    "lhhlbs",
    "lhlbbs",
    ".hlbbs",
    "lhlbbs",
    "lhlbbs",
    "lhlbbs",
    "lllbss",
  ], BONE, x, 77);
  wax.sprite(["bllllbbs", "sbbbbsss"], { l: ASH.light, b: ASH.base, s: ASH.shade }, x, 82);
  wax.line(x, 72, x, 73, INK);
  wax.outline(INK);
  canvas.paste(wax);
  const size = curve([[0, 1], [0.12, 0.85], [0.24, 1], [0.4, 0.6], [0.5, 0], [0.82, 0], [0.92, 0.45], [1, 1]], phase);
  if (size > 0.1) {
    const flame = new Canvas();
    const h = 8 * size;
    const lean = Math.round(Math.sin(phase * TAU * 3));
    flame.ribbon([[x, 71], [x, 71 - h * 0.45], [x + lean, 71 - h]], { width: (t) => lerp(4.4 * size + 0.6, 0.6, t), color: (t) => (t < 0.55 ? "#ffc84a" : "#e8742a") });
    if (size > 0.4) { flame.px(x, 70, "#fff6c8"); flame.px(x, 69, "#fff6c8"); }
    flame.outline(INK, 0.75);
    canvas.paste(flame);
  } else if (phase > 0.45 && phase < 0.62) canvas.px(x, 71, "#e8742a");
  // Fio de fumaça enquanto apagada.
  const smoke = (phase - 0.48) / 0.42;
  if (smoke > 0 && smoke < 1) {
    const top = 70 - 17 * smoke;
    const bottom = 70 - 17 * Math.max(0, smoke - 0.55) * 1.6;
    const points = Array.from({ length: 10 }, (_, k) => {
      const y = lerp(bottom, top, k / 9);
      return [x + Math.sin((70 - y) * 0.42 - smoke * 4) * (70 - y) * 0.16, y];
    });
    const layer = new Canvas();
    layer.ribbon(points, { width: (t) => lerp(1.6, 3.4, t), color: (t) => (t < 0.6 ? ASH.pale : ASH.light) });
    layer.outline(ASH.dark, 0.75);
    canvas.paste(layer, 0, 0, smoke < 0.6 ? 1 : 0.5);
  }
}

function embers(canvas, frame, frames) {
  emit(canvas, {
    seed: 13, count: 10, life: 22, frame, frames,
    spawn: (random, index) => ({ x: (index % 2 ? 52 : 4) + random() * 15, y: 48 + random() * 26, vx: (random() - 0.5) * 0.12, vy: -0.25 - random() * 0.2, ay: -0.012 }),
    draw: (target, p) => {
      const alpha = p.age < 0.2 ? 0.5 : p.age < 0.6 ? 1 : 0.4;
      target.px(p.x, p.y, ASH.light, alpha);
      target.px(p.x, p.y + 1, ASH.shade, alpha);
    },
  });
}

export default {
  id: "dead",
  label: "Morto",
  frames: 24,
  still: 5,
  severity: 5,
  coversPortrait: true,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    veil(canvas, phase);
    aro(canvas, phase);
    embers(canvas, frame, frames);
    emblem(canvas, phase);
    candle(canvas, phase);
    souls(canvas, frame, frames);
  },
};
