// Transe: pêndulo que oscila no alto e aros hipnóticos que se fecham devagar em volta do retrato.
// Do actionLines_halo (Effekseer) vem a ideia de aros repetidos, defasados, convergindo para o centro,
// com um brilho no núcleo que anda em ritmo próprio.
import { Canvas, FRAME, TAU } from "../engine.mjs";

const [PX, PY] = FRAME.pivot;
const INK = "#1f0a2e";

function rings(canvas, phase) {
  // Dois aros entram de fora para dentro, meio ciclo um do outro; abertos no alto, onde passa o pêndulo.
  for (let index = 0; index < 2; index++) {
    const age = (phase + index / 2) % 1;
    const radius = 34 - 12 * age;
    const alpha = Math.min(1, age / 0.2 + 0.25, (1 - age) / 0.2 + 0.25);
    const layer = new Canvas();
    const arc = { from: -0.14, to: 0.64 };
    layer.ring(PX, PY, radius, "#ff9ade", arc);
    layer.ring(PX, PY, radius + 1, "#b23fd0", arc);
    // Dois brilhos giram devagar, em sentidos opostos.
    const glint = (index ? -1 : 1) * 0.12 * Math.sin(TAU * phase);
    for (const at of [0.08, 0.36]) layer.ring(PX, PY, radius, "#fff0fb", { from: at + glint, to: at + glint + 0.07 });
    layer.outline(INK);
    canvas.paste(layer, 0, 0, alpha);
  }
}

const swing = (phase) => 0.72 * Math.sin(TAU * phase);
const bobAt = (angle) => [PX + 25 * Math.sin(angle), -4 + 25 * Math.cos(angle)];

function medal(layer, x, y, phase) {
  layer.disc(x, y, 9, "#b9761e");
  layer.disc(x - 0.6, y - 0.6, 8, "#ffcf4a");
  layer.disc(x, y, 6.2, "#3a1150");
  // Miolo: aros que pulsam para dentro.
  const inner = 5 - 2 * ((phase * 3) % 1);
  layer.ring(x, y, inner, "#ff8ad8");
  layer.disc(x, y, 1.6, "#fff0fb");
  layer.ring(x, y, 7.6, "#fff6c2", { from: 0.55, to: 0.72 });
}

function pendulum(canvas, phase) {
  // Rastro: fantasmas de onde o peso esteve.
  for (const [lag, alpha] of [[0.11, 0.25], [0.055, 0.5]]) {
    const [x, y] = bobAt(swing(phase - lag));
    const ghost = new Canvas();
    ghost.disc(x, y, 7, "#d56ae0");
    canvas.paste(ghost, 0, 0, alpha);
  }
  const [x, y] = bobAt(swing(phase));
  const layer = new Canvas();
  for (let step = 0; step <= 8; step++) {
    const t = step / 8;
    const cx = PX + (x - PX) * t * 0.72;
    const cy = 1 + (y - 1) * t * 0.72;
    layer.disc(cx, cy, 1, step % 2 ? "#c9a04a" : "#ffe9a0");
  }
  medal(layer, x, y, phase);
  layer.disc(PX, 1.5, 2.5, "#ffcf4a");
  layer.outline(INK);
  canvas.paste(layer);
}

export default {
  id: "entranced",
  label: "Transe",
  frames: 24,
  still: 6,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    rings(canvas, phase);
    pendulum(canvas, phase);
    // Olhar preso: duas faíscas seguem o pêndulo com atraso, nas laterais.
    for (const side of [-1, 1]) {
      const lean = Math.sin(TAU * (phase - 0.15));
      canvas.sprite(["..a..", "..b..", "abwba", "..b..", "..a.."], { a: "#c451d8", b: "#ff9ee0", w: "#ffffff" }, PX + side * 29 + Math.round(3 * lean), 24 - side * Math.round(3 * lean));
    }
  },
};
