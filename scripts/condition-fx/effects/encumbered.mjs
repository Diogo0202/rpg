// Sobrecarregado: bigorna amarrada ao aro. Do MonsterRoar (Effekseer) vêm o anel de choque curto que abre e some
// e os tufos de poeira lançados para fora, que freiam e desvanecem depois do impacto.
import { Canvas, FRAME, clamp, curve, easeOut, emit, fade } from "../engine.mjs";

const INK = "#14121c";
const [PX, PY] = FRAME.pivot;
const FRAMES = 24;
const HIT = 7;

/** Altura da base da bigorna: hesita no alto, despenca, assenta no aro e é erguida aos trancos. */
const HEIGHT = [21, 20, 21, 22, 24, 27, 30, 33, 34, 32, 33, 33, 33, 33, 32, 30, 28, 29, 27, 24, 23, 24, 22, 21];
/** Quanto o aro afunda. */
const SINK = [0, 0, 0, 0, 0, 0, 0, 2, 2, 1, 2, 2, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];

/** w = brilho, h = luz alta, l = luz, m = base, s = sombra, d = sombra funda. */
const ANVIL = [
  ".........wwwwwwwwwwwwwwwwwwwwh",
  ".....hhhhhhhhhhhhhhhhhhhhhhhhl",
  "..hhllllllllllllllllllllllllmm",
  "hhlllmmmmmmmmmmmmmmmmmmmmmmmms",
  ".mmmmmmmmmmmmmmmmmmmmmmmmmssss",
  "...sssssssssmmmmmmmmmsssssdd..",
  "......ddddddsssssssssddd......",
  "............hlmmmmsd..........",
  "............hlmmmmsd..........",
  "...........hllmmmmssd.........",
  ".........hhllmmmmmmssdd.......",
  ".......hhhhhhhhhhhhhhhhhl.....",
  ".......lmmmmmmmmmmmmmmsss.....",
  ".......msssssssssssssdddd.....",
];
const METAL = { w: "#f4f7ff", h: "#c3cbdc", l: "#8f99b0", m: "#646d85", s: "#454c62", d: "#2c3042" };

const DROP = ["..o..", "..h..", ".hll.", ".wlm.", "hwlmm", "hllms", ".mms."];
const WATER = { o: "#e8fbff", w: "#ffffff", h: "#bdefff", l: "#72cdf5", m: "#3f9fdc", s: "#2670ac" };

function rim(canvas, sink) {
  const layer = new Canvas();
  layer.ring(PX, PY + sink, 22, (t) => (t > 0.55 && t < 0.95 ? "#9aa0b2" : t < 0.45 ? "#474b5c" : "#6c7184"), { width: 2 });
  layer.ring(PX, PY + sink, 23, "#e4e8f4", { from: 0.6, to: 0.72 });
  layer.outline(INK);
  canvas.paste(layer);
}

/** Cordas do pescoço da bigorna até os rebites: esticadas no alto, frouxas quando o peso assenta. */
function ropes(canvas, bottom, sink) {
  const layer = new Canvas();
  const slack = clamp((bottom - 22) / 11);
  for (const side of [-1, 1]) {
    const from = [PX + side * 4, bottom - 6];
    const to = [PX + side * 21, PY - 8 + sink];
    const points = Array.from({ length: 16 }, (_, step) => {
      const t = step / 15;
      return [from[0] + (to[0] - from[0]) * t + side * Math.sin(t * Math.PI) * 5 * slack, from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 2 * slack];
    });
    layer.ribbon(points, { width: () => 2, color: (t) => (Math.floor(t * 11) % 2 ? "#e2bd7c" : "#a97c45") });
  }
  // Nó no rebite com a ponta solta balançando: deixa claro que é corda amarrada.
  for (const side of [-1, 1]) {
    const x = PX + side * 21;
    const y = PY - 8 + sink;
    layer.line(x, y + 2, x + side * (2 - slack), y + 8, "#a97c45", 1, 2);
    layer.line(x, y + 2, x - side, y + 6, "#e2bd7c", 1);
    layer.disc(x, y, 2.6, "#a97c45");
    layer.disc(x - 0.5, y - 0.8, 1.4, "#e2bd7c");
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function anvil(canvas, bottom, frame) {
  const layer = new Canvas();
  const tremble = frame >= 15 ? [1, -1, 0, 1, -1, 0, 1, -1, 0][frame - 15] : 0;
  const x = PX + tremble;
  const top = bottom - ANVIL.length + 1;
  layer.sprite(ANVIL, METAL, x, top + ANVIL.length / 2);
  // Laçada de corda em volta da cintura e uma lasca na face.
  for (let column = -4; column <= 4; column++) {
    const rope = column % 2 ? "#e2bd7c" : "#a97c45";
    layer.px(x + column - 1, top + 8 + (Math.abs(column) > 2 ? 0 : 1), rope);
    layer.px(x + column - 1, top + 9 + (Math.abs(column) > 2 ? 0 : 1), "#7a5530");
  }
  layer.px(x + 7, top + 2, "#454c62"); layer.px(x + 8, top + 3, "#454c62"); layer.px(x + 8, top + 2, "#f4f7ff");
  layer.outline(INK);
  canvas.paste(layer);
}

/** Riscos de queda dos lados da bigorna e estalos do impacto nas pontas. */
function force(canvas, frame, bottom) {
  if (frame >= 4 && frame <= HIT) for (const [dx, length] of [[-18, 9], [-21, 5], [17, 9], [20, 5]]) {
    const end = bottom - 8;
    const layer = new Canvas();
    layer.line(PX + dx, Math.max(1, end - length - frame + 4), PX + dx, end, "#eef2fc", 1);
    layer.outline("#4a5068");
    canvas.paste(layer);
  }
  if (frame >= HIT && frame < HIT + 4) {
    const age = (frame - HIT) / 4;
    const layer = new Canvas();
    const reach = 2 + 5 * easeOut(age);
    for (const side of [-1, 1]) for (const [dx, dy] of [[0.45, -1], [1, -0.1]]) {
      const x = PX + side * (17 + reach * 0.4);
      const y = 28;
      layer.line(x + side * dx * reach * 0.5, y + dy * reach * 0.5, x + side * dx * (reach + 1), y + dy * (reach + 2), "#ffe7a6", 1);
    }
    layer.outline("#5a3a10");
    canvas.paste(layer, 0, 0, 1 - age * 0.5);
  }
}

/** Nuvem de poeira: tufos fundidos num só volume, contornados juntos e claros por cima. */
function cloud(layer, x, y, size) {
  const lobes = [[-4, 1, 2.6], [0, -1, 3.8], [4, 0.5, 3], [7.5, 2, 1.8]];
  for (const [tone, shift, shrink] of [["#8c7454", 0, 1], ["#bda47c", -0.8, 0.8], ["#eadbb8", -1.7, 0.42]]) {
    for (const [dx, dy, r] of lobes) layer.disc(x + dx * size, y + dy * size + shift * size, Math.max(0.6, r * size * shrink), tone);
  }
}

/** Poeira na base no instante do peso: sai para os lados, freia e se desfaz. */
function dust(canvas, frame, frames) {
  const time = (frame - HIT + frames) % frames;
  if (time > 11) return;
  const age = time / 11;
  const layer = new Canvas();
  const size = curve([[0, 0.55], [0.3, 1.15], [1, 0.45], [1.01, 0.45]], age);
  for (const side of [-1, 1]) {
    const own = new Canvas();
    cloud(own, PX + 13 + 12 * easeOut(age), 75 - 4 * easeOut(age), size);
    cloud(own, PX + 4 + 9 * easeOut(age), 77 - easeOut(age), size * 0.7);
    // Espelha o lado esquerdo.
    for (let y = 0; y < own.height; y++) for (let x = 0; x < own.width; x++) {
      const at = (y * own.width + x) * 4;
      if (own.data[at + 3]) layer.px(side > 0 ? x : 2 * PX - x, y, [own.data[at], own.data[at + 1], own.data[at + 2]]);
    }
    layer.sprite(["hm", "ms"], { h: "#c9b28a", m: "#8c7454", s: "#57442f" }, PX + side * (18 + 14 * age), 72 - 18 * age + 19 * age * age);
  }
  layer.outline("#3d3020", 0.75);
  canvas.paste(layer, 0, 0, fade(age, 0, 0.55));
}

function sweat(canvas, frame, frames) {
  // Dois gotejos por volta de cada lado, em tempos alternados.
  for (const [seed, offset, x, y] of [[1, 0, 14, 40], [2, 12, 58, 42], [3, 6, 61, 33], [4, 18, 11, 33]]) {
    emit(canvas, {
      seed, count: 1, life: 11, frame: (frame - offset + frames) % frames, frames,
      spawn: () => ({ x, y, vx: x < PX ? -0.35 : 0.35, vy: -0.5, ay: 0.3 }),
      draw: (target, p) => {
        const layer = new Canvas();
        layer.sprite(DROP, WATER, p.x, p.y);
        layer.outline("#103a5c");
        target.paste(layer, 0, 0, fade(p.age, 0.1, 0.25));
      },
    });
  }
}

export default {
  id: "encumbered",
  label: "Sobrecarregado",
  frames: FRAMES,
  still: 11,
  severity: 2,
  draw(canvas, frame, frames) {
    const bottom = HEIGHT[frame];
    const sink = SINK[frame];
    rim(canvas, sink);
    dust(canvas, frame, frames);
    ropes(canvas, bottom, sink);
    anvil(canvas, bottom, frame);
    force(canvas, frame, bottom);
    sweat(canvas, frame, frames);
  },
};
