// Zonzo: ressaca de magia falha. Do magic_circle (Effekseer) vêm as camadas girando cada uma no seu ritmo
// (anéis em sentidos e velocidades diferentes) e os símbolos repetidos em círculo, aqui quebrados e em órbita inclinada.
import { Canvas, FRAME, TAU, clamp, emit, fade } from "../engine.mjs";

const INK = "#1b1030";
const [PX, PY] = FRAME.pivot;

/** Lascas de pedra (h/l/m/s = brilho, luz, base, sombra). O entalhe vai por cima em G; a quebra é feita no desenho. */
const STONE_BIG = [
  "...hhhhh...",
  ".hhlllllm..",
  "hllmmmmmmm.",
  "hlmmmmmmmms",
  "hlmmmmmmmms",
  "hlmmmmmmmss",
  "lmmmmmmmms.",
  "lmmmmmmmms.",
  ".mmmmmmmss.",
  ".smmmmmss..",
  "...ssss....",
];
const STONE_SMALL = ["..hhh..", ".hlllm.", "hlmmmms", "hlmmmms", "lmmmmms", "lmmmms.", ".smmss.", "..ss..."];
/** ᚱ ᛉ ᚠ ᛏ em traços de 1 px. */
const GLYPH_BIG = [
  ["GGG.", "G..G", "G..G", "GGG.", "GG..", "G.G.", "G..G"],
  ["G.G.G", "G.G.G", ".GGG.", "..G..", "..G..", "..G..", "..G.."],
  ["G..G", "G.G.", "GG.G", "G.G.", "GG..", "G...", "G..."],
  ["..G..", ".GGG.", "G.G.G", "..G..", "..G..", "..G..", "..G.."],
];
const GLYPH_SMALL = [["GG.", "G.G", "GG.", "G.G"], ["G.G", "GGG", ".G.", ".G."], ["G.G", "GG.", "G.G", "G.."], [".G.", "GGG", ".G.", ".G."]];
/** Três profundidades: fundo apagado, lado, frente acesa. */
const TONES = [
  { h: "#6d6292", l: "#544a78", m: "#41375f", s: "#2c2446", g: "#58b8c4", G: "#63c4d0" },
  { h: "#a99cd0", l: "#7b6da6", m: "#5c4e88", s: "#3d3162", g: "#7ee6ea", G: "#a2f2ee" },
  { h: "#d6ccf2", l: "#9c8cc8", m: "#685896", s: "#453670", g: "#8ffcf4", G: "#e6fffa" },
];

function orbit(phase, index) {
  // O passo tropeça (cambaleio), sem nunca andar para trás.
  const angle = TAU * (phase + index / 4) + 0.22 * Math.sin(TAU * (2 * phase + index / 4));
  const x = 27 * Math.cos(angle);
  const depth = Math.sin(angle);
  const tilt = -0.13;
  return {
    index, depth,
    x: PX + x * Math.cos(tilt) - 8.5 * depth * Math.sin(tilt),
    y: 29.5 + x * Math.sin(tilt) + 6.5 * depth * Math.cos(tilt) + Math.sin(TAU * (phase * 2 + index / 4)),
  };
}

/** Desenha a lasca com o entalhe e a separa em duas metades por uma fenda torta que respira. */
function broken(layer, big, palette, x, y, index, open) {
  const whole = new Canvas();
  whole.sprite(big ? STONE_BIG : STONE_SMALL, palette, x, y, { flip: index % 2 === 1 });
  whole.sprite(big ? GLYPH_BIG[index] : GLYPH_SMALL[index], palette, x, y);
  const slope = index % 2 ? -0.4 : 0.4;
  for (let row = 0; row < whole.height; row++) for (let column = 0; column < whole.width; column++) {
    const at = (row * whole.width + column) * 4;
    if (!whole.data[at + 3]) continue;
    const dx = column - Math.round(x);
    const upper = row - Math.round(y) < dx * slope + (Math.abs(dx + index) % 4 < 2 ? 0 : 1);
    layer.px(column + (upper && big ? 1 : 0), row + (upper ? -open : 0), [whole.data[at], whole.data[at + 1], whole.data[at + 2]]);
  }
}

function rune(canvas, { index, depth, x, y }, phase) {
  const layer = new Canvas();
  const tone = depth < -0.35 ? 0 : depth < 0.45 ? 1 : 2;
  const big = depth >= -0.1;
  const open = big && Math.sin(TAU * (2 * phase + index / 4)) > 0.2 ? 2 : 1;
  broken(layer, big, TONES[tone], x, y, index, open);
  layer.outline(INK);
  // Atrás da cabeça: o retrato esconde o caco.
  if (depth < 0) for (let row = 0; row < layer.height; row++) for (let column = 0; column < layer.width; column++) {
    if (Math.hypot(column - PX, row - PY) <= FRAME.portraitRadius) layer.data[(row * layer.width + column) * 4 + 3] = 0;
  }
  canvas.paste(layer);
}

function spiral(canvas, phase) {
  const layer = new Canvas();
  const cx = PX + 2.2 * Math.sin(TAU * phase);
  const cy = 13.5 + Math.sin(TAU * phase * 2);
  const flatten = 0.84 + 0.06 * Math.cos(TAU * phase);
  const spin = TAU * phase * 2;
  const points = Array.from({ length: 90 }, (_, step) => {
    const t = step / 89;
    const radius = 0.6 + 11.6 * t;
    const angle = spin + t * TAU * 2.05;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius * flatten];
  });
  const shade = (t) => (t < 0.18 ? "#fdf4ff" : t < 0.45 ? "#e3a6ff" : t < 0.75 ? "#b86cf0" : "#8a4ad0");
  layer.ribbon(points, { width: (t) => (t > 0.86 ? 2.6 - (t - 0.86) * 9 : 2.7), color: shade });
  // Luz por cima e sombra por baixo do traço.
  const source = layer.data.slice();
  const filled = (x, y) => x >= 0 && y >= 0 && x < layer.width && y < layer.height && source[(y * layer.width + x) * 4 + 3] > 0;
  for (let y = 0; y < layer.height; y++) for (let x = 0; x < layer.width; x++) {
    if (!filled(x, y)) continue;
    if (!filled(x, y - 1)) layer.px(x, y, "#ffffff", 0.5);
    else if (!filled(x, y + 1)) layer.px(x, y, "#3c1470", 0.5);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Fios de fumaça que saem das têmporas, ondulam e se desfazem. */
function smoke(canvas, frame, frames) {
  for (const side of [-1, 1]) emit(canvas, {
    seed: side + 5, count: 2, life: 18, frame: (frame + (side > 0 ? 6 : 0)) % frames, frames,
    spawn: (random) => ({ x: PX + side * (17 + random() * 3), y: 31, vx: side * 0.2, vy: -1.1, ay: 0.018, wave: random() }),
    draw: (target, p) => {
      const layer = new Canvas();
      const points = Array.from({ length: 16 }, (_, step) => {
        const t = step / 15;
        return [p.x + side * Math.sin(t * 7.5 + p.wave - p.age * 4) * (0.6 + 2.4 * t), p.y - t * (9 + 5 * p.age)];
      });
      layer.ribbon(points, { width: (t) => 2.4 * Math.sin(Math.PI * (0.12 + 0.8 * t)) + 0.4, color: (t) => (t < 0.3 ? "#8d84a6" : t < 0.7 ? "#b4adc8" : "#e4e0f0") });
      layer.outline("#3b3352", 0.75);
      target.paste(layer, 0, 0, fade(p.age, 0.2, 0.55));
    },
  });
}

/** Aro trincado: cinco lascas do círculo que falhou, fora de prumo. */
function rim(canvas, phase) {
  const layer = new Canvas();
  for (let index = 0; index < 5; index++) {
    const from = index / 5 + 0.04 + 0.025 * Math.sin(TAU * (phase + index / 5));
    const length = [0.13, 0.1, 0.15, 0.09, 0.12][index];
    const jolt = Math.round(clamp(Math.sin(TAU * (phase * 2 + index * 0.37)) * 1.4, -1, 1));
    layer.ring(PX, PY, 22 + jolt, (t) => (t < 0.15 || t > 0.85 ? "#6d4aa8" : "#b992f0"), { width: 2, from, to: from + length });
    layer.ring(PX, PY, 23 + jolt, "#e9d8ff", { from: from + length * 0.25, to: from + length * 0.55 });
  }
  layer.outline(INK);
  canvas.paste(layer);
}

export default {
  id: "dazed",
  label: "Zonzo",
  frames: 24,
  still: 3,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    rim(canvas, phase);
    const runes = [0, 1, 2, 3].map((index) => orbit(phase, index)).sort((a, b) => a.depth - b.depth);
    for (const item of runes) if (item.depth < 0) rune(canvas, item, phase);
    smoke(canvas, frame, frames);
    spiral(canvas, phase);
    for (const item of runes) if (item.depth >= 0) rune(canvas, item, phase);
  },
};
