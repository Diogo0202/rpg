/**
 * Imobilizado: correntes cruzam o aro pelas bordas, esticam de um tranco e afrouxam; o cadeado chacoalha.
 * Ideia do Effekseer (01_AndrewFM01/magic_circle): camadas concêntricas ao alvo, simétricas, que o cercam
 * sem cobrir o centro, cada uma com seu ritmo (aqui: correntes, cadeado e faíscas).
 */
import { Canvas, curve, lerp, TAU } from "../engine.mjs";

const FRAMES = 24;
const INK = "#15131a";

// 0 = frouxa, 1 = esticada: recua, dá o tranco, segura tremendo e solta.
const TENSION = [[0, 0.15], [0.17, 0], [0.29, 1.08], [0.36, 0.94], [0.42, 1], [0.6, 1], [0.82, 0.05], [1, 0.15]];

const STEEL = { glint: "#ffffff", light: "#c9d3e0", base: "#8591a6", dark: "#4d5569" };

/** Um elo orientado pelo ângulo. De frente é um aro alongado com furo; de perfil, uma barra. */
function link(canvas, cx, cy, angle, flat) {
  const layer = new Canvas();
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  // Normal voltada para a luz (cima).
  let [nx, ny] = [-uy, ux];
  if (ny > 0) [nx, ny] = [-nx, -ny];
  for (let y = Math.floor(cy - 6); y <= cy + 6; y++) for (let x = Math.floor(cx - 6); x <= cx + 6; x++) {
    const u = (x - cx) * ux + (y - cy) * uy;
    const v = (x - cx) * nx + (y - cy) * ny;
    if (flat) {
      const d = Math.hypot(Math.max(Math.abs(u) - 2.2, 0), v);
      if (d > 3.4 || d < 1.6) continue;
      const color = v > 1.9 ? STEEL.light : v > 0 ? STEEL.base : v > -1.9 ? STEEL.dark : STEEL.base;
      layer.px(x, y, color);
    } else {
      const d = Math.hypot(Math.max(Math.abs(u) - 3, 0), v);
      if (d > 1.15) continue;
      layer.px(x, y, v > 0.3 ? STEEL.glint : v > -0.5 ? STEEL.light : STEEL.dark);
    }
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Corrente entre dois pontos; `sag` curva o meio para fora do retrato. */
function chain(canvas, [x0, y0], [x1, y1], sag, shake) {
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const out = Math.hypot(mx - 36, my - 50);
  const [ox, oy] = [(mx - 36) / out, (my - 50) / out];
  const at = (t) => {
    const bend = Math.sin(t * Math.PI) * (sag + shake);
    return [lerp(x0, x1, t) + ox * bend, lerp(y0, y1, t) + oy * bend];
  };
  const count = Math.round(Math.hypot(x1 - x0, y1 - y0) / 8.2);
  const places = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const [a, b] = [at(Math.max(0, t - 0.02)), at(Math.min(1, t + 0.02))];
    return { p: at(t), angle: Math.atan2(b[1] - a[1], b[0] - a[0]), flat: i % 2 === 0 };
  });
  // De perfil por cima dos de frente: é o que entrelaça.
  for (const flat of [true, false]) for (const item of places) if (item.flat === flat) link(canvas, ...item.p, item.angle, flat);
}

function rim(canvas) {
  const layer = new Canvas();
  for (let y = 24; y < 77; y++) for (let x = 10; x < 63; x++) {
    const d = Math.hypot(x - 36, y - 50);
    if (d < 21.6 || d > 23) continue;
    const light = (-(x - 36) - (y - 50)) / (d * 1.42);
    layer.px(x, y, light > 0.5 ? "#6b7285" : light > -0.4 ? "#474d5e" : "#2c303d");
  }
  layer.outline(INK);
  canvas.paste(layer);
}

const LOCK = [
  "......oooooo......",
  ".....oLLLLLBo.....",
  "....oLWBBBBBDo....",
  "...oLWBooooLBDo...",
  "...oLBo....oBDo...",
  "...oLBo....oBDo...",
  "...oLBo....oBDo...",
  ".ooooooooooooooo..",
  "oHHHHHHHHHHHHHHgo.",
  "oHgggggggggggggro.",
  "oHgrgggkkkgggrgro.",
  "oHggggkkkkkggggro.",
  "oHggggkkkkkggggro.",
  "oHgggggkkkgggggro.",
  "oHgggggkkkgggggro.",
  "oHgrggkkkkkggrgro.",
  "ogrrrrrrrrrrrrrro.",
  ".oooooooooooooooo.",
];
const BRASS = { o: INK, W: "#ffffff", L: "#d4deea", B: "#8d99ae", D: "#535b70", H: "#ffe79a", g: "#dba63c", r: "#8f5f22", k: "#241708" };

/** Cadeado pendurado pelo topo: balança deslizando linhas inteiras, sem quebrar o desenho. */
function padlock(canvas, px, py, swing) {
  LOCK.forEach((row, v) => {
    const shift = Math.round(v * swing);
    [...row].forEach((letter, u) => { if (BRASS[letter]) canvas.px(px - 8 + u + shift, py + v, BRASS[letter]); });
  });
}

/** Faísca: estrela curta que abre, anda para fora e encurta. */
function spark(canvas, x, y, age, spin) {
  if (age < 0 || age > 3) return;
  const layer = new Canvas();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4 + spin) * TAU;
    const from = 1 + age * 1.8;
    const to = from + [3, 3.5, 2.5, 1][age];
    layer.line(x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to, y + Math.sin(a) * to, age < 2 ? "#fff7c8" : "#ffc24d");
  }
  if (age === 0) layer.disc(x, y, 1.6, "#ffffff");
  layer.outline("#8a3b0c");
  canvas.paste(layer);
}

function draw(canvas, frame) {
  const tension = curve(TENSION, frame / FRAMES);
  const sag = 4.2 * (1 - tension);
  // Vibração amortecida logo depois do tranco.
  const hit = frame - 7;
  const shake = hit >= 0 && hit < 7 ? [1.3, -1, 0.8, -0.6, 0.4, -0.3, 0.2][hit] : 0;

  rim(canvas);
  // Fio de baixo (V) e de cima (até o cadeado); as pontas passam umas das outras nos cruzamentos.
  chain(canvas, [7, 46], [38, 77], sag, shake);
  chain(canvas, [65, 46], [34, 77], sag, -shake);
  chain(canvas, [7, 54], [32, 23], sag, -shake);
  chain(canvas, [65, 54], [40, 23], sag, shake);

  // O cadeado balança e sobe 1-2 px quando as correntes puxam.
  const swing = curve([[0, 0], [0.17, -0.05], [0.29, 0], [0.34, 0.17], [0.43, -0.14], [0.52, 0.11], [0.61, -0.08], [0.7, 0.05], [0.82, -0.02], [1, 0]], frame / FRAMES);
  padlock(canvas, 36, Math.round(4 + 2 * (tension - 0.5)), swing);

  spark(canvas, 10, 50, frame - 7, 0.08);
  spark(canvas, 62, 50, frame - 8, 0.17);
  spark(canvas, 36, 75, frame - 9, 0.12);
  spark(canvas, 22, 27, frame - 13, 0.02);
  spark(canvas, 50, 27, frame - 14, 0.1);
}

export default { id: "restrained", label: "Imobilizado", frames: FRAMES, still: 11, severity: 3, draw };
