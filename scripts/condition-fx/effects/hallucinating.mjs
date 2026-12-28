// Alucinando. Guia Effekseer: 01_Pierre02/CosmicMist (massas que crescem em escala com suavização e mudam de cor
// ao longo da vida, sobrepostas e defasadas, mais um punhado de estrelas fixas). Aqui: anéis de íris que nascem na
// pupila e se abrem, aro ondulante de cores que giram e bichinhos que trocam de forma (borboleta e cogumelo).
import { Canvas, TAU, clamp, curve, mix } from "../engine.mjs";

const OUT = "#1c0d2b";
// matizes de luminosidade parecida: a cor gira sem lampejo
const HUES = ["#ff5fb0", "#ff9a3c", "#ffd23e", "#5fdc7a", "#45c8f0", "#a77bff"];
const hue = (t) => {
  const at = (((t % 1) + 1) % 1) * HUES.length;
  const i = Math.floor(at);
  return mix(HUES[i], HUES[(i + 1) % HUES.length], at - i);
};

/** Aro ondulante em volta do retrato. */
function rim(canvas, frame) {
  const phase = frame / 24;
  const layer = new Canvas();
  for (let step = 0; step < 420; step++) {
    const turn = step / 420;
    const angle = turn * TAU;
    const wave = Math.sin(angle * 7 - phase * TAU) * 1.3 + Math.sin(angle * 3 + phase * TAU) * 0.5;
    const color = hue(turn * 2 - phase);
    for (let w = 0; w < 3; w++) {
      const r = 22.6 + w + wave;
      const tone = w === 0 ? mix(color, OUT, 0.35) : w === 2 ? mix(color, "#ffffff", 0.45) : color;
      layer.px(36 + Math.cos(angle) * r, 50 + Math.sin(angle) * r, tone);
    }
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

function eye(canvas, frame) {
  const phase = frame / 24;
  const cx = 36;
  const cy = Math.round(16 + Math.sin(phase * TAU) * 0.6);
  // arregala, antecipa fechando um pouco, pisca uma vez e assenta
  const open = curve([[0, 1], [0.2, 1.06], [0.55, 1], [0.66, 1.06], [0.75, 0.12], [0.84, 1.08], [0.92, 0.96], [1, 1]], phase);
  const half = 16;
  const lid = (x, top) => {
    const u = (x - cx) / half;
    const bulge = Math.max(0, 1 - u * u) ** 0.8;
    return top ? cy - 9 * open * bulge : cy + 7.6 * open * bulge;
  };
  const layer = new Canvas();
  // cílios que ondulam como tentáculos
  for (let i = 0; i < 5; i++) {
    const x = cx - 10 + i * 5;
    const base = lid(x, true);
    const lean = (i - 2) * 1.1;
    const points = Array.from({ length: 6 }, (_, k) => {
      const u = k / 5;
      return [x + lean * u + Math.sin(u * 4.5 - phase * TAU * 2 + i) * 1.3 * u, base - 1 - u * (2.8 - Math.abs(i - 2) * 0.3)];
    });
    layer.ribbon(points, { width: (a) => 2.2 - a, color: (a) => (a > 0.7 ? hue(i / 6 - phase) : "#8a4bc4") });
  }
  for (let x = cx - half; x <= cx + half; x++) {
    const top = Math.round(lid(x, true));
    const bottom = Math.round(lid(x, false));
    for (let y = top; y <= bottom; y++) {
      const depth = y - top;
      let color = depth < 2 ? "#b9a6d8" : y > bottom - 2 ? "#d8c9ee" : "#fbf6ff";
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d <= 9.4) {
        // anéis que nascem na pupila e se abrem: claro e escuro alternados (lê sem cor).
        // Andam 6 faixas por volta (período das cores), então o loop fecha.
        const band = Math.floor(d / 2 - phase * 6);
        const bright = ((band % 2) + 2) % 2 === 0;
        const tint = hue(band / 6 + 0.1);
        color = bright ? mix(tint, "#ffffff", 0.3) : mix(tint, OUT, 0.72);
        if (d > 8.4) color = OUT;
        if (d <= 2.2) color = "#12061c";
        if (depth < 2) color = mix(color, OUT, 0.4);
      }
      layer.px(x, y, color);
    }
    // pálpebras
    layer.px(x, top - 1, "#8a4bc4"); layer.px(x, top, OUT);
    layer.px(x, bottom, "#6a3a9c");
    if (Math.abs(x - cx) < 12) { layer.px(x, top - 2, "#b77ae8"); }
  }
  if (open > 0.5) {
    for (const [dx, dy] of [[-3, -3], [-2, -3], [-3, -2]]) layer.px(cx + dx, cy + dy, "#ffffff");
    layer.px(cx + 3, cy + 3, "#ffffff");
  }
  // veios rosados nos cantos
  for (const side of [-1, 1]) { layer.px(cx + side * 12, cy, "#e88ab8"); layer.px(cx + side * 13, cy - 1, "#e88ab8"); layer.px(cx + side * 11, cy + 1, "#e88ab8"); }
  layer.outline(OUT);
  canvas.paste(layer);
}

const WINGS = [
  [
    ".aa.........aa.",
    "abba.......abba",
    "abccb..k..bccba",
    "abcwcb.k.bcwcba",
    ".abccbbkbbccba.",
    "..abbbbkbbbba..",
    ".abccbbkbbccba.",
    ".abcwb.k.bwcba.",
    "..abb.....bba..",
  ],
  [
    "...............",
    "...aa.....aa...",
    "..abba.k.abba..",
    "..acwcbkbcwca..",
    "...abcbkbcba...",
    "....abbkbba....",
    "...abcbkbcba...",
    "...abwb.bwba...",
    "....aa...aa....",
  ],
];
const SHROOM = [
  ".....aaaaa.....",
  "...aabccbbaa...",
  "..abcwwcbbbba..",
  ".abccwwbbbwwba.",
  "abbbbbbbbbwwbba",
  "aaaaaaaaaaaaaaa",
  "....dseeesd....",
  "....seeeeed....",
  "...dseeeeesd...",
  "....ddddddd....",
];

/** Um bichinho que alterna entre borboleta e cogumelo, com um rodopio de faíscas na troca. */
function shifter(canvas, frame, x, y, offset, tint) {
  const t = (((frame + offset) % 24) + 24) % 24;
  const butterfly = t < 12;
  const local = t % 12;
  const color = hue(tint - (frame / 24));
  const palette = { a: mix(color, OUT, 0.45), b: color, c: mix(color, "#ffffff", 0.4), w: "#fffbe8", k: "#2a1438", e: "#f6e7c8", s: "#fff8e6", d: "#b99a7a" };
  const bob = Math.sin((frame / 24) * TAU * 2 + offset) * 1.4;
  const layer = new Canvas();
  const squash = local === 0 || local === 11;
  if (squash) {
    // no meio da troca vira um redemoinho
    for (let i = 0; i < 26; i++) {
      const a = i * 0.55 + (local ? 0 : 1.6);
      const r = 0.6 + i * 0.22;
      layer.px(x + Math.cos(a) * r, y + bob + Math.sin(a) * r, i % 4 ? color : "#fffbe8");
      layer.px(x + Math.cos(a) * r + 1, y + bob + Math.sin(a) * r, color);
    }
  } else if (butterfly) {
    layer.sprite(WINGS[[0, 0, 1, 1][t % 4]], palette, x, y + bob);
    for (const side of [-1, 1]) { layer.px(x + side, y + bob - 4, "#2a1438"); layer.px(x + side * 2, y + bob - 5, "#fffbe8"); }
  } else {
    // cogumelo brota com esticada e assenta
    const rise = local === 1 ? 2 : local === 2 ? -1 : 0;
    layer.sprite(SHROOM, palette, x, y + rise + bob * 0.5);
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

function sparks(canvas, frame) {
  const stars = [[6, 40, 0], [66, 44, 8], [10, 66, 14], [63, 68, 4], [22, 77, 19], [51, 78, 11]];
  const layer = new Canvas();
  for (const [x, y, offset] of stars) {
    const age = ((frame + offset) % 24) / 24;
    const size = Math.round(curve([[0, 0], [0.3, 3], [0.55, 1.6], [0.75, 0], [1, 0]], age));
    if (age >= 0.72) continue;
    const color = hue(offset / 24);
    for (let i = -size; i <= size; i++) { layer.px(x + i, y, color); layer.px(x, y + i, color); }
    layer.px(x, y, "#ffffff");
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

export default {
  id: "hallucinating",
  label: "Alucinando",
  frames: 24,
  still: 5,
  severity: 3,
  draw(canvas, frame) {
    rim(canvas, frame);
    sparks(canvas, frame);
    eye(canvas, frame);
    shifter(canvas, frame, 10, 26, 3, 0.05);
    shifter(canvas, frame, 62, 26, 15, 0.55);
  },
};
