// Adormecido: lua crescente, "z" subindo e bolha de sono que infla e murcha. Do HealPotion1 (Effekseer)
// vêm as partículas que sobem escalonadas, crescem no caminho e somem, mais brilhos miúdos em outro ritmo.
import { Canvas, FRAME, TAU, curve, emit, fade, lerp } from "../engine.mjs";

const [PX, PY] = FRAME.pivot;
const INK = "#141236";

function moon(canvas, phase) {
  const layer = new Canvas();
  const tilt = 0.09 * Math.sin(TAU * phase);
  const cx = 15;
  const cy = 15 + Math.round(1.2 * Math.sin(TAU * phase + 1));
  const [hx, hy] = [Math.cos(-0.6 + tilt), Math.sin(-0.6 + tilt)];
  for (let y = cy - 13; y <= cy + 13; y++) for (let x = cx - 13; x <= cx + 13; x++) {
    const d = Math.hypot(x - cx, y - cy);
    const cut = Math.hypot(x - cx - hx * 7, y - cy - hy * 7);
    if (d > 12.3 || cut < 10) continue;
    layer.px(x, y, cut < 11.6 ? "#fffbe0" : d > 10.4 && y > cy ? "#d99a3c" : "#ffdc6e");
  }
  layer.px(cx - 7, cy + 2, "#d99a3c");
  layer.px(cx - 6, cy + 2, "#d99a3c");
  layer.px(cx - 3, cy + 8, "#d99a3c");
  layer.outline(INK);
  canvas.paste(layer);
}

/** Z de tamanho variável, traço grosso, luz em cima. */
function zee(canvas, x, y, size, alpha) {
  const layer = new Canvas();
  const s = Math.round(size);
  const thick = s >= 9 ? 3 : 2;
  const left = Math.round(x - s / 2);
  const top = Math.round(y - s / 2);
  for (let row = 0; row < s; row++) for (let column = 0; column < s; column++) {
    const bar = row < thick || row >= s - thick;
    const slant = Math.abs(column - (s - 1) * (1 - row / (s - 1))) < thick * 0.7;
    if (bar || slant) layer.px(left + column, top + row, row === 0 ? "#ffffff" : row < s / 2 ? "#c9d4ff" : "#8f95ee");
  }
  layer.outline(INK);
  canvas.paste(layer, 0, 0, alpha);
}

function snot(canvas, phase) {
  // Enche devagar (inspiração longa), treme no auge e murcha.
  const r = curve([[0, 3], [0.55, 8.6], [0.64, 8], [0.72, 8.8], [1, 3]], phase);
  const x = 44 + r * 0.8;
  const y = 57 + r * 0.45;
  const layer = new Canvas();
  layer.disc(x, y, r, "#9fdcff", 0.25);
  layer.ring(x, y, r - 1, "#4f8fe0", { from: -0.05, to: 0.45 });
  layer.ring(x, y, r, "#bfeaff");
  if (r > 4.5) {
    layer.ring(x, y, r - 2.4, "#ffffff", { from: 0.56, to: 0.7 });
    layer.px(x + r * 0.35, y + r * 0.35, "#ffffff");
  }
  layer.outline(INK);
  canvas.ribbon([[43, 56], [x - r * 0.6, y - r * 0.5]], { width: () => 2, color: "#bfeaff" });
  canvas.paste(layer);
}

export default {
  id: "asleep",
  label: "Adormecido",
  frames: 24,
  still: 14,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Manto de noite: meia-lua de aro embaixo, que respira junto da bolha.
    const breath = curve([[0, 0], [0.6, 1], [1, 0]], phase);
    canvas.ring(PX, PY, 22 + breath, INK, { width: 4, from: 0.04, to: 0.46 });
    canvas.ring(PX, PY, 23 + breath, "#4a4fae", { width: 2, from: 0.05, to: 0.45 });
    canvas.ring(PX, PY, 24 + breath, "#8f95ee", { from: 0.18, to: 0.36 });
    moon(canvas, phase);
    for (const [x, y, offset] of [[30, 6, 0], [5, 33, 0.33], [66, 46, 0.66], [8, 62, 0.5]]) {
      const glow = (1 + Math.sin(TAU * (phase + offset))) / 2;
      canvas.sprite(glow > 0.6 ? ["..a..", "..b..", "abwba", "..b..", "..a.."] : [".b.", "bwb", ".b."], { a: "#6c72d8", b: "#aab4ff", w: "#ffffff" }, x, y, { alpha: 0.4 + 0.6 * glow });
    }
    // Três "z" em fila, subindo em S e crescendo.
    emit(canvas, {
      seed: 3, count: 3, life: 24, frame, frames,
      spawn: () => ({ x: 45, y: 32 }),
      draw: (c, p) => {
        const t = p.age;
        zee(c, lerp(43, 65, t) + 4 * Math.sin(t * TAU * 1.5), lerp(31, 6, t), lerp(5, 11.4, t), fade(t, 0, 0.18));
      },
    });
    snot(canvas, phase);
  },
};
