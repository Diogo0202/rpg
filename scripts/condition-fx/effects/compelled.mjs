// Compelido: mão espectral puxa uma guia de luz presa à coleira, sempre para o mesmo lado.
// Guia: smallTexturesRibbon do Effekseer. Dele vêm as fitas finas que ondulam atrás de um ponto que se move
// (aqui o braço que se desfaz) e a cauda que afina; os pulsos correm a guia em ritmo próprio.
import { Canvas, FRAME, TAU, curve, emit, fade, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#1f0a2e";
const [DX, DY] = [0.84, -0.54]; // direção do puxão

// Punho fechado de perfil: polegar por cima, quatro dedos separados por sulcos e punho com bracelete.
const HAND = [
  ".......hhhhhh.........",
  ".....hhllllllhh.......",
  "...hhllllllllllhh.....",
  "..hllllllllllllllhcc..",
  "..hlllsssssshlllllcwc.",
  ".dddddddddddslllllcwcc",
  "hhhhhhhhhdlllllllscwcc",
  "hllllllssdlllllllscwcc",
  ".dddddddddllllllsscwcc",
  "hhhhhhhhhdllllllsscwc.",
  "hllllllssdllllsss.cc..",
  ".dddddddddlllsss......",
  "hhhhhhhhhdssss........",
  "hllllllssds...........",
  ".ddddddddd............",
  ".hhhhhhhhd............",
  ".slllllsd.............",
  "..dddddd..............",
];
const GHOST = { h: "#fbf0ff", l: "#c79bf2", s: "#8c5cc4", d: "#3d1a63", c: "#ee62d6", w: "#ffd6f6" };

// Estica a mão para trás (folga), dá o puxão e segura.
const PULL = [[0, 0], [0.22, -3.5], [0.3, -3.5], [0.45, 3], [0.55, 1.6], [0.68, 2.6], [1, 0]];

/** Coleira: aro de luz em volta do retrato, arrastado 1-2 px na direção do puxão. */
function collar(canvas, ox, oy) {
  const layer = new Canvas();
  layer.ring(CX + ox, CY + oy, 22, "#a32a9c", { width: 3 });
  layer.ring(CX + ox, CY + oy, 23, "#ee62d6");
  layer.ring(CX + ox, CY + oy, 23, "#ffd6f6", { from: 0.54, to: 0.72 });
  for (const turn of [0.08, 0.25, 0.42, 0.92]) {
    const x = CX + ox + Math.cos(turn * TAU) * 23;
    const y = CY + oy + Math.sin(turn * TAU) * 23;
    layer.sprite([".w.", "wpw", ".w."], { w: "#ffd6f6", p: "#7a1c78" }, x, y);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Braço que some em fiapos para fora do quadro. */
function arm(canvas, x, y, phase) {
  for (const [offset, width, color, alpha] of [[0, 10, "#8c5cc4", 1], [-4, 3, "#c79bf2", 0.75], [5, 3, "#8c5cc4", 0.75]]) {
    const layer = new Canvas();
    const points = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13;
      const wave = Math.sin(t * 7 - TAU * phase * 2 + offset) * 2.4 * t;
      return [x + 8 + t * 14, y - 3 - t * 9 + offset * t + wave];
    });
    layer.ribbon(points, { width: (t) => width * (1 - 0.75 * t), color, alpha: (t) => alpha * (1 - 0.6 * t * t) });
    layer.outline(INK, 0.5, 190);
    canvas.paste(layer);
  }
}

export default {
  id: "compelled",
  label: "Compelido",
  frames: 24,
  still: 11,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    const pull = curve(PULL, phase);
    const tug = Math.max(0, pull) * 0.6;
    const ox = Math.round(DX * tug);
    const oy = Math.round(DY * tug);
    const hx = Math.round(51 + DX * pull);
    const hy = Math.round(15 + DY * pull);

    collar(canvas, ox, oy);

    // Guia: do fecho na coleira até a mão; faz barriga quando frouxa.
    const from = [CX + ox - 17, CY + oy - 15];
    const to = [hx - 6, hy + 3];
    const slack = Math.max(0, -pull) * 0.7 + Math.max(0, 1 - pull) * 0.3;
    const at = (t) => [lerp(from[0], to[0], t) + Math.sin(Math.PI * t) * slack * 0.5, lerp(from[1], to[1], t) + Math.sin(Math.PI * t) * slack];
    const points = Array.from({ length: 24 }, (_, i) => at(i / 23));
    const leash = new Canvas();
    leash.ribbon(points, { width: () => 3.4, color: "#ee62d6" });
    leash.ribbon(points, { width: () => 1.2, color: "#ffe3fa" });
    // Dois nós de luz correm até a mão.
    for (const start of [0, 0.5]) {
      const [x, y] = at((phase * 2 + start) % 1);
      leash.disc(x, y, 2.4, "#ff9be8");
      leash.disc(x, y, 1.2, "#ffffff");
    }
    leash.disc(...from, 3.4, "#ffd6f6");
    leash.disc(...from, 1.4, "#7a1c78");
    leash.outline(INK);
    canvas.paste(leash);

    arm(canvas, hx, hy, phase);
    const hand = new Canvas();
    hand.sprite(HAND, GHOST, hx, hy);
    hand.outline(INK);
    canvas.paste(hand);

    // Setas curtas marcham na direção do puxão.
    emit(canvas, {
      seed: 3, count: 2, life: 20, frame, frames,
      spawn: () => ({ x: 56, y: 74, vx: DX * 0.85, vy: DY * 0.85 }),
      draw: (target, p) => {
        const layer = new Canvas();
        for (let k = 0; k < 3; k++) {
          layer.line(p.x - 7, p.y + k, p.x - k, p.y + k, k ? "#ee62d6" : "#ffd6f6");
          layer.line(p.x - k, p.y + k, p.x - k, p.y + 7, k ? "#ee62d6" : "#ffd6f6");
        }
        layer.outline(INK);
        target.paste(layer, 0, 0, fade(p.age, 0.2, 0.3));
      },
    });
  },
};
