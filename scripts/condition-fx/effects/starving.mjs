/**
 * Faminto. Guia: 01_Pierre01/Atmosphere do Effekseer — de lá vêm as migalhas soltas, pequenas, de vida
 * igual e nascimento escalonado, com deriva lateral e queda lenta, sumindo por opacidade.
 * Símbolo: prato fundo vazio com osso roído balançando; a barriga ronca em ondas na base do aro.
 */
import { Canvas, FRAME, TAU, clamp, curve, emit, fade } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const DARK = "#24140c";
const TIN = ["#2f3542", "#525c6e", "#7d899c", "#adb8c8", "#e6edf5"];
const HIDE = ["#5a3a14", "#8a6422", "#b89238", "#e0c265"];
const BONE = ["#8d7858", "#c6b48c", "#ecdfbc", "#fffbea"];
const RUMBLE = ["#8a4a12", "#e08a1e", "#ffd25a"];

const capsule = (u, v, ax, ay, bx, by) => {
  const t = clamp(((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
  return Math.hypot(u - ax - (bx - ax) * t, v - ay - (by - ay) * t);
};

/** Osso roído, deitado: duas cabeças em cada ponta e uma mordida funda na haste. */
function bone(u, v) {
  const shaft = capsule(u, v, -7, 0, 7, 0) - 2;
  const knobs = Math.min(...[[-8.5, -2.3], [-8.5, 2.3], [8.5, -2.3], [8.5, 2.3]].map(([x, y]) => Math.hypot(u - x, v - y) - 2.8));
  const d = Math.min(shaft, knobs);
  if (d > 0) return null;
  // Mordida: duas meias-luas vizinhas, deixando lascas em ponta.
  const bite = Math.min(Math.hypot(u + 0.6, v + 2.8) - 2.6, Math.hypot(u - 3, v + 2.4) - 2);
  if (bite <= 0) return null;
  if (bite < 1.1) return BONE[0];
  if (Math.hypot(u + 9, v + 3) < 1 || Math.hypot(u - 7.8, v + 3) < 1) return BONE[3];
  return BONE[v > 2.6 || (d > -0.9 && v > 0) ? 0 : v > 0.8 ? 1 : 2];
}

/** Prato fundo de estanho visto um pouco de cima: boca larga, escura e vazia. */
function bowl(u, v) {
  const mouth = (u / 15.5) ** 2 + (v / 5) ** 2;
  if (mouth <= 1) {
    const inner = (u / 13) ** 2 + ((v - 0.2) / 3.5) ** 2;
    if (inner > 1) return TIN[u < -3 ? 4 : u < 8 ? 3 : 2];
    // Fundo vazio: parede de trás visível e sombra funda junto à borda da frente.
    return v < -1.3 ? TIN[1] : v < 0.8 ? TIN[0] : "#1b1e28";
  }
  if (v > 0 && (u / 15) ** 2 + (v / 10) ** 2 <= 1) {
    const side = u / 15 + (v / 10) * 0.55;
    return TIN[side < -0.55 ? 4 : side < -0.1 ? 3 : side < 0.6 ? 2 : 1];
  }
  if (Math.abs(u) <= 7 && v > 9 && v <= 11.5) return TIN[u < -2 ? 2 : 1];
  return null;
}

/** Desenha uma forma girada em torno do próprio centro, com contorno. */
function turned(canvas, shape, cx, cy, angle) {
  const layer = new Canvas();
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let y = Math.floor(cy) - 18; y <= cy + 18; y++) for (let x = Math.floor(cx) - 18; x <= cx + 18; x++) {
    const color = shape((x - cx) * cos + (y - cy) * sin, -(x - cx) * sin + (y - cy) * cos);
    if (color) layer.px(x, y, color);
  }
  layer.outline(DARK);
  canvas.paste(layer);
}

function symbol(canvas, phase) {
  // O prato balança como pêndulo, com pausa nas pontas; o osso vem atrasado e gira ao contrário.
  const swing = (at) => curve([[0, 0], [0.08, -0.1], [0.3, 1], [0.42, 0.85], [0.58, -0.2], [0.8, -1], [0.92, -0.85], [1, 0]], at);
  const a = swing(phase);
  const b = swing(phase + 0.82);
  turned(canvas, bowl, CX + a * 2.5, 18.5 - Math.abs(a), a * 0.13);
  turned(canvas, bone, CX - b * 2, 8.6 + b * 0.3, -0.12 + b * 0.12);
}

/** Força do ronco: um forte e um fraco por volta. */
const growl = (phase) => curve([[0, 0], [0.08, 1], [0.3, 0.15], [0.42, 0], [0.54, 0.7], [0.74, 0], [1, 0]], phase);

/** Aro de couro ressecado que afunda na base, como barriga vazia chupada para dentro. */
function belly(canvas, frame, phase) {
  const layer = new Canvas();
  const force = growl(phase);
  const tremble = force > 0.25 ? (frame % 2 ? 0.7 : -0.7) : 0;
  for (let step = 0; step < 260; step++) {
    const angle = step / 260;
    const low = clamp(1 - Math.abs(angle - 0.25) / 0.17);
    const dent = low * low * (3 - 2 * low) * (3 + force * 4);
    const radius = 22 - dent + tremble * low;
    const thick = 1.2 + low * 1.4;
    for (let d = 0; d <= thick; d += 0.6) {
      const x = CX + Math.cos(angle * TAU) * (radius + d);
      const y = CY + Math.sin(angle * TAU) * (radius + d);
      const lit = -Math.cos((angle - 0.62) * TAU);
      const tone = d > thick - 0.7 ? 3 : d < 0.5 ? 1 : 2;
      layer.px(x, y, HIDE[Math.max(0, tone - (lit > 0.4 ? 1 : 0))]);
    }
  }
  layer.outline(DARK);
  canvas.paste(layer);
}

/** Ondas curtas e trêmulas que saem da barriga. */
function waves(canvas, phase) {
  const layer = new Canvas();
  for (const [start, count, half] of [[0.02, 2, 0.11], [0.5, 2, 0.08]]) {
    for (let index = 0; index < count; index++) {
      const age = ((phase - start - index * 0.13 + 1) % 1) / 0.3;
      if (age >= 1) continue;
      const radius = 22 + age * 7.5;
      const points = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        const angle = (0.25 + (t - 0.5) * 2 * half * (0.8 + age * 0.3)) * TAU;
        const r = radius + [0, 1, 0, -1][(i + index * 2) % 4] * (1 - age * 0.4);
        return [CX + Math.cos(angle) * r, CY + Math.sin(angle) * r];
      });
      layer.ribbon(points, {
        width: (t) => (Math.abs(t - 0.5) < 0.28 && age < 0.65 ? 2 : 1),
        color: age < 0.3 ? RUMBLE[2] : RUMBLE[1],
        alpha: () => fade(age, 0, 0.5),
      });
    }
  }
  layer.outline(DARK, 0.75, 180);
  canvas.paste(layer);
}

const CRUMBS = [[".lc", "lcc", "css"], ["ll.", "ccs", ".s."], [".llc", "lccs", ".cs."], ["lc", "cs"]];

function crumbs(canvas, frame, frames) {
  const layer = new Canvas();
  emit(layer, {
    seed: 41, count: 8, life: 17, frame, frames,
    spawn: (random, index) => {
      const side = index % 2 ? 1 : -1;
      return {
        x: CX + side * (13 + random() * 4), y: 23 + random() * 4,
        vx: side * (0.55 + random() * 0.4), vy: -0.3 + random() * 0.4, ax: -side * 0.025, ay: 0.21,
        shape: Math.floor(random() * 3.2),
      };
    },
    draw: (target, p) => target.sprite(CRUMBS[p.shape], { l: "#ffe0a0", c: "#d6994c", s: "#94602a" }, p.x, p.y, { alpha: fade(p.age, 0.08, 0.3) }),
  });
  layer.outline(DARK, 0.75);
  canvas.paste(layer);
}

export default {
  id: "starving",
  label: "Faminto",
  frames: 24,
  still: 3,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    belly(canvas, frame, phase);
    waves(canvas, phase);
    crumbs(canvas, frame, frames);
    symbol(canvas, phase);
  },
};
