// Armadura avariada. Do Effekseer (01_NextSoft01/MagicShield: muitos aros curtos, defasados, que surgem e somem
// rápido em volta do protegido) veio o aro feito de peças independentes, cada uma no seu ritmo — aqui quebradas:
// faltam placas, outras tremem e caem com gravidade. Escudo de aço rachando no topo, faíscas, rebite que salta.
import { Canvas, TAU, clamp, curve, fade, lerp } from "../engine.mjs";

const INK = "#0d1016";
const STEEL = ["#2b3442", "#526074", "#8697ad", "#c3d2e2", "#f6fbff"];
const SPARK = ["#fff6c8", "#ffc94a", "#e9701f"];
const CRACK = [2, 1, 0, 0, 1, 2, 3, 2, 0, -2, -3, -2, 0, 1, 2, 2, 0, -2, -2, -1, 0, 1, 1, 0, 0];
const SNAP = 7;

const halfWidth = (row) => (row === 0 ? 11.5 : row < 11 ? 13 : 13 * Math.sqrt(Math.max(0, 1 - ((row - 10) / 15.2) ** 2)));

/** Cor do aço em (x, y) do escudo, x de -11 a 11, y de 0 a 24. */
function plate(x, y, glint) {
  const half = halfWidth(y);
  if (Math.abs(x) > half) return null;
  // lasca arrancada do canto
  if (x - y * 1.1 > 7 && y < 7) return null;
  const edge = Math.abs(x) > half - 2 || y < 2 || halfWidth(y + 2) < Math.abs(x);
  let tone = edge ? (x < 0 ? 3 : 1) : x < 1 ? 2 : x < 6 ? 1 : 0;
  if (!edge && x >= -9 && x <= -7 && y < 14) tone = 3;
  if (edge && y < 1) tone = 3;
  const sweep = x + y * 0.7 - glint;
  if (sweep >= 0 && sweep < 3) tone = Math.min(4, tone + (sweep < 1.5 ? 2 : 1));
  return STEEL[tone];
}

function rivet(layer, x, y) {
  layer.px(x, y, STEEL[4]); layer.px(x + 1, y, STEEL[2]); layer.px(x, y + 1, STEEL[2]); layer.px(x + 1, y + 1, INK);
}

function shield(canvas, f) {
  const layer = new Canvas();
  // fecha devagar sob tensão, treme, estala e assenta aberto
  const open = curve([[0, 3], [4 / 24, 2], [6 / 24, 2], [SNAP / 24, 6.5], [9 / 24, 4.6], [11 / 24, 5.4], [16 / 24, 4.6], [1, 3]], f / 24);
  const shake = f >= 3 && f < SNAP ? (f % 2 ? 1 : -1) : 0;
  const kick = f === SNAP ? 1 : 0;
  const glint = f >= 12 && f <= 21 ? lerp(-18, 32, (f - 12) / 9) : -99;
  const top = 1 + kick;
  const place = (x, y) => {
    const right = x > CRACK[y];
    const gap = open * (1 - (y / 24) * 0.75);
    const shift = right ? Math.ceil(gap / 2) : -Math.floor(gap / 2);
    return [36 + x + shift + shake, top + y + (right && open > 3.5 && y < 14 ? 1 : 0)];
  };
  for (let y = 0; y <= 24; y++) for (let x = -13; x <= 13; x++) {
    let color = plate(x, y, glint);
    if (!color) continue;
    if (x === CRACK[y]) color = STEEL[0];
    if (x === CRACK[y] + 1) color = STEEL[4];
    layer.px(...place(x, y), color);
  }
  // rachaduras menores
  for (const [x, y] of [[-2, 9], [-3, 10], [-4, 10], [-5, 11], [3, 15], [4, 15], [5, 16], [6, 16], [5, 17]]) if (plate(x, y, -99)) { layer.px(...place(x, y), INK); const [a, b] = place(x, y + 1); layer.px(a, b, STEEL[3]); }
  rivet(layer, ...place(-10, 3));
  rivet(layer, ...place(-8, 14));
  rivet(layer, ...place(7, 14));
  // o rebite do canto treme e salta no estalo
  const [rx, ry] = place(9, 8);
  if (f < SNAP) rivet(layer, rx, ry - (f === 5 ? 1 : 0));
  else { layer.px(rx, ry, INK); layer.px(rx + 1, ry, INK); layer.px(rx, ry + 1, INK); layer.px(rx + 1, ry + 1, STEEL[3]); }
  layer.outline(INK);
  canvas.paste(layer);
}

function debris(canvas, f) {
  const layer = new Canvas();
  const t = f - SNAP;
  // rebite saltando
  if (t >= 0 && t <= 12) {
    const x = 46 + 2.1 * t;
    const y = 9 - 3 * t + 0.42 * t * t;
    layer.disc(x, y, 1.6, STEEL[2]);
    layer.px(x - 1, y - 1, STEEL[4]); layer.px(x + (t % 2), y + 1, STEEL[0]);
  }
  // cacos que descolam da rachadura e caem girando
  for (const [born, x0, y0, vx, vy, size] of [[SNAP, 28, 8, -2.3, -1.6, 4], [SNAP + 1, 46, 17, 2.4, -1.4, 3], [SNAP + 2, 27, 21, -2.6, -0.8, 2.5]]) {
    const age = f - born;
    if (age < 0 || age > 8) continue;
    const x = x0 + vx * age;
    const y = y0 + vy * age + 0.33 * age * age;
    const a = age * 0.9 + born;
    const pts = [0, 0.36, 0.68].map((k) => [x + Math.cos(a + k * TAU) * size, y + Math.sin(a + k * TAU) * size * 0.85]);
    fill(layer, pts, age % 4 < 2 ? STEEL[2] : STEEL[1]);
    layer.line(...pts[0], ...pts[1], STEEL[4]);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function fill(layer, points, color) {
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const xs = [];
    points.forEach((a, i) => { const b = points[(i + 1) % points.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); });
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]); x++) layer.px(x, y, color);
  }
}

/** Placa curva do aro: setor entre os raios 21 e 26, deslocado e girado em torno do próprio meio. */
function segment(canvas, mid, { dx = 0, dy = 0, spin = 0, alpha = 1, glint = false } = {}) {
  const layer = new Canvas();
  const half = 0.036;
  const cx = 36 + Math.cos(mid * TAU) * 23.5;
  const cy = 50 + Math.sin(mid * TAU) * 23.5;
  const lit = -Math.cos((mid - 0.625) * TAU);
  const base = lit < -0.4 ? 3 : lit < 0.4 ? 2 : 1;
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
    const u = x * Math.cos(spin) + y * Math.sin(spin) + cx - 36;
    const v = -x * Math.sin(spin) + y * Math.cos(spin) + cy - 50;
    const r = Math.hypot(u, v);
    const da = ((Math.atan2(v, u) / TAU - mid + 1.5) % 1) - 0.5;
    if (r < 21 || r > 26 || Math.abs(da) > half) continue;
    let tone = r > 24.6 ? base - 1 : r < 22.3 ? base + 1 : base;
    if (glint) tone += 2;
    if (r > 22.4 && r < 24.4 && Math.abs(da) < 0.007) tone = 4;
    layer.px(cx + x + dx, cy + y + dy, STEEL[clamp(tone, 0, 4)]);
  }
  layer.outline(INK);
  canvas.paste(layer, 0, 0, alpha);
}

// placas fixas (há buracos em 0.875, 0.125 e 0.46) e soltas: [ângulo, quadro em que cai, lado]
const FIXED = [0.042, 0.208, 0.292, 0.375, 0.54, 0.625, 0.692, 0.808];
const LOOSE = [[0.958, 8, 1], [0.458, 20, -1]];

function rim(canvas, f) {
  const sweep = f >= 12 ? (f - 12) / 14 : -1;
  FIXED.forEach((mid, i) => segment(canvas, mid, {
    glint: sweep >= 0 && Math.abs(((mid - 0.55 + 1) % 1) - sweep) < 0.06,
    dy: f === SNAP + (i % 2) ? 1 : 0,
  }));
  for (const [mid, drop, side] of LOOSE) {
    const age = (((f - drop) % 24) + 24) % 24; // 0 = solta
    if (age < 10) segment(canvas, mid, { dx: side * age * 0.7, dy: -1.4 * age + 0.48 * age * age, spin: side * age * 0.32, alpha: age < 7 ? 1 : (10 - age) / 4 });
    else if (age >= 14) {
      // presa por um rebite: volta ao lugar pendurada e treme cada vez mais
      const tremble = age > 18 ? (age % 2 ? 1 : -1) : 0;
      segment(canvas, mid, { dx: side * (tremble * 0.8 + 1), dy: 1, spin: side * 0.22 + tremble * 0.1, alpha: clamp((age - 13) / 4) });
    }
  }
  // bordas partidas nos buracos
  for (const [a, r] of [[0.84, 23], [0.91, 24], [0.09, 22], [0.16, 24]]) {
    const x = 36 + Math.cos(a * TAU) * r;
    const y = 50 + Math.sin(a * TAU) * r;
    canvas.px(x, y, INK); canvas.px(x + 1, y, STEEL[3]); canvas.px(x, y + 1, STEEL[1]);
  }
}

function sparks(canvas, f) {
  for (const [born, x, y, seed, count] of [[SNAP, 36, 9, 5, 11], [8, 55, 45, 9, 6], [20, 14, 56, 13, 6], [17, 53, 67, 21, 4]]) {
    const age = (f - born + 24) % 24;
    if (age > 4) continue;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + seed + (i % 3) * 0.2;
      const speed = 2.4 + ((i * 7) % 5) * 0.45;
      const at = (t) => [x + Math.cos(a) * speed * t, y + Math.sin(a) * speed * t * 0.8 + 0.2 * t * t];
      const head = at(age + 1);
      canvas.line(...at(age + 0.1), ...head, age < 2 ? SPARK[1] : SPARK[2], fade(age / 5, 0, 0.5));
      if (age < 3) canvas.px(...head, SPARK[0]);
    }
    if (age === 0) canvas.sprite(["...o...", "...y...", "..yWy..", "oyWWWyo", "..yWy..", "...y...", "...o..."], { W: SPARK[0], y: SPARK[1], o: SPARK[2] }, x, y);
  }
}

export default {
  id: "broken-armor",
  label: "Armadura avariada",
  frames: 24,
  still: 14,
  severity: 3,
  draw(canvas, f) {
    rim(canvas, f);
    shield(canvas, f);
    debris(canvas, f);
    sparks(canvas, f);
  },
};
