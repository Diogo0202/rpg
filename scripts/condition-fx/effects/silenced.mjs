/**
 * Silenciado: balão de fala cujas reticências tentam surgir e são cortadas por um X; boca costurada
 * selando a base do aro; notas que sobem, ficam cinza e viram pó.
 * Guia: MagicDark do Effekseer. Dele vêm o círculo mágico que gira devagar sob o alvo (aqui, o arco de
 * runas), as fagulhas escuras emitidas em fila com vida longa e a névoa que envolve e se desfaz.
 */
import { Canvas, TAU, clamp, curve, emit, mix } from "../engine.mjs";

const INK = "#120a1a";
const CX = 36;

function balloon(canvas, x, y) {
  const rows = [8, 11, 13, 14, 15, 16, 16, 16, 16, 16, 16, 15, 14, 13, 11, 8];
  rows.forEach((half, line) => {
    const py = y - 8 + line;
    for (let dx = -half; dx < half; dx++) {
      const edgeShade = dx >= half - 2 || line >= 13;
      const color = line >= 14 ? "#8d80ab" : edgeShade ? "#b9aed1" : line <= 1 || (dx <= -half + 2 && line < 9) ? "#ffffff" : "#e9e3f4";
      canvas.px(x + dx, py, color);
    }
  });
  [[-8, 5], [-8, 4], [-9, 3], [-10, 2], [-11, 1]].forEach(([from, size], line) => {
    for (let dx = 0; dx < size; dx++) canvas.px(x + from + dx, y + 8 + line, dx === size - 1 ? "#8d80ab" : "#b9aed1");
  });
}

function dot(canvas, x, y, size) {
  if (size === 1) { canvas.px(x, y, "#4a3a6b"); canvas.px(x + 1, y, "#4a3a6b"); return; }
  canvas.sprite([".bbb.", "bllbb", "blbbd", "bbbdd", ".ddd."], { b: "#4a3a6b", l: "#a996d6", d: "#21153a" }, x + 1, y);
}

/** X de lacre, em três tons, do tamanho dado (meia diagonal). */
function cross(canvas, x, y, half) {
  const layer = new Canvas();
  for (const side of [1, -1]) for (let step = -half; step <= half; step++) {
    const px = x + step;
    const py = y + step * side * 0.75;
    layer.px(px, py - 1, "#ff8fb4");
    layer.px(px, py, "#d92b6a");
    layer.px(px + 1, py, "#d92b6a");
    layer.px(px, py + 1, "#7d1248");
    layer.px(px + 1, py + 1, "#7d1248");
  }
  layer.outline(INK);
  canvas.paste(layer);
}

const NOTES = [
  ["...nn..", "...nnn.", "...n.nn", "...n..n", ".nnn...", "nnnn...", ".nn...."],
  ["..nnnnnn", "..nnnnnn", "..n....n", "..n....n", ".nn...nn", "nnn..nnn", "nn...nn."],
];

/** Notas que escapam pelos lados, sobem, perdem a cor e viram pó. */
function notes(canvas, frame, frames) {
  for (const side of [-1, 1]) emit(canvas, {
    seed: side < 0 ? 3 : 8, count: 2, life: 12, frames,
    frame: frame + (side < 0 ? 0 : 6),
    spawn: (random) => ({ x: CX + side * (26 + random() * 2), y: 61 + random() * 2, vy: -2.6, ay: 0.11, sway: random() }),
    draw: (target, p) => {
      const layer = new Canvas();
      const grey = clamp((p.age - 0.3) / 0.35);
      const x = p.x + Math.round(Math.sin((p.age + p.sway) * TAU) * 1.5);
      const color = mix("#d9a6ff", "#77757f", grey);
      if (p.age < 0.75) {
        layer.sprite(NOTES[side < 0 ? p.index % 2 : (p.index + 1) % 2], { n: color }, x, p.y);
        layer.outline(INK);
        target.paste(layer);
      } else {
        const spread = (p.age - 0.75) * 16;
        for (const [dx, dy] of [[-1, -1], [1, -2], [-2, 1], [2, 1], [0, 2]]) layer.px(x + dx * (1 + spread * 0.5), p.y + dy * (1 + spread * 0.4), "#9a98a3");
        layer.outline(INK, 0.5);
        target.paste(layer, 0, 0, p.age > 0.85 ? 0.5 : 1);
      }
    },
  });
}

/** Arco de runas na parte baixa do aro, com um brilho que percorre as marcas. */
function runes(canvas, phase, flare) {
  const layer = new Canvas();
  layer.ring(CX, 50, 21, "#3b1f5e", { from: 0.06, to: 0.44 });
  layer.ring(CX, 50, 22, flare ? "#c98cff" : "#7a46b8", { from: 0.05, to: 0.45 });
  layer.ring(CX, 50, 23, "#3b1f5e", { from: 0.06, to: 0.44 });
  for (let index = 0; index < 8; index++) {
    const at = 0.06 + ((index / 8 + phase / 4) % 1) * 0.38;
    const angle = at * TAU;
    const x = CX + Math.cos(angle) * 22;
    const y = 50 + Math.sin(angle) * 22;
    layer.px(x, y, "#f3ddff");
    if (index % 2) layer.px(x + Math.cos(angle), y + Math.sin(angle), "#f3ddff");
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Névoa escura que lambe a base e sobe um pouco. */
function mist(canvas, frame, frames) {
  emit(canvas, {
    seed: 41, count: 12, life: 12, frames, frame,
    spawn: (random, index) => {
      const side = index % 2 ? 1 : -1;
      return { x: CX + side * (10 + random() * 14), y: 74 + random() * 5, vx: side * 0.3, vy: -0.35 - random() * 0.3, r: 1.4 + random() * 1.4 };
    },
    draw: (target, p) => {
      const radius = p.r * (1 - p.age * 0.5);
      const alpha = p.age < 0.6 ? 0.75 : 0.35;
      target.disc(p.x, p.y, radius, "#4d2a74", alpha);
      target.px(p.x - 1, p.y - 1, "#8a5cc0", alpha);
    },
  });
}

const LIPS = [
  "......hhhh....hhhh......",
  "....hhuuuuhhhhuuuuhh....",
  "..hhuuuuuuuuuuuuuuuuhh..",
  "kkuuuuukkkkkkkkkkuuuuukk",
  "..kkkkkllllllllllkkkkk..",
  "...mllllhhhhhhllllllm...",
  ".....mmllllllllllmm.....",
  ".......mmmmmmmmmm.......",
];
const LIP = { h: "#ffc0c0", u: "#d9657c", k: "#2a0814", l: "#e8808e", m: "#96395a" };

/** Selo: boca costurada num medalhão sobre a base do aro. */
function seal(canvas, y, tight) {
  const layer = new Canvas();
  const rows = [10, 13, 15, 16, 17, 17, 17, 17, 17, 16, 15, 13, 10];
  rows.forEach((half, line) => {
    for (let dx = -half; dx < half; dx++) {
      const rim = line === 0 || line === 12 || dx < -half + 2 || dx >= half - 2;
      const color = rim ? (line < 6 ? "#b98ae8" : "#6d3fa6") : line < 6 ? "#2b1a47" : "#1f1235";
      layer.px(CX + dx, y - 6 + line, color);
    }
  });
  layer.sprite(LIPS, LIP, CX, y);
  // Três pontos de linha crua atravessando os lábios; repuxam quando o X bate.
  const reach = tight ? 5 : 4;
  for (const dx of [-7, 0, 7]) {
    for (let step = -reach; step <= reach; step++) {
      const x = CX + dx - 1 + (step > 1 ? 1 : step < -1 ? -1 : 0);
      layer.px(x, y + step, step < 0 ? "#fff8dc" : "#ecd08a");
      layer.px(x + 1, y + step, "#4a2a18");
    }
    for (const end of [-reach, reach]) {
      const x = CX + dx - 1 + Math.sign(end);
      layer.px(x - 1, y + end, "#ecd08a");
      layer.px(x + 1, y + end, "#ecd08a");
    }
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function draw(canvas, frame, frames) {
  const phase = frame / frames;
  const slam = frame >= 12 && frame < 21;
  mist(canvas, frame, frames);
  runes(canvas, phase, frame >= 12 && frame < 15);
  notes(canvas, frame, frames);
  seal(canvas, 73, frame >= 12 && frame < 16);

  const top = new Canvas();
  const bob = Math.round(curve([[0, 0], [0.4, -1], [0.5, 1], [0.58, -1], [0.66, 0], [1, 0]], phase));
  const shake = frame === 13 ? 1 : frame === 14 ? -1 : 0;
  const x = CX + shake;
  const y = 13 + bob;
  balloon(top, x, y);
  // Reticências: cada ponto brota pequeno e cresce; o X corta a frase.
  [[-9, 1], [-1, 4], [7, 7]].forEach(([dx, born]) => {
    if (frame < born || frame >= 21) return;
    const size = frame === born ? 1 : 2;
    const lift = frame === born + 1 ? -1 : 0;
    dot(top, x + dx, y + lift, size);
  });
  top.outline(INK);
  canvas.paste(top);

  if (frame === 10 || frame === 11) cross(canvas, x, y - (frame === 10 ? 1 : 0), frame === 10 ? 3 : 5);
  if (slam) cross(canvas, x, y, frame === 12 ? 10 : 7);
  if (frame === 21) cross(canvas, x, y, 5);
  if (frame === 22) cross(canvas, x, y, 2);
  // Lascas dos pontos cortados.
  if (frame >= 12 && frame < 18) {
    const time = frame - 11;
    const shards = new Canvas();
    for (const [dx, vx, vy] of [[-7, -2.2, -0.6], [-7, -1.4, 0.7], [0, -0.4, 1.6], [1, 0.6, -1.4], [6, 1.6, 0.8], [6, 2.2, -0.5]]) {
      const px = x + dx + vx * time;
      const py = y + vy * time + 0.2 * time * time;
      shards.px(px, py, "#f3ddff");
      shards.px(px + 1, py, "#a996d6");
    }
    shards.outline(INK);
    canvas.paste(shards, 0, 0, time > 4 ? 0.5 : 1);
  }
}

export default { id: "silenced", label: "Silenciado", frames: 24, still: 16, severity: 3, draw };
