// Debilitado: a coluna de energia está vazia, rachada e se esfarela; sobra só um fundo vermelho que mal pulsa.
// Do LossOfBlood (Effekseer) veio a ideia de camadas em ritmos diferentes: pedaços pesados caindo com gravidade,
// poeira lenta que incha ao pousar e cinza miúda solta.
import { Canvas, FRAME, TAU, curve, emit, fade, lerp, pulse } from "../engine.mjs";

const INK = "#120d18";
const [PX, PY] = FRAME.pivot;
const STONE = { hi: "#e4dcea", light: "#ab9fb8", base: "#776a86", dark: "#463c55" };

/** Perfil quebrado do topo do vidro: altura por coluna (a quina direita caiu). */
const BREAK = [0, 1, 0, 2, 1, 4, 3, 7, 10, 9, 13, 16, 15, 18];

function crack(layer, points) {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    layer.line(x0 + 1, y0, x1 + 1, y1, STONE.hi);
    layer.line(x0, y0, x1, y1, INK);
  }
}

/** Coluna de medição: 14 px de vidro entre duas tampas de pedra. `sag` é o baque que a assenta. */
function column(canvas, phase, sag) {
  const layer = new Canvas();
  const left = 52;
  const top = 13 + sag;
  const bottom = 70;
  for (let i = 0; i < BREAK.length; i++) {
    const x = left + i;
    for (let y = top + BREAK[i]; y <= bottom; y++) {
      const edge = i === 0 || i === BREAK.length - 1;
      // Vidro vazio: escuro, com um reflexo vertical à esquerda.
      const color = edge ? STONE.base : i === 1 ? STONE.dark : i === 3 ? "#5a5270" : i === 4 ? "#3a3350" : "#241e33";
      layer.px(x, y, color);
    }
    layer.px(x, top + BREAK[i], STONE.hi);
    if (BREAK[i] > 3) layer.px(x, top + BREAK[i] + 1, STONE.light);
  }
  // Marcas dos níveis que já não acendem.
  for (let level = 0; level < 4; level++) {
    const y = 27 + level * 11 + (level < 2 ? sag : 0);
    for (let i = 1; i < 7; i++) if (BREAK[i] + top < y) { layer.px(left + i, y, STONE.light); layer.px(left + i, y + 1, STONE.dark); }
  }
  // Resto de energia no fundo, respirando devagar.
  const glow = pulse(phase);
  const level = Math.round(lerp(63, 65, 1 - glow));
  for (let y = level; y <= bottom; y++) for (let x = left + 1; x < left + 13; x++) layer.px(x, y, y === level ? "#ff9a8a" : x < left + 4 ? "#e0455a" : y > 67 ? "#6e1830" : "#a82842");
  if (glow > 0.6) { layer.px(left + 3, level + 2, "#ffd2c2"); layer.px(left + 4, level + 2, "#ffd2c2"); }
  crack(layer, [[left + 9, top + 11], [left + 5, 35], [left + 8, 40], [left + 3, 48], [left + 6, 53], [left + 4, 60]]);
  crack(layer, [[left + 8, 40], [left + 12, 45]]);
  crack(layer, [[left + 3, 48], [left + 1, 46]]);
  // Tampas: a de cima ficou só na metade esquerda.
  const cap = (x0, x1, y0, height) => {
    for (let y = 0; y < height; y++) for (let x = x0; x <= x1; x++) layer.px(x, y0 + y, y === 0 ? STONE.hi : y === 1 ? STONE.light : y === height - 1 ? STONE.dark : STONE.base);
  };
  cap(left - 2, left + 5, top - 5, 5);
  layer.px(left + 6, top - 4, STONE.base);
  layer.px(left + 6, top - 3, STONE.base);
  layer.px(left + 7, top - 3, STONE.dark);
  cap(left - 3, left + 16, 71, 6);
  layer.line(left + 9, 71, left + 7, 76, INK);
  layer.outline(INK);
  canvas.paste(layer);
}

const CHUNKS = [
  ["hhl.", "hllbb", "lbbbd", ".bdd."],
  [".hl", "hlbd", "lbd.", ".d.."],
  ["hl", "lbd", ".d."],
];
const ROCK = { h: STONE.hi, l: STONE.light, b: STONE.base, d: STONE.dark };

/** Pedaços que se soltam, aceleram e viram poeira no chão. */
function debris(canvas, frame) {
  [[0, 66, 22, 3, 0], [8, 69, 12, -1, 1], [15, 66, 36, 2, 0]].forEach(([born, x, y, drift, art]) => {
    const time = (frame - born + 24) % 24;
    const t = time / 14;
    if (time < 14) {
      // Treme um instante antes de cair.
      const fall = time < 3 ? 0 : ((time - 3) / 10) ** 2;
      const layer = new Canvas();
      layer.sprite(CHUNKS[art], ROCK, x + drift * fall + (time < 3 ? time % 2 : 0), lerp(y, 75, Math.min(1, fall)), { flip: time % 8 >= 4 });
      layer.outline(INK);
      canvas.paste(layer, 0, 0, fade(t, 0, 0.12));
    }
    const since = (time - 13 + 24) % 24;
    if (since < 8) {
      const age = since / 8;
      const cx = x + drift;
      for (const side of [-1, 1]) {
        canvas.disc(cx + side * (2 + 4 * age), 77 - 2 * age, lerp(2.6, 1.2, age), STONE.light, fade(age, 0.1, 0.7));
        canvas.px(cx + side * (4 + 6 * age), 75 - 5 * age + 4 * age * age, STONE.hi, fade(age, 0, 0.5));
      }
    }
  });
}

/** Entulho já acumulado ao pé da coluna. */
function rubble(canvas) {
  const layer = new Canvas();
  for (const [x, y, art, flip] of [[45, 78, 0, false], [50, 79, 1, true], [40, 80, 2, false], [70, 79, 1, false]]) layer.sprite(CHUNKS[art], ROCK, x, y, { flip });
  layer.outline(INK);
  canvas.paste(layer);
}

/** Aro gasto do lado esquerdo, que perde lascas. */
function rim(canvas, sag) {
  const layer = new Canvas();
  for (const [from, to, drop] of [[0.27, 0.34, 1], [0.37, 0.47, 0], [0.5, 0.56, 1], [0.6, 0.71, 0]]) {
    layer.ring(PX, PY + drop * (1 + sag), 22, STONE.base, { from, to, width: 2 });
    layer.ring(PX, PY + drop * (1 + sag), 23, STONE.light, { from: from + 0.01, to: to - 0.03 });
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function ash(canvas, frame, frames) {
  emit(canvas, {
    seed: 31, count: 9, life: 20, frame, frames,
    spawn: (random) => ({ x: 8 + random() * 14, y: 36 + random() * 30, vx: -0.15 - random() * 0.15, vy: 0.25, ay: 0.025, size: random() }),
    draw: (c, p) => {
      const layer = new Canvas();
      const x = p.x - Math.sin(p.age * TAU + p.index) * 1.5;
      layer.px(x, p.y, STONE.hi);
      layer.px(x, p.y + 1, STONE.base);
      if (p.size > 0.5) { layer.px(x + 1, p.y, STONE.light); layer.px(x + 1, p.y + 1, STONE.dark); }
      layer.outline(INK);
      c.paste(layer, 0, 0, fade(p.age, 0.15, 0.35));
    },
  });
}

export default {
  id: "debilitated",
  label: "Debilitado",
  frames: 24,
  still: 8,
  severity: 5,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    const sag = Math.round(curve([[0, 0], [0.35, 0], [0.42, 2], [0.55, 2], [0.95, 0], [1, 0]], phase));
    rim(canvas, sag);
    ash(canvas, frame, frames);
    column(canvas, phase, sag);
    rubble(canvas);
    debris(canvas, frame);
  },
};
