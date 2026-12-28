// Vomitando. Guia Effekseer: 01_NextSoft01/MagicWater (gotas lançadas com velocidade e gravidade, em vários
// tamanhos e atrasos escalonados, que sobem, fazem arco e caem). Aqui: carinha incha, solta o jato e murcha.
import { Canvas, TAU, clamp, curve, easeOut, lerp, rng } from "../engine.mjs";

const OUT = "#17200f";
const SKIN = ["#55752f", "#7f9e3c", "#a9c456", "#d0e27c", "#eef7b4"];
const GOO = ["#3f6b1f", "#6b9a24", "#9cc62f", "#cfe84e", "#f1ffa8"];
const FX = 25, FY = 14;
const JET_START = 10;
/** Boca durante o jato; fixa, para a fita não sacudir. */
const MOUTH = [32, 19];

/** Trajetória do jato: sai da boca para a direita, sobe um pouco e despenca. u vai de 0 (boca) a 1 (chão). */
const path = (u, mouth) => [
  mouth[0] + 37 * u - 4 * u * u,
  mouth[1] - 24 * u + 82 * u * u,
];

function face(canvas, frame) {
  const phase = frame / 24;
  // inchaço: cresce devagar, treme no auge, esvazia no jato e assenta com um rebote
  const puff = curve([[0, 0], [0.1, 0.1], [0.3, 0.75], [0.4, 1], [0.46, 0.35], [0.62, 0.05], [0.8, -0.15], [0.9, 0.05], [1, 0]], phase);
  const spew = frame >= JET_START && frame <= 17;
  const shake = frame >= 6 && frame < JET_START ? (frame % 2 ? 1 : 0) : 0;
  const lean = curve([[0, 0], [0.3, -1.5], [0.4, -2], [0.47, 1.6], [0.65, 1], [0.85, 0], [1, 0]], phase);
  const cx = Math.round(FX + lean + shake);
  const cy = Math.round(FY - curve([[0, 0], [0.38, 1.4], [0.46, -0.6], [0.7, 0], [1, 0]], phase));
  const rx = 9.8 + puff * 0.4;
  const ry = 9.8 - puff * 0.3;
  const blobs = [[cx, cy, rx, ry]];
  const layer = new Canvas();
  for (let y = 0; y < 30; y++) for (let x = 0; x < 50; x++) {
    if (!blobs.some(([bx, by, a, b]) => ((x - bx) / a) ** 2 + ((y - by) / b) ** 2 <= 1)) continue;
    const light = -((x - cx) / rx) * 0.55 - ((y - cy) / ry) * 0.8;
    let tone = light > 0.62 ? 3 : light > -0.15 ? 2 : light > -0.7 ? 1 : 0;
    // testa enjoada: mais escura em cima, como quem passa mal
    if (y < cy - ry * 0.55 && (x + y) % 2 === 0 && tone === 2) tone = 1;
    layer.px(x, y, SKIN[tone]);
  }
  layer.px(cx - 6, cy - 4, SKIN[4]); layer.px(cx - 5, cy - 5, SKIN[4]); layer.px(cx - 4, cy - 6, SKIN[4]);
  // olhos espremidos  > <  (grossos e afastados, para ler a 72 px)
  for (const [ex, dir] of [[cx - 4, 1], [cx + 4, -1]]) {
    for (const [dx, dy] of [[-2, -2], [-1, -2], [0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-2, 2], [-1, 2]]) layer.px(ex + dx * dir, cy - 2 + dy, OUT);
  }
  if (spew) {
    const mx = cx + 5, my = cy + 4;
    layer.ellipse(mx, my, 4.3, 3.6, OUT);
    layer.ellipse(mx + 0.5, my + 0.6, 3, 2.3, GOO[1]);
    for (let dx = -2; dx <= 1; dx++) layer.px(mx + dx, my - 2, "#f4f7d8");
    layer.ellipse(mx + 1, my, 1.6, 1, GOO[3]);
  } else {
    // boca torta e trancada
    const wave = [[-4, 1], [-3, 0], [-2, 0], [-1, 1], [0, 1], [1, 0], [2, 0], [3, 1]];
    for (const [dx, dy] of wave) { layer.px(cx + dx, cy + 4 + dy, OUT); layer.px(cx + dx, cy + 5 + dy, SKIN[4]); }
    if (puff > 0.55) { layer.px(cx + 4, cy + 7, GOO[3]); layer.px(cx + 4, cy + 8, GOO[2]); }
  }
  layer.outline(OUT);
  canvas.paste(layer);
  // bochechas infladas: duas bolas à parte, com contorno próprio, que estufam para os lados
  const swell = Math.max(0, puff);
  for (const side of [-1, 1]) {
    if (spew && side > 0) continue;
    const bx = cx + side * Math.round(6.5 + swell * 3);
    const by = cy + 4;
    const r = 2.8 + swell * 2.4;
    const cheek = new Canvas();
    cheek.ellipse(bx, by, r, r * 0.92, SKIN[1]);
    cheek.ellipse(bx - 0.4, by - 0.6, r - 0.9, r * 0.92 - 1, SKIN[2]);
    cheek.ellipse(bx - r * 0.25, by - r * 0.3, r * 0.45, r * 0.38, SKIN[3]);
    cheek.px(bx - r * 0.4, by - r * 0.45, SKIN[4]);
    cheek.px(bx, by + 1, "#d8904e"); cheek.px(bx + 1, by + 1, "#d8904e"); cheek.px(bx - 1, by + 1, "#d8904e");
    cheek.outline(OUT);
    canvas.paste(cheek);
  }
  // gota de suor frio escorrendo na têmpora
  const t = ((frame + 14) % 24) / 24;
  if (t < 0.7) {
    const drop = new Canvas();
    drop.sprite([".w.", ".b.", "wbb", "bbd", ".d."], { w: "#f2fbff", b: "#8fd0ee", d: "#3f7fae" }, cx - 14, cy - 9 + t * 8);
    drop.outline(OUT);
    canvas.paste(drop);
  }
}

function jet(canvas, frame) {
  if (frame < JET_START || frame > 21) return;
  const mouth = MOUTH;
  const head = easeOut(clamp((frame - JET_START + 1) / 5));
  const tail = clamp((frame - 15) / 6);
  if (head - tail < 0.02) return;
  const layer = new Canvas();
  const points = Array.from({ length: 17 }, (_, i) => {
    const u = lerp(tail, head, i / 16);
    const [x, y] = path(u, mouth);
    return [x + Math.sin(u * 16 - frame * 1.7) * 0.8 * u, y];
  });
  const thin = 1 - tail * 0.55;
  const size = (a) => (2.6 + 3.6 * lerp(tail, head, a) + (a > 0.86 ? 1.5 : 0)) * thin;
  layer.ribbon(points, { width: size, color: GOO[1] });
  layer.ribbon(points.map(([x, y]) => [x, y - 0.6]), { width: (a) => size(a) * 0.65, color: GOO[2] });
  layer.ribbon(points.map(([x, y]) => [x + 0.4, y - 1.2]), { width: (a) => size(a) * 0.25, color: GOO[3] });
  const random = rng(5);
  for (let i = 0; i < 9; i++) {
    const u = lerp(tail, head, (i / 9 + frame * 0.13) % 1);
    const [x, y] = path(u, mouth);
    layer.px(x + (random() - 0.5) * 3, y + (random() - 0.5) * 2, i % 3 ? GOO[4] : GOO[0]);
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

/** Gotas soltas do jato: nascem ao longo do arco, escapam para fora e caem com gravidade. */
function spray(canvas, frame) {
  const layer = new Canvas();
  for (let i = 0; i < 11; i++) {
    const random = rng(100 + i);
    const born = JET_START + 1 + Math.floor(random() * 6);
    const age = frame - born;
    if (age < 0 || age > 6) continue;
    const u = 0.2 + random() * 0.6;
    const [x0, y0] = path(u, MOUTH);
    const x = x0 + (random() * 2.4 - 0.4) * age;
    const y = y0 - (1 + random() * 1.8) * age + 0.45 * age * age;
    const big = i % 3 === 0 && age < 5;
    layer.px(x, y, GOO[3]); layer.px(x + 1, y, GOO[2]); layer.px(x, y + 1, GOO[2]);
    if (big) { layer.px(x + 1, y + 1, GOO[1]); layer.px(x, y - 1, GOO[4]); }
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

/** Poça e respingos onde o jato cai; a poça escorre e some antes do próximo enjoo. */
function splash(canvas, frame) {
  const age = frame - 13;
  if (age < 0 || age > 10) return;
  const layer = new Canvas();
  const wide = curve([[0, 0.2], [0.35, 1], [0.7, 0.95], [0.999, 0.15]], age / 10);
  layer.ellipse(60, 77, 8.5 * wide, 2.6 * wide + 0.3, GOO[1]);
  layer.ellipse(59, 76.4, 5.5 * wide, 1.5 * wide, GOO[2]);
  layer.ellipse(58, 76, 2.4 * wide, 0.7, GOO[3]);
  if (age < 7) for (const [vx, vy] of [[-2.2, -2.6], [-1, -3.6], [0.4, -3], [1.4, -2.2]]) {
    const x = 60 + vx * age;
    const y = 74 + vy * age + 0.55 * age * age;
    if (y > 79) continue;
    layer.px(x, y, GOO[3]); layer.px(x, y + 1, GOO[2]); layer.px(x + (vx < 0 ? 1 : -1), y + 1, GOO[1]);
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

/** Ondas de enjoo: três traços tortos em volta do aro, que sobem e descem como barco. */
function queasy(canvas, frame) {
  const phase = frame / 24;
  const layer = new Canvas();
  const arcs = [[0.5, 0.11, 24.5, 0], [0.34, 0.09, 24.5, 0.33], [0.2, 0.07, 24.5, 0.66], [0.49, 0.065, 30.5, 0]];
  for (const [at, span, radius, offset] of arcs) {
    const sway = Math.sin((phase + offset) * TAU) * 0.025;
    const points = Array.from({ length: 25 }, (_, i) => {
      const u = i / 24;
      const angle = (at + sway + (u - 0.5) * span) * TAU;
      const r = radius + Math.sin(u * TAU * 1.6 - phase * TAU * 2 + offset * TAU) * 1.3;
      return [36 + Math.cos(angle) * r, 50 + Math.sin(angle) * r];
    });
    layer.ribbon(points, { width: (a) => 1 + Math.sin(a * Math.PI) * 1.6, color: (a) => (a > 0.3 && a < 0.65 ? SKIN[3] : SKIN[2]) });
  }
  layer.outline(OUT);
  canvas.paste(layer);
}

export default {
  id: "nauseous",
  label: "Vomitando",
  frames: 24,
  still: 14,
  severity: 3,
  draw(canvas, frame) {
    queasy(canvas, frame);
    splash(canvas, frame);
    face(canvas, frame);
    jet(canvas, frame);
    spray(canvas, frame);
  },
};
