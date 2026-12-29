// Fatigado. Guia: 01_NextSoft01/HealPotion1 do Effekseer (camada "もわ": tufos que nascem um a um, incham e
// somem devagar). Aqui viram o bafo curto; o suor escorre em outro ritmo e a bateria pela metade pesa no alto.
import { Canvas, curve, fade, lerp } from "../engine.mjs";

const INK = "#201408";
const AMBER = ["#fff0a8", "#ffc22e", "#c97a10"];

const DROP = [
  "...h...",
  "...h...",
  "..hll..",
  "..hll..",
  ".hllll.",
  "hwlllls",
  "hwlllls",
  "hlllsss",
  ".lllss.",
  "..sss..",
];
const WATER = { h: "#d8f4ff", w: "#ffffff", l: "#6cc4f4", s: "#2a78c0" };

/** Bateria de quatro células: duas cheias e a segunda oscilando com o fôlego. */
function battery(canvas, breath, dy) {
  const own = new Canvas();
  for (let x = 0; x < 34; x++) {
    const top = 5 + dy;
    for (let y = 0; y < 17; y++) {
      const corner = (x === 0 || x === 33) && (y === 0 || y === 16);
      if (corner) continue;
      const frame = x < 3 || x > 30 || y < 3 || y > 13;
      own.px(18 + x, top + y, frame ? (y < 2 || x < 1 ? "#f2f5fa" : y > 14 || x > 31 ? "#6c7488" : "#b9c1d2") : "#2b2620");
    }
  }
  const nub = 5 + dy;
  for (let y = 5; y < 12; y++) for (let x = 52; x < 55; x++) own.px(x, nub + y, y < 7 ? "#f2f5fa" : y > 9 ? "#6c7488" : "#b9c1d2");
  // Células: a segunda perde nível quando solta o ar e recupera ao puxar.
  [1, lerp(0.35, 1, breath), 0, 0].forEach((level, cell) => {
    const left = 22 + cell * 7;
    const top = 9 + dy;
    const rows = Math.round(level * 9);
    for (let y = 0; y < 9; y++) for (let x = 0; x < 5; x++) {
      if (y >= 9 - rows) own.px(left + x, top + y, y === 9 - rows || x === 0 ? AMBER[0] : y > 6 || x === 4 ? AMBER[2] : AMBER[1]);
      else if (cell < 2) own.px(left + x, top + y, "#4a3a18");
    }
  });
  own.outline(INK);
  canvas.paste(own);
}

function drop(canvas, side, phase) {
  // Junta na têmpora, escorre acelerando e some.
  const t = phase % 1;
  if (t > 0.86) return;
  const own = new Canvas();
  const y = curve([[0, 31], [0.3, 34], [0.86, 57], [1, 57]], t);
  const x = 36 + side * (22 + Math.sin(Math.min(1, t / 0.86) * Math.PI) * 4);
  if (t < 0.12) own.sprite([".h.", "hwl", ".s."], WATER, x, y);
  else own.sprite(DROP, WATER, x, y, { flip: side > 0 });
  own.outline(INK);
  canvas.paste(own, 0, 0, fade(t / 0.86, 0, 0.18));
}

/** Bafo: três bolotas que saem de lado, abaixo do queixo, incham e sobem um pouco. */
function puff(canvas, phase, side) {
  const t = (phase % 1) / 0.75;
  if (t >= 1) return;
  const own = new Canvas();
  const go = 1 - (1 - t) ** 2;
  const x = 36 + side * (8 + 17 * go);
  const y = 70 + 4 * go - 3 * t * t;
  const size = lerp(2, 5.8, go) * (t > 0.7 ? 1 - (t - 0.7) : 1);
  for (const [dx, dy, r] of [[-side * 5, 1, 0.55], [0, 0, 1], [side * 3, -3, 0.7], [side * 4, 2, 0.6]]) {
    own.disc(x + dx * go, y + dy * go, size * r, "#b8c6dc");
    own.disc(x + dx * go - 0.5, y + dy * go - 0.8, size * r * 0.68, "#f4f8ff");
  }
  // Riscos de ar no rastro, vindos da boca.
  for (const [dy, long] of [[-2, 4], [2, 6]]) own.line(x - side * (size + 2), y + dy - 2, x - side * (size + 2 + long * (1 - t)), y + dy - 4, "#e4ecfa");
  own.outline("#45536e");
  canvas.paste(own, 0, 0, fade(t, 0.06, 0.4));
}

/** Aro morno e cansado, mais grosso embaixo. */
function rim(canvas, dy) {
  const own = new Canvas();
  own.ring(36, 50 + dy, 22, "#a8741c", { width: 2 });
  own.ring(36, 50 + dy, 23, "#e8b44a", { from: 0.55, to: 0.95 });
  own.ring(36, 50 + dy, 23, "#74480e", { from: 0.08, to: 0.42 });
  own.outline(INK);
  canvas.paste(own);
}

export default {
  id: "fatigued",
  label: "Fatigado",
  frames: 24,
  still: 4,
  severity: 1,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Dois fôlegos por volta: puxa devagar, solta e cai.
    const breath = curve([[0, 1], [0.12, 0.2], [0.22, 0], [0.45, 1], [0.5, 1], [0.62, 0.2], [0.72, 0], [0.95, 1], [1, 1]], phase);
    const sag = Math.round((1 - breath) * 2);
    rim(canvas, sag > 1 ? 1 : 0);
    battery(canvas, breath, sag);
    drop(canvas, -1, phase + 0.3);
    drop(canvas, 1, phase + 0.8);
    puff(canvas, phase * 2 + 0.95, 1);
    puff(canvas, phase * 2 + 0.45, -1);
  },
};
