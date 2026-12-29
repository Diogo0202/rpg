// Indefeso. Guia do Effekseer: 01_AndrewFM01/hit_eff (estalo curto, estilhaços com direção e gravidade),
// aqui na fenda que estala e nas lascas que caem.
// O escudo trinca no alto, parte em dois e as metades caem pelos lados; três miras travam no alvo sem defesa.
import { Canvas, TAU, clamp, easeIn, easeInOut, easeOut, emit, fade, lerp } from "../engine.mjs";

const INK = "#12101c";
const GOLD = ["#8a5a1c", "#d89a2c", "#ffd766", "#fff4c4"];
const BLUE = ["#1d2f66", "#2f4f9c", "#4a76cc", "#86b0ee"];
const RED = { dark: "#8c1428", base: "#f0324a", light: "#ffb0a8" };
const CRACK = [1, 2, 2, 1, 0, -1, -2, -2, -1, 0, 1, 2, 3, 2, 1, 0, -1, -2, -1, 0, 1, 1, 0, -1, 0, 0, 0];
const SNAP = 5;

const halfWidth = (row) => (row < 0 || row > 26 ? 0 : row < 11 ? 13 : 13 * Math.sqrt(Math.max(0, 1 - ((row - 10) / 16.3) ** 2)));

/** Cor do escudo no ponto (x, y) do desenho inteiro: x de -13 a 13, y de 0 a 26. */
function paint(x, y) {
  const half = halfWidth(y);
  if (y < 0 || y > 26 || Math.abs(x) > half) return null;
  const rim = Math.abs(x) > half - 3 || y < 3 || Math.abs(x) > halfWidth(y + 3);
  if (rim) return GOLD[y < 1 || (x < 0 && Math.abs(x) > half - 1.5) ? 3 : x < 0 ? 2 : y > 17 ? 0 : 1];
  if (Math.hypot(x, y - 11) < 4.5) return GOLD[x + y < 9 ? 3 : x + y < 14 ? 2 : 1];
  return BLUE[x < -6 && y < 13 ? 3 : x < 1 ? 2 : y > 17 ? 0 : 1];
}

/** Uma metade, deslocada e girada em torno do próprio meio. */
function half(canvas, side, { x, y, spin, alpha }) {
  const layer = new Canvas();
  const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
  for (let dy = -18; dy <= 18; dy++) for (let dx = -18; dx <= 18; dx++) {
    const u = Math.round(dx * cos + dy * sin + side * 6.5);
    const v = Math.round(-dx * sin + dy * cos + 12);
    const edge = CRACK[v] ?? 0;
    if (side < 0 ? u >= edge : u < edge) continue;
    let color = paint(u, v);
    if (!color) continue;
    // madeira exposta na fratura
    if (Math.abs(u - edge + (side < 0 ? 1 : 0)) < 1) color = "#f3e2c0";
    layer.px(x + dx, y + dy, color);
  }
  layer.outline(INK);
  canvas.paste(layer, 0, 0, alpha);
}

/** Cada ciclo: o escudo surge trincado, treme, parte e cai; o seguinte já vem descendo. */
function shield(canvas, f) {
  const t = (f + 6) % 24; // o quadro parado cai logo depois do estalo
  const fall = clamp((t - SNAP - 2) / 15);
  const jolt = easeOut(clamp((t - SNAP + 1) / 3));
  for (const side of [-1, 1]) {
    const shake = t >= 2 && t < SNAP ? (t % 2 ? 1 : 0) : 0;
    const appear = clamp((t + 1) / 3);
    half(canvas, side, {
      x: 36 + side * (6.5 + 4.5 * jolt + 12 * easeOut(clamp(fall * 1.8))) + shake, // abre antes de cair, longe do rosto
      y: 14 - 3 * (1 - appear) - 2 * Math.sin(Math.PI * clamp((t - SNAP) / 6)) + 52 * easeIn(fall),
      spin: side * (0.22 * jolt + 1.35 * easeInOut(fall)),
      alpha: Math.min(appear, clamp((1 - fall) * 5)),
    });
  }
  // estalo: estrela na fenda e lascas
  const age = t - SNAP;
  if (age >= 0 && age < 3) {
    const layer = new Canvas();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const from = 2 + age * 3;
      const to = from + (i % 2 ? 3 : 6) - age;
      layer.line(36 + Math.cos(a) * from, 14 + Math.sin(a) * from, 36 + Math.cos(a) * to, 14 + Math.sin(a) * to, age ? "#ffd766" : "#fffbe6");
    }
    if (!age) layer.disc(36, 14, 2.5, "#ffffff");
    layer.outline("#7a3410");
    canvas.paste(layer);
  }
  if (age >= 0 && age < 9) for (let i = 0; i < 6; i++) {
    const x = 36 + (i % 2 ? 1 : -1) * (1 + (i % 3) * 0.5) * age;
    const y = 8 + i * 3 - (3 - (i % 3)) * age * 0.7 + 0.35 * age * age;
    const chip = new Canvas();
    chip.sprite(i % 3 ? ["ab", ".b"] : ["a.", "ab", ".b"], { a: GOLD[3], b: GOLD[1] }, x, y);
    chip.outline(INK);
    canvas.paste(chip, 0, 0, fade(age / 9, 0, 0.35));
  }
}

/** Mira: aro, quatro dentes e ponto central; `lock` acende o ponto. */
function reticle(canvas, x, y, radius, lock, spin, alpha) {
  const layer = new Canvas();
  layer.ring(x, y, radius, RED.base, { width: 2 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4 + spin) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    layer.line(x + c * (radius - 2), y + s * (radius - 2), x + c * (radius + 4), y + s * (radius + 4), i === 2 ? RED.light : RED.base);
  }
  if (lock) { layer.disc(x, y, 1.6, RED.light); layer.px(x, y, "#ffffff"); }
  else layer.px(x, y, RED.base);
  layer.outline(INK);
  canvas.paste(layer, 0, 0, alpha);
}

/** Três miras, uma a cada terço de ciclo: entram grandes de fora, desaceleram, travam e somem. */
function sights(canvas, f) {
  [[14, 62, 12], [58, 58, 4], [37, 70, 20]].forEach(([tx, ty, born], index) => {
    const age = ((f - born + 24) % 24) / 24;
    const near = easeOut(clamp(age / 0.45));
    const out = Math.hypot(tx - 36, ty - 50);
    const [ox, oy] = [(tx - 36) / out, (ty - 50) / out];
    const far = 7 * (1 - near) - 2 * easeInOut(clamp((age - 0.55) / 0.3));
    const x = tx + ox * far;
    const y = ty + oy * far;
    const lock = age > 0.45 && age < 0.85;
    reticle(canvas, x, y, lerp(7.5, 4.5, near), lock, (1 - near) * 0.25 + index * 0.02, fade(age, 0.12, 0.15) * 0.75 + 0.25);
    // traço de aproximação
    if (age < 0.4) for (const off of [8, 11]) canvas.line(x + ox * off, y + oy * off, x + ox * (off + 2), y + oy * (off + 2), RED.light, fade(age / 0.4));
  });
}

/** Aro aberto: a proteção falhou, arcos apagados com vãos que respiram. */
function rim(canvas, f) {
  const layer = new Canvas();
  const gap = 0.02 * Math.sin((f / 24) * TAU);
  for (const [from, to] of [[0.08, 0.19], [0.31, 0.44], [0.56, 0.68], [0.82, 0.94]]) layer.ring(36, 50, 22, (t) => (t < 0.5 ? "#8d5566" : "#62394e"), { width: 2, from: from + gap, to: to - gap });
  layer.outline(INK);
  canvas.paste(layer);
}

/** Poeira dourada que desce devagar, o resto do escudo. */
function dust(canvas, frame, frames) {
  emit(canvas, {
    seed: 41, count: 10, life: 20, frame, frames,
    spawn: (random, index) => ({ x: (index % 2 ? 54 : 6) + random() * 12, y: 16 + random() * 40, vy: 0.5 + random() * 0.4, vx: (random() - 0.5) * 0.25 }),
    draw: (c, p) => { c.px(p.x, p.y, GOLD[2], fade(p.age)); c.px(p.x, p.y - 1, GOLD[0], fade(p.age) * 0.75); },
  });
}

export default {
  id: "defenseless",
  label: "Indefeso",
  frames: 24,
  still: 2,
  severity: 4,
  draw(canvas, frame, frames) {
    rim(canvas, frame);
    dust(canvas, frame, frames);
    shield(canvas, frame);
    sights(canvas, frame);
  },
};
