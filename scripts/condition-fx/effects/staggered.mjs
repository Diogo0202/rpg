// Abatido. Guia: 01_AndrewFM01/hit_eff e actionLines_shockwave do Effekseer (clarão, linhas de ação e anel
// curto em camadas de vidas diferentes). Aqui um martelo acerta o aro, que racha, solta poeira e balança.
import { Canvas, TAU, clamp, curve, easeOut, lerp, rng } from "../engine.mjs";

const INK = "#1a100c";
const HIT = [49, 35];
const CONTACT = 6;

/** Balanço amortecido depois do golpe: quase cai para um lado, volta, para. */
const SWAY = [[0, 0], [0.24, 0], [0.33, -5], [0.46, 4], [0.6, -3], [0.73, 2], [0.86, -1], [1, 0]];

function hammer(canvas, frame) {
  // Ângulo do cabo: recolhe (antecipa), desce de uma vez, quica e volta ao repouso.
  const lift = curve([[0, 0.55], [3 / 24, 1], [4 / 24, 0.9], [CONTACT / 24, 0], [8 / 24, 0], [12 / 24, 0.45], [1, 0.55]], frame / 24);
  const angle = -0.1 - lift * 0.8;
  const pivot = [72, 27];
  const at = (length, across = 0) => [
    pivot[0] - Math.cos(-angle) * length - Math.sin(-angle) * across,
    pivot[1] - Math.sin(-angle) * length + Math.cos(-angle) * across,
  ];
  const own = new Canvas();
  const neck = at(17);
  own.line(pivot[0], pivot[1], neck[0], neck[1], "#8a5a2c", 1, 3);
  own.line(pivot[0], pivot[1], neck[0], neck[1], "#c48c4c");
  own.outline(INK);
  const head = new Canvas();
  for (let y = 0; y < 60; y++) for (let x = 20; x < 72; x++) {
    const dx = x - pivot[0];
    const dy = y - pivot[1];
    const along = -dx * Math.cos(-angle) - dy * Math.sin(-angle);
    const across = -dx * Math.sin(-angle) + dy * Math.cos(-angle);
    // Cabeça atravessada no cabo; a face que bate fica do lado de `across` positivo para baixo.
    if (Math.abs(along - 19) > 6 || Math.abs(across) > 9) continue;
    const band = Math.abs(across) > 6.5;
    head.px(x, y, band ? (along > 20 ? "#e8eef8" : "#9aa4b8") : along > 22 ? "#c6cede" : along > 16 ? "#7a849a" : "#4a5268");
  }
  head.outline(INK);
  canvas.paste(own);
  canvas.paste(head);
}

/** Aro de pedra que balança; as rachaduras abrem no golpe e fecham devagar. */
function rim(canvas, dx, dy, open) {
  const own = new Canvas();
  const [cx, cy] = [36 + dx, 50 + dy];
  own.ring(cx, cy, 21, "#6b5a50", { width: 4 });
  own.ring(cx, cy, 23, "#b9a593", { from: 0.5, to: 1 });
  own.ring(cx, cy, 24, "#e6d6c2", { from: 0.55, to: 0.8 });
  own.ring(cx, cy, 21, "#43362f", { from: 0, to: 0.5 });
  own.outline(INK);
  // Fendas: partem do ponto do golpe e correm o aro.
  const paths = [
    [[11, -16], [9, -9], [14, -7], [12, -1]],
    [[11, -16], [6, -20], [2, -18], [-3, -25]],
    [[14, -18], [19, -20], [21, -26]],
    [[-21, 4], [-17, 8], [-20, 13], [-15, 16]],
  ];
  paths.forEach((path, index) => {
    const reach = clamp(open * 1.3 - index * 0.1) * (path.length - 1);
    for (let step = 0; step < reach; step++) {
      const part = Math.min(1, reach - step);
      const [x0, y0] = path[step];
      const [x1, y1] = path[step + 1];
      const end = [cx + lerp(x0, x1, part), cy + lerp(y0, y1, part)];
      own.line(cx + x0, cy + y0 + 1, end[0], end[1] + 1, "#f6e2c4");
      own.line(cx + x0, cy + y0, end[0], end[1], INK, 1, index < 2 ? 2 : 1);
    }
  });
  canvas.paste(own);
}

/** Clarão em estrela irregular no ponto do golpe, com linhas de ação. */
function burst(canvas, frame) {
  const t = (frame - CONTACT) / 9;
  if (t < 0 || t >= 1) return;
  const own = new Canvas();
  const size = curve([[0, 0.9], [0.2, 1.15], [0.55, 0.8], [1, 0.2]], Math.min(t, 0.99));
  const spikes = [13, 8, 17, 8, 20, 9, 19, 8, 18, 7, 12, 7];
  const layer = (scale, color) => {
    const points = spikes.map((r, i) => {
      const a = (i / spikes.length) * TAU + 0.2;
      return [HIT[0] + Math.cos(a) * r * scale * size, HIT[1] + Math.sin(a) * r * scale * size];
    });
    for (let i = 0; i < points.length; i++) {
      const next = points[(i + 1) % points.length];
      for (let s = 0; s <= 1; s += 0.05) own.line(HIT[0], HIT[1], lerp(points[i][0], next[0], s), lerp(points[i][1], next[1], s), color);
    }
  };
  layer(1, "#f26a1b");
  layer(0.72, "#ffc627");
  if (t < 0.6) layer(0.42, "#fffbe4");
  own.outline(INK);
  canvas.paste(own, 0, 0, t > 0.75 ? 0.5 : t > 0.55 ? 0.75 : 1);
  if (t < 0.55) for (const turn of [0.42, 0.55, 0.7, 0.93, 0.12]) {
    const a = turn * TAU;
    const near = 15 + easeOut(t) * 10;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    canvas.line(HIT[0] + c * near + 1, HIT[1] + s * near + 1, HIT[0] + c * (near + 6) + 1, HIT[1] + s * (near + 6) + 1, INK);
    canvas.line(HIT[0] + c * near, HIT[1] + s * near, HIT[0] + c * (near + 6), HIT[1] + s * (near + 6), "#fff1c0");
  }
}

/** Poeira: cai do golpe e levanta dos pés a cada tombo. */
function dust(canvas, frame) {
  const puffs = [[CONTACT, 50, 36, 1, 5], [CONTACT + 2, 28, 76, -1, 6], [CONTACT + 5, 45, 76, 1, 5], [CONTACT + 9, 27, 76, -1, 4], [CONTACT + 1, 24, 76, -1, 4]];
  puffs.forEach(([born, x, y, side, size], index) => {
    const t = (((frame - born) % 24) + 24) % 24 / 14;
    if (t >= 1) return;
    const random = rng(40 + index);
    const own = new Canvas();
    for (let i = 0; i < 4; i++) {
      const px = x + side * easeOut(t) * (4 + i * 4 + random() * 3);
      const py = y - easeOut(t) * random() * 11 - t * 3;
      const r = size * (0.45 + random() * 0.4) * (1 - t * 0.5);
      own.disc(px, py, r, "#a68c6c");
      own.disc(px - 0.5, py - 0.8, r * 0.7, "#e8dabc");
    }
    own.outline("#4d3a28");
    canvas.paste(own, 0, 0, t > 0.6 ? 0.5 : t > 0.25 ? 0.75 : 1);
  });
}

/** Arcos de desequilíbrio no lado para onde o corpo tomba, e cascalho no chão. */
function wobble(canvas, sway) {
  if (Math.abs(sway) >= 1.5) {
    const turn = sway < 0 ? 0.5 : 0;
    for (const [radius, half] of [[28, 0.08], [32, 0.05]]) {
      if (Math.abs(sway) < (radius > 30 ? 3 : 1.5)) continue;
      const own = new Canvas();
      own.ring(36, 52, radius, "#f4e4c4", { width: 2, from: turn - half + 0.02, to: turn + half + 0.02 });
      own.outline(INK);
      canvas.paste(own);
    }
  }
}

export default {
  id: "staggered",
  label: "Abatido",
  frames: 24,
  still: 7,
  severity: 4,
  draw(canvas, frame, frames) {
    const sway = curve(SWAY, frame / frames);
    const dx = Math.round(sway);
    const open = curve([[0, 0.55], [CONTACT / 24 - 1 / 24, 0.45], [(CONTACT + 1) / 24, 1], [0.75, 1], [1, 0.55]], frame / frames);
    rim(canvas, dx, Math.round(Math.abs(sway) * 0.4), open);
    wobble(canvas, sway);
    dust(canvas, frame);
    burst(canvas, frame);
    hammer(canvas, frame);
  },
};
