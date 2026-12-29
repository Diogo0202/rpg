// Surpreso: um "!" enorme estala acima da cabeça, com linhas de susto saindo em raios.
// Guia: actionLines_radial do Effekseer. Dele vêm os muitos riscos finos que nascem fora do centro,
// correm para longe e afinam, deixando o meio livre.
import { Canvas, FRAME, TAU, curve, clamp, easeOut, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#2a0c08";
// Encolhe (antecipa), estala esticado, quica e assenta.
const HEIGHT = [[0, 1], [0.1, 0.62], [0.2, 1.16], [0.3, 0.9], [0.4, 1.07], [0.5, 1], [1, 1]];
const WIDE = [[0, 1], [0.1, 1.3], [0.2, 0.85], [0.3, 1.15], [0.4, 0.96], [0.5, 1], [1, 1]];

/** O sinal é desenhado por linhas, ancorado na base, para esticar sem borrar. */
function mark(canvas, sx, sy, tilt) {
  const layer = new Canvas();
  const base = 29;
  const row = (y, half, shift) => {
    const w = Math.max(1, Math.round(half * sx));
    for (let x = -w; x <= w; x++) {
      const color = y < 0 ? "#fff6b0" : x <= -w + 1 ? "#ffd23a" : x >= w - 1 ? "#d4481c" : "#ff8a1e";
      layer.px(CX + shift + x, Math.abs(y), color);
    }
  };
  // Haste afunilada, com topo arredondado.
  const top = Math.round(base - 22.5 * sy);
  const bottom = Math.round(base - 9 * sy);
  for (let y = top; y <= bottom; y++) {
    const t = (y - top) / Math.max(1, bottom - top);
    const half = y === top ? 4 : y === bottom ? 1.8 : lerp(6, 2.6, t);
    row(y, half, Math.round(tilt * (1 - t)));
  }
  layer.ellipse(CX, base - 3 * sy, 3.8 * sx, 3.4 * sy, "#ff8a1e");
  layer.ellipse(CX - 1, base - 3 * sy - 1, 1.6 * sx, 1.4 * sy, "#ffd23a");
  layer.line(CX - Math.round(2 * sx) + Math.round(tilt), top + 2, CX - Math.round(sx), bottom - 4, "#fff6b0");
  layer.outline(INK);
  layer.outline("#fff1d0");
  layer.outline(INK);
  canvas.paste(layer);
}

/** Risco radial grosso perto de fora e fino na raiz. */
function ray(layer, turn, from, to, color) {
  if (to - from < 1) return;
  const point = (r) => [CX + Math.cos(turn * TAU) * r, CY + Math.sin(turn * TAU) * r];
  layer.ribbon([point(from), point((from + to) / 2), point(to)], { width: (t) => 1 + 2.6 * t, color });
}

export default {
  id: "surprised",
  label: "Surpreso",
  frames: 24,
  still: 9,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;

    // Explosão de riscos no estalo (fase 0.12 em diante).
    const age = clamp((phase - 0.12) / 0.82);
    const rays = new Canvas();
    if (phase >= 0.12 && age < 1) {
      const head = 28 + 9 * easeOut(age);
      const tail = 23 + 13 * age * age;
      [0.95, 0.04, 0.13, 0.37, 0.46, 0.55, 0.86, 0.64].forEach((turn, i) => {
        ray(rays, turn, tail + (i % 2), head + (i % 2 ? -2 : 1), i % 2 ? "#ffd23a" : "#ff8a1e");
      });
    }
    rays.outline(INK);
    canvas.paste(rays);

    // Segundo ritmo: três tracinhos de cada lado do sinal, que pulsam duas vezes por volta.
    const beat = curve([[0, 0], [0.25, 1], [0.6, 0.2], [1, 0]], phase * 2);
    const ticks = new Canvas();
    for (const side of [-1, 1]) for (const [dx, dy, ex, ey] of [[10, 5, 15, 2], [11, 12, 18, 12], [9, 19, 14, 22]]) {
      const push = Math.round(beat * 3);
      ticks.line(CX + side * (dx + push), dy, CX + side * (ex + push), ey, "#ffd23a", 1, 2);
    }
    ticks.outline(INK);
    canvas.paste(ticks);

    // Aro arrepiado: salta no estalo.
    const jump = Math.round(curve([[0, 0], [0.12, 1], [0.2, -2], [0.34, 0.6], [0.46, 0], [1, 0]], phase));
    const rim = new Canvas();
    rim.ring(CX, CY + jump, 22, "#ff8a1e", { width: 2, from: 0.02, to: 0.48 });
    rim.ring(CX, CY + jump, 23, "#ffd23a", { from: 0.08, to: 0.3 });
    rim.outline(INK);
    canvas.paste(rim);

    mark(canvas, curve(WIDE, phase), curve(HEIGHT, phase), curve([[0, 0], [0.2, 0], [0.3, 2], [0.4, -1.4], [0.52, 0.7], [0.62, 0], [1, 0]], phase));
  },
};
