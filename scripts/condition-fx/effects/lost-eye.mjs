/**
 * Olho perdido: órbita vazia cortada por uma cicatriz costurada, que pisca sem nada dentro; uma gota escura escorre.
 * Guia do Effekseer: 01_Pierre02/LossOfBlood (gota que cai com aceleração suavizada, respingos curtos e
 * anel achatado que cresce e some onde ela bate).
 */
import { Canvas, curve, fade, rng } from "../engine.mjs";

const OUT = "#170b10";
const BLOOD = { d: "#3a0610", m: "#6e0f1c", b: "#9c1c28", h: "#d8505a" };
const CX = 36;
const CY = 14;

/** Olho aberto sem globo: pálpebras claras em volta de uma órbita escura. `open` vai de 0 (fechado) a 1. */
function eye(canvas, open) {
  const layer = new Canvas();
  // Cílios de cima, atrás da pálpebra.
  for (const [dx, lean, rise] of [[-13, -4, 3], [-7, -2, 4], [0, 0, 4], [7, 2, 4], [13, 4, 3]]) {
    const y = CY - 7 * open * (1 - (dx / 18) ** 2) - 1;
    layer.line(CX + dx, y, CX + dx + lean, y - rise, "#5b3a34");
  }
  for (let dx = -18; dx <= 18; dx++) {
    const k = Math.max(0, 1 - (dx / 18.5) ** 2);
    const up = Math.round(6.5 * k * open);
    const down = Math.round(6 * k * open + 1.5 * k * (1 - open));
    for (let y = -up - 2; y <= down + 2; y++) {
      let color;
      if (y < -up) color = dx < 6 ? "#f0cfb0" : "#c99a80";
      else if (y > down) color = dx < 6 ? "#b98570" : "#8f6254";
      else if (y <= -up + 1) color = "#14060c"; // sombra da pálpebra
      else color = y > down - 2 ? "#5e1822" : Math.hypot(dx / 1.7, y) < 3.2 * open ? "#050206" : "#2c0a14";
      layer.px(CX + dx, CY + y, color);
    }
  }
  layer.outline(OUT, 1, 100);
  canvas.paste(layer);
}

/** Cicatriz única, da testa à bochecha, com pontos de costura fora do olho. */
function slash(canvas, throb) {
  const layer = new Canvas();
  const points = [[25, 2], [31, 8], [37, 14], [46, 24]];
  layer.ribbon(points, { width: (t) => 1.4 + (2 + throb) * Math.sin(Math.PI * t), color: BLOOD.h });
  layer.ribbon(points, { width: (t) => 0.6 + (0.9 + throb) * Math.sin(Math.PI * t), color: BLOOD.m });
  for (const [x, y] of [[28, 5], [42, 20]]) layer.line(x - 2, y + 2, x + 2, y - 2, "#e8dcc4");
  layer.outline(OUT, 1, 100);
  canvas.paste(layer);
}

/** A gota junta na ponta do talho, estica, cai acelerando e respinga no alto do aro. */
function drop(canvas, frame) {
  const layer = new Canvas();
  const X = 45;
  const bead = [".m.", "hbm", "bbd", ".d."];
  const tear = ["..m..", "..b..", ".hbm.", "hbbbd", "bbbmd", ".ddd."];
  if (frame >= 1 && frame < 4) layer.sprite(["bm", "md"], BLOOD, X, 24);
  if (frame >= 4 && frame < 7) layer.sprite(bead, BLOOD, X, 24);
  if (frame >= 7 && frame < 10) layer.sprite(tear, BLOOD, X, 25);
  if (frame >= 10 && frame < 13) {
    layer.sprite(tear, BLOOD, X, [26, 27, 29][frame - 10]);
    layer.line(X, 22, X, [23, 24, 23][frame - 10], BLOOD.m);
  }
  if (frame >= 13 && frame < 19) {
    const time = frame - 13;
    const alpha = fade(time / 6, 0, 0.45);
    if (time < 2) layer.sprite(["..hbbm..", "dbbbbbmd"], BLOOD, X, 31);
    for (let index = 0; index < 4; index++) {
      const random = rng(400 + index);
      const vx = (index - 1.5) * (1.1 + random() * 0.4);
      const x = X + vx * (time + 1);
      const y = 30 - (1.2 + random()) * time + 0.45 * time * time;
      layer.px(x, y, BLOOD.b, alpha);
      layer.px(x + 1, y, BLOOD.h, alpha);
      layer.px(x, y + 1, BLOOD.d, alpha);
    }
  }
  layer.outline(OUT, 1, 150);
  canvas.paste(layer);
}

/** Correia de couro cruzando o aro, com o tapa-olho sobre um olho e fivela na borda. */
function patch(canvas) {
  const layer = new Canvas();
  layer.line(13, 39, 59, 54, "#a9764c");
  layer.line(13, 40, 59, 55, "#5a3420");
  // Tapa-olho: couro preto liso, com aba de cima reta e fundo redondo.
  layer.sprite([
    ".hhhhhhhhhhhh.",
    "hmmmmmmmmmmmmd",
    "hbbbbbbbbbbbbd",
    "hbllbbbbbbbbbd",
    "hblbbbbbbbbbbd",
    "mbbbbbbbbbbbbd",
    ".mbbbbbbbbbbd.",
    ".mbbbbbbbbbbd.",
    "..mbbbbbbbbd..",
    "...mbbbbbbd...",
    ".....dddd.....",
  ], { h: "#d0a06c", m: "#7a4a2e", b: "#24161a", l: "#6a4c50", d: "#0e0608" }, 43, 49);
  // Fivela de ferro.
  layer.sprite(["hhhm", "h..d", "h..d", "mddd"], { h: "#e6e8ee", m: "#9aa0ad", d: "#555a68" }, 16, 40);
  layer.outline(OUT, 1, 100);
  canvas.paste(layer);
}

export default {
  id: "lost-eye",
  label: "Olho perdido",
  frames: 24,
  still: 7,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    patch(canvas);
    // Piscada pesada: fecha devagar, segura e reabre aos trancos.
    const open = curve([[0, 1], [0.5, 1], [0.64, 0.12], [0.74, 0.12], [0.84, 0.7], [0.9, 0.6], [1, 1]], phase);
    eye(canvas, open);
    slash(canvas, curve([[0, 0], [0.62, 0], [0.72, 1.2], [0.9, 0], [1, 0]], phase));
    drop(canvas, frame);
  },
};
