// Desatento: balão de pensamento com reticências e um "!" apagado que passa ao largo sem ser visto.
// Do Atmosphere (Effekseer) vem a camada de fundo: poucos pontos de vida longa, derivando devagar.
import { Canvas, FRAME, TAU, emit, fade, pulse } from "../engine.mjs";

const [PX] = FRAME.pivot;
const INK = "#101c33";

/** Nuvem: união de discos, sombreada por baixo, com um só contorno. */
function cloud(canvas, blobs, bottom) {
  const layer = new Canvas();
  for (const [x, y, r] of blobs) layer.disc(x, y, r, "#dcecff");
  for (let y = 0; y < layer.height; y++) for (let x = 0; x < layer.width; x++) {
    if (!layer.alphaAt(x, y)) continue;
    if (!layer.alphaAt(x, y + 3) && y > bottom - 9) layer.px(x, y, "#93b4e0");
    else if (!layer.alphaAt(x, y - 2) && x < 34) layer.px(x, y, "#ffffff");
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function bubble(canvas, frame, frames) {
  const phase = frame / frames;
  const bob = Math.round(1.4 * Math.sin(TAU * phase));
  const breathe = 0.7 * Math.sin(TAU * phase * 2);
  // Rabicho do pensamento, cada bolinha com seu atraso.
  for (const [x, y, r, delay] of [[17, 33, 3, 0], [13, 26, 3.6, 0.18]]) {
    cloud(canvas, [[x, y + Math.round(Math.sin(TAU * (phase - delay))), r]], y + r);
  }
  const y = 11 + bob;
  cloud(canvas, [
    [13, y + 1, 7.5 + breathe * 0.5], [21, y - 4, 8 + breathe], [31, y - 3, 8.5], [39, y + 1, 7 - breathe * 0.5],
    [31, y + 4, 7], [21, y + 4, 7.5], [26, y, 9],
  ], y + 12);
  // Reticências: cada ponto salta na sua vez e os três ficam sempre visíveis.
  [17, 26, 35].forEach((x, index) => {
    const local = (phase * 1 - index * 0.17 + 1) % 1;
    const hop = local < 0.3 ? Math.round(3.4 * Math.sin((local / 0.3) * Math.PI)) : 0;
    const dot = new Canvas();
    dot.ellipse(x, y + 1 - hop, 2.6, 2.6, local < 0.3 ? "#24406e" : "#5578ac");
    dot.px(x - 1, y - hop, "#a9c6ee");
    canvas.paste(dot);
  });
}

const BANG = [
  "..hhhh..",
  ".hllllm.",
  "hllllllm",
  "hllllllm",
  "hlllllmm",
  ".hllllm.",
  ".hllllm.",
  "..hllm..",
  "..hllm..",
  "..hlmm..",
  "...mm...",
  "........",
  "..hhlm..",
  ".hllllm.",
  ".hllllm.",
  "..mmmm..",
];

/** O aviso que ninguém nota: chega, quica de leve pedindo atenção, murcha e recua. */
function ignored(canvas, phase) {
  const x = 61 + 2 * Math.cos(TAU * phase);
  const y = 25 - 3 * Math.abs(Math.sin(TAU * phase * 2)) * pulse(phase + 0.25);
  const layer = new Canvas();
  layer.sprite(BANG, { h: "#c3d0e6", l: "#8798b8", m: "#5d6d8f" }, x, y, {});
  layer.outline("#26344f");
  canvas.paste(layer, 0, 0, 0.6 + 0.4 * pulse(phase + 0.1));
  // Traços de chamado, que se abrem e morrem sem resposta.
  const call = (phase * 2) % 1;
  if (call < 0.6) for (const [dx, dy] of [[-1, -0.6], [1, -0.6], [-1, 0.2], [1, 0.2]]) {
    const from = 6 + call * 3;
    canvas.line(x + dx * from, y - 3 + dy * from, x + dx * (from + 2), y - 3 + dy * (from + 2), "#7f97c4", fade(call / 0.6, 0.2, 0.5));
  }
}

export default {
  id: "unaware",
  label: "Desatento",
  frames: 24,
  still: 2,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Névoa fria rente ao aro, em dois arcos lentos embaixo.
    for (const [radius, color, from, dir] of [[23, "#4f7ac0", 0.04, 1], [26, "#86aee6", 0.18, -1]]) {
      const shift = from + dir * 0.04 * Math.sin(TAU * phase);
      canvas.ring(PX, FRAME.pivot[1], radius, color, { from: shift, to: shift + 0.34, width: 2, alpha: (t) => Math.sin(Math.PI * t) });
    }
    emit(canvas, {
      seed: 12, count: 6, life: 20, frame, frames,
      spawn: (random, i) => ({ x: (i % 2 ? 61 : 9) + (random() - 0.5) * 8, y: 54 + random() * 24, vx: (i % 2 ? 1 : -1) * 0.12, vy: -0.45 - random() * 0.2 }),
      draw: (c, p) => c.sprite([".a.", "aba", ".a."], { a: "#6f97d6", b: "#e4f0ff" }, p.x, p.y, { alpha: fade(p.age, 0.25, 0.45) }),
    });
    ignored(canvas, phase);
    bubble(canvas, frame, frames);
  },
};
