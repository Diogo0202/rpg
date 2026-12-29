// Amarrado: corda grossa dando voltas no aro, com um nó grande que aperta em dois trancos. Do magic_circle
// (Effekseer) vêm as voltas concêntricas em torno do alvo e do Sword_Storm, as faíscas de vida curtíssima
// (aqui são os riscos que saltam no puxão).
import { Canvas, TAU, curve, lerp } from "../engine.mjs";

const INK = "#24150a";
const ROPE = ["#7d5126", "#b07c3c", "#dcae62", "#fbe0a0"];

/** Corda torcida: luz no lado de cima, sombra embaixo e sulcos inclinados a cada 4 px. */
function rope(target, points, thick) {
  const own = new Canvas();
  const radius = thick / 2;
  const best = new Map();
  let run = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (!length) continue;
    const [ux, uy] = [(x1 - x0) / length, (y1 - y0) / length];
    let [nx, ny] = [-uy, ux];
    if (ny + nx * 0.3 > 0) [nx, ny] = [-nx, -ny];
    for (let y = Math.floor(Math.min(y0, y1) - radius); y <= Math.max(y0, y1) + radius; y++) {
      for (let x = Math.floor(Math.min(x0, x1) - radius); x <= Math.max(x0, x1) + radius; x++) {
        const u = Math.min(length, Math.max(0, (x - x0) * ux + (y - y0) * uy));
        const d = Math.hypot(x - x0 - ux * u, y - y0 - uy * u);
        const key = y * 100 + x;
        if (d > radius || (best.has(key) && best.get(key).d <= d)) continue;
        best.set(key, { x, y, d, v: ((x - x0) * nx + (y - y0) * ny) / radius, s: run + u });
      }
    }
    run += length;
  }
  for (const { x, y, v, s } of best.values()) {
    const groove = (((s + v * 2.2) % 5) + 5) % 5 < 1.3;
    let tone = v > 0.4 ? 3 : v > -0.25 ? 2 : 1;
    if (groove) tone -= v > 0.4 ? 1 : 2;
    own.px(x, y, ROPE[Math.max(0, tone)]);
  }
  own.outline(INK);
  target.paste(own);
}

const bend = (a, b, c, count = 16) => Array.from({ length: count + 1 }, (_, i) => {
  const t = i / count;
  return [0, 1].map((k) => lerp(lerp(a[k], b[k], t), lerp(b[k], c[k], t), t));
});

function knot(target, grip, sway) {
  const canvas = new Canvas();
  const y = 68;
  // Pontas soltas, que encompridam quando o nó é puxado.
  for (const side of [-1, 1]) {
    const end = [36 + side * lerp(8, 13, grip) + sway * side, 79 + grip * 1.5];
    rope(canvas, bend([36 + side * 3, y + 2], [36 + side * 5, 77], end), 4.5);
    for (const dx of [-2, 0, 2]) canvas.line(end[0] + dx * 0.4, end[1] + 1, end[0] + dx + side, end[1] + 3, dx ? ROPE[1] : ROPE[2]);
  }
  // Duas orelhas do nó: murcham conforme aperta.
  const wide = lerp(13, 9, grip);
  const tall = lerp(10, 6.5, grip);
  for (const side of [-1, 1]) {
    const loop = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * TAU;
      return [36 + side * (wide * 0.7 + Math.cos(a) * wide * 0.55), y - 1 + Math.sin(a) * tall * 0.65 - Math.cos(a) * 2];
    });
    rope(canvas, loop, 4.5);
  }
  // Miolo: duas voltas cruzadas por cima de tudo.
  const core = lerp(6.5, 5, grip);
  rope(canvas, bend([36 - core, y - 3], [36, y - 7], [36 + core, y + 3]), 6);
  rope(canvas, bend([36 - core, y + 3], [36 - 1, y + 7], [36 + core, y - 4]), 6);
  // Segundo contorno: separa o nó das voltas de trás.
  canvas.outline(INK);
  target.paste(canvas);
}

export default {
  id: "bound",
  label: "Amarrado",
  frames: 24,
  still: 9,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Folga, puxão, segura, segundo puxão mais forte, segura e afrouxa devagar.
    const grip = curve([[0, 0.15], [0.12, 0], [0.24, 0.65], [0.36, 0.55], [0.46, 1], [0.72, 0.95], [1, 0.15]], phase);
    const radius = lerp(27, 23, grip);
    const ring = Array.from({ length: 65 }, (_, i) => {
      const a = (i / 64 + 0.25) * TAU;
      return [36 + Math.cos(a) * radius, 50 + Math.sin(a) * radius];
    });
    rope(canvas, ring, 5.5);
    // Voltas por cima do retrato: arqueadas quando frouxas, retas quando apertam.
    const sag = lerp(5, 1.5, grip);
    const edge = radius - 1;
    rope(canvas, bend([36 - edge + 4, 34], [36, 25 + sag], [36 + edge - 2, 40]), 4.5);
    rope(canvas, bend([36 - edge, 56], [36 - 6, 67 + sag], [36 + 4, 68]), 5.5);
    rope(canvas, bend([36 + edge, 56], [36 + 6, 67 + sag], [36 - 4, 68]), 5.5);
    knot(canvas, grip, Math.sin(phase * TAU * 2) * 1.2);

    // Riscos de aperto e fiapos que saltam no instante de cada puxão.
    for (const [start, reach] of [[5, 1], [10, 1.4]]) {
      const age = frame - start;
      if (age < 0 || age > 3) continue;
      const marks = new Canvas();
      for (const side of [-1, 1]) for (const [dx, dy] of [[1, -0.45], [1, 0.05], [1, 0.55]]) {
        const from = 17 + age * 1.5;
        const to = from + (4 - age) * reach;
        marks.line(36 + side * dx * from, 68 + dy * from * 0.8, 36 + side * dx * to, 68 + dy * to * 0.8, "#fff1c4");
      }
      marks.outline(INK);
      canvas.paste(marks);
    }
  },
};
