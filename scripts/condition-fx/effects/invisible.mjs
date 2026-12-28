// Invisível. Guia: 01_Pierre01/HolySandstorm (anéis que giram, poeira solta que deriva para fora com vida
// própria e sumiço longo). A silhueta se desfaz e refaz de baixo para cima; um brilho vítreo cruza o retrato.
import { Canvas, FRAME, TAU, curve, clamp, easeInOut, emit, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const DARK = "#10283c";
const TONE = { shade: "#3f7896", base: "#7fc4de", light: "#bfeaf6", shine: "#f4feff" };

// Busto encapuzado: ombro, pescoço, cabeça e volta, sempre por fora do miolo do rosto.
const BUST = (() => {
  const half = [[5, 74], [7, 68], [12, 63], [20, 60], [28, 58], [29, 55], [24, 50], [22, 44], [23, 36], [26, 31], [31, 28], [36, 27]];
  const path = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [72 - x, y])];
  const pixels = [];
  let length = 0;
  for (let index = 1; index < path.length; index++) {
    const [x0, y0] = path[index - 1];
    const [x1, y1] = path[index];
    const size = Math.hypot(x1 - x0, y1 - y0);
    for (let at = 0; at < size; at += 0.6) pixels.push({ x: lerp(x0, x1, at / size), y: lerp(y0, y1, at / size), s: length + at });
    length += size;
  }
  return { pixels, length };
})();

/** Vidro: onde a silhueta já sumiu, o retrato vira uma trama clara, como se o fundo atravessasse. */
function veil(canvas, phase) {
  const { erase, build } = fronts(phase);
  for (let y = CY - 21; y <= CY + 21; y++) for (let x = CX - 21; x <= CX + 21; x++) {
    if (Math.hypot(x - CX, y - CY) > 21 || visible(y, phase) || (x + y) % 2) continue;
    const front = phase < 0.5 ? erase : build;
    canvas.px(x, y, TONE.light, Math.abs(y - front) < 5 ? 0.75 : (x - y) % 8 === 0 ? 0.5 : 0.25);
  }
}

/** Altura da frente que apaga (de baixo para cima) e da que reconstrói. */
function fronts(phase) {
  return {
    erase: lerp(75, 25, easeInOut(clamp((phase - 0.1) / 0.32))),
    build: lerp(75, 25, easeInOut(clamp((phase - 0.54) / 0.34))),
  };
}

function visible(y, phase) {
  const { erase, build } = fronts(phase);
  return phase < 0.5 ? y < erase : y >= build;
}

function silhouette(canvas, phase) {
  const layer = new Canvas();
  const ghost = new Canvas();
  const dash = BUST.length / 13;
  for (const { x, y, s } of BUST.pixels) {
    if ((((s / dash - phase) % 1) + 1) % 1 > 0.74) continue;
    if (!visible(y, phase)) { ghost.px(x, y, TONE.shade, 0.5); continue; }
    const tone = x < CX - 6 ? TONE.light : x > CX + 6 ? TONE.base : TONE.shine;
    layer.px(x, y, tone);
    layer.px(x + (x < CX ? 1 : -1), y + (y < 40 ? 1 : 0), x < CX ? TONE.base : TONE.shade);
  }
  layer.outline(DARK);
  canvas.paste(ghost);
  // contorno só na parte sólida: o fantasma fica leve
  canvas.paste(layer);
  // Fio de luz na frente que se move, só onde há silhueta.
  const { erase, build } = fronts(phase);
  const front = phase < 0.5 ? erase : build;
  if (front > 29 && front < 72) {
    for (const { x, y } of BUST.pixels) if (Math.abs(y - front) < 1.6) {
      canvas.px(x, y, TONE.shine);
      canvas.px(x - 1, y, TONE.light, 0.5);
      canvas.px(x + 1, y, TONE.light, 0.5);
    }
  }
}

function aro(canvas, phase) {
  const layer = new Canvas();
  const dashes = 16;
  for (let index = 0; index < dashes; index++) {
    // Dois passos de traço por ciclo: o giro fecha sem emenda.
    const from = (index + phase * 2) / dashes;
    layer.ring(CX, CY, 23, index % 2 ? TONE.shade : TONE.base, { from, to: from + 0.45 / dashes });
  }
  layer.outline(DARK, 0.75);
  canvas.paste(layer);
}

function glint(canvas, phase) {
  const t = (((phase - 0.62) % 1) + 1) % 1 / 0.34;
  if (t > 1) return;
  const centre = lerp(-32, 32, easeInOut(t));
  for (let y = CY - 21; y <= CY + 21; y++) for (let x = CX - 21; x <= CX + 21; x++) {
    if (Math.hypot(x - CX, y - CY) > 21) continue;
    const d = (x - CX + (y - CY)) / Math.SQRT2 - centre;
    if (Math.abs(d) < 1.3) canvas.px(x, y, TONE.shine, 0.75);
    else if (d > -3.5 && d < 0) canvas.px(x, y, TONE.light, 0.25);
    else if (d > 3.5 && d < 5) canvas.px(x, y, TONE.shine, 0.5);
  }
}

/** Olho riscado: esmaece até metade, mas contorno e risco continuam inteiros. */
function eye(canvas, phase) {
  const cy = 13 + curve([[0, 0], [0.3, -1], [0.55, 1], [0.8, 0], [1, 0]], phase);
  const body = curve([[0, 1], [0.15, 1], [0.45, 0.25], [0.6, 0.25], [0.85, 1], [1, 1]], phase);
  const fill = new Canvas();
  const rim = new Canvas();
  for (let dx = -12; dx <= 12; dx++) {
    const h = Math.round(7.4 * (1 - (dx / 12.5) ** 2));
    for (let dy = -h; dy <= h; dy++) {
      const d = Math.hypot(dx, dy);
      let tone = dy < -h + 3 ? TONE.light : dy > h - 3 ? TONE.base : TONE.shine;
      if (d < 5.3) tone = d > 4 ? DARK : d > 2.2 ? (dy < 0 ? TONE.shade : TONE.base) : DARK;
      fill.px(36 + dx, cy + dy, tone);
    }
    rim.px(36 + dx, cy - h - 1, dy0(dx));
    rim.px(36 + dx, cy - h, TONE.base);
    rim.px(36 + dx, cy + h, TONE.shade);
  }
  fill.px(34, cy - 2, TONE.shine);
  fill.px(35, cy - 2, TONE.shine);
  fill.px(34, cy - 1, TONE.shine);
  rim.outline(DARK);
  canvas.paste(fill, 0, 0, body);
  canvas.paste(rim);
  const slash = new Canvas();
  for (let step = 0; step <= 22; step++) {
    const x = 25 + step;
    const y = cy + 10 - step * (20 / 22);
    slash.px(x, y - 1, TONE.shine);
    slash.px(x, y, TONE.light);
    slash.px(x, y + 1, TONE.shade);
  }
  slash.outline(DARK);
  canvas.paste(slash);
}
const dy0 = (dx) => (dx < 0 ? TONE.light : TONE.base);

/** Poeira de vidro que se solta do contorno, deriva para fora e sobe freando. */
function motes(canvas, frame, frames) {
  emit(canvas, {
    seed: 41, count: 24, life: 14, frame, frames,
    spawn: (random) => {
      const point = BUST.pixels[Math.floor(random() * BUST.pixels.length)];
      const side = point.x < CX ? -1 : 1;
      return { x: point.x, y: point.y, vx: side * (0.35 + random() * 0.55), vy: -0.15 - random() * 0.5, ax: -side * 0.015, ay: 0.008, big: random() < 0.3 };
    },
    draw: (target, p) => {
      const alpha = p.age < 0.55 ? 1 : p.age < 0.8 ? 0.6 : 0.3;
      const tone = p.age < 0.3 ? TONE.shine : p.age < 0.65 ? TONE.light : TONE.base;
      target.px(p.x, p.y, tone, alpha);
      target.px(p.x + 1, p.y + 1, DARK, alpha * 0.6);
      if (p.big && p.age < 0.6) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) target.px(p.x + dx, p.y + dy, TONE.base, alpha * 0.75);
    },
  });
}

export default {
  id: "invisible",
  label: "Invisível",
  frames: 24,
  still: 0,
  severity: 1,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    veil(canvas, phase);
    aro(canvas, phase);
    glint(canvas, phase);
    silhouette(canvas, phase);
    motes(canvas, frame, frames);
    eye(canvas, phase);
  },
};
