// Hemorragia. Do Effekseer (01_Pierre02/LossOfBlood: queda acelerada, emissores defasados, anel que abre e some;
// BloodLance: pulsos regulares de anel/raio) vieram os jatos em arco com gravidade, a batida dupla e a poça.
// Ampulheta de sangue: cada batida esvazia um quarto; no fim ela vira (giro de meia volta) e a contagem recomeça.
import { Canvas, TAU, clamp, curve, emit, fade, lerp } from "../engine.mjs";

const INK = "#14050a";
const BLOOD = ["#4a0610", "#8e0d1c", "#cb1f28", "#ff6a5c"];
const BEATS = [0, 3, 12, 15];
const TOP = [36, 14];

/** Batida dupla (tum-tá) a cada 12 quadros: 1 no golpe, assentando depois. */
const beat = (f) => [1, 0.55, 0.15, 0.7, 0.35, 0.1, 0, 0, 0, 0, 0, 0][f % 12];

/** Cor de um ponto (u, v) da ampulheta em repouso; p = fração que ainda resta em cima. */
function glass(u, v, p, running, light) {
  const au = Math.abs(u);
  const av = Math.abs(v);
  if (av > 8 && av <= 11.2) {
    if (au > (av > 10.2 ? 6.6 : 7.6)) return null;
    if (light < -4) return "#f4d491";
    return light < 0 ? "#c4914f" : light < 4 ? "#86582f" : "#4d2e1b";
  }
  if (av > 11.2) return null;
  const half = 1 + 5.4 * Math.min(1, av / 6) ** 0.8;
  if (au > half + 1.2) return au >= 6 && au <= 7.4 ? (light < 0 ? "#b4813f" : "#5e3a20") : null;
  if (au > half) return light < 0 ? "#eef7ff" : "#7f93ad";
  const surface = -8 * p;
  const heap = 8 - 8 * (1 - p) + (p > 0.05 && p < 0.95 ? au * 0.45 - 1 : 0);
  const top = v < 0 && v >= surface;
  const bottom = v >= 0 && v >= heap;
  if (top || bottom || (running && au < 0.8 && v >= -1)) {
    if ((top && v < surface + 1.1 && p < 0.97) || (bottom && v < heap + 1.1 && p > 0.03)) return BLOOD[3];
    if (light < -5 && au > 1.5) return BLOOD[3];
    return light < -1 ? BLOOD[2] : light < 4 ? BLOOD[1] : BLOOD[0];
  }
  if (u < -half + 2.2 && av > 2) return "#d8ecfa";
  return light < 1 ? "#54657e" : "#323d52";
}

function hourglass(canvas, f) {
  const level = curve([[0, 1], [2.5 / 24, 0.75], [3 / 24, 0.75], [6 / 24, 0.5], [12 / 24, 0.5], [14.5 / 24, 0.25], [15 / 24, 0.25], [18 / 24, 0], [1, 0]], f / 24);
  // Vira: recua um pouco (antecipação), dispara e chega em meia volta, igual ao quadro 0.
  const turn = f < 20 ? 0 : [-0.07, 0.24, 0.72, 0.97][f - 20];
  const p = f >= 20 ? 0 : level;
  const size = f === 0 ? 1.02 : f < 20 ? 1 + 0.1 * beat(f) : 0.89;
  const c = Math.cos(turn * Math.PI);
  const s = Math.sin(turn * Math.PI);
  const layer = new Canvas();
  for (let y = 0; y <= 28; y++) for (let x = TOP[0] - 15; x <= TOP[0] + 15; x++) {
    const dx = (x - TOP[0]) / size;
    const dy = (y - TOP[1]) / size;
    // gira primeiro e alarga depois: o vidro fica bojudo
    const color = glass((dx * c + dy * s) / 1.3, -dx * s + dy * c, p, f < 19 && p > 0.01, dx + dy * 0.25);
    if (color) layer.px(x, y, color);
  }
  layer.outline(INK);
  canvas.paste(layer);
  // o golpe do coração: traços que saltam dos lados a cada batida
  if (f > 0 && f < 20 && beat(f) > 0.3) for (const side of [-1, 1]) {
    const far = 13 + (f % 3);
    for (const [y, lean] of [[9, -2], [14, 0], [19, 2]]) {
      canvas.line(36 + side * far, y + lean * 0.5, 36 + side * (far + 3), y + lean, INK, 1, 2);
      canvas.line(36 + side * far, y + lean * 0.5, 36 + side * (far + 3), y + lean, BLOOD[2]);
    }
  }
}

/** Jato de cada batida: um arco que sai da ferida, sobe e cai, afinando. */
function spurts(canvas, f) {
  const layer = new Canvas();
  for (const [index, start] of BEATS.entries()) {
    const age = (((f - start) % 24) + 24) % 24;
    if (age > 7) continue;
    const strong = index % 2 === 0;
    for (const side of [1, -1]) {
      const power = (strong ? 1 : 0.72) * (side === 1 === index < 2 ? 1 : 0.8);
      const at = (t) => [36 + side * (21.5 + 2.3 * power * t), 52 - 2.9 * power * t + 0.42 * t * t];
      const head = age + 1.6;
      const tail = Math.max(0, age * 1.15 - 2.2);
      const points = Array.from({ length: 9 }, (_, i) => at(lerp(tail, head, i / 8)));
      layer.ribbon(points, { width: (a) => (strong ? 4.6 : 3.4) * (0.35 + 0.65 * a) * (1 - age / 14), color: (a) => (a < 0.3 ? BLOOD[1] : BLOOD[2]) });
      layer.ribbon(points.slice(4), { width: () => 1, color: BLOOD[3] });
      const [hx, hy] = at(head);
      layer.disc(hx, hy, (strong ? 2.5 : 1.8) * (1 - age / 16), BLOOD[2]);
      layer.px(hx - 1, hy - 1, BLOOD[3]);
      // gotas soltas que o jato deixa para trás
      const [sx, sy] = at(head * 0.7);
      if (age > 1) { layer.px(sx + side * 2, sy + 3 + age * 0.5, BLOOD[2]); layer.px(sx + side * 2, sy + 4 + age * 0.5, BLOOD[1]); }
    }
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function rim(canvas, f) {
  const layer = new Canvas();
  const throb = beat(f);
  // sangue grosso na metade de baixo do aro, pingando
  for (let step = 0; step <= 100; step++) {
    const a = lerp(-0.02, 0.52, step / 100) * TAU;
    const low = Math.sin(clamp(a / Math.PI) * Math.PI);
    const thick = 1.2 + 2 * low + throb * 0.9;
    for (let r = 21; r <= 21 + thick; r += 0.5) layer.px(36 + Math.cos(a) * r, 50 + Math.sin(a) * r, r < 22 ? BLOOD[2] : r > 20.3 + thick ? BLOOD[0] : BLOOD[1]);
  }
  layer.ring(36, 50, 22, BLOOD[3], { from: 0.3, to: 0.42 });
  for (const [x, y, len] of [[21, 66, 4], [50, 67, 6], [28, 71, 3]]) {
    const long = len + Math.round(throb * 2);
    layer.line(x, y, x, y + long, BLOOD[1], 1, 2);
    layer.px(x, y + long, BLOOD[2]); layer.px(x, y + long - 2, BLOOD[3]);
  }
  // talhos de onde saem os jatos
  for (const side of [1, -1]) {
    const x = 36 + side * 22;
    layer.line(x + side, 47, x - side, 55, INK, 1, 2);
    layer.line(x + side, 48, x - side, 54, throb > 0.4 ? BLOOD[3] : BLOOD[2]);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function pool(canvas, f) {
  const layer = new Canvas();
  const rx = curve([[0, 11], [2 / 24, 13], [3 / 24, 13], [5 / 24, 15], [12 / 24, 15.5], [14 / 24, 18], [15 / 24, 18], [18 / 24, 21], [20 / 24, 21], [1, 11]], f / 24);
  layer.ellipse(36, 77, rx, 3.4 + beat(f) * 0.6, BLOOD[0]);
  layer.ellipse(36, 76.6, rx - 1.5, 2.6, BLOOD[1]);
  layer.ellipse(36 - rx * 0.25, 76.2, rx * 0.45, 1.1, BLOOD[2]);
  layer.line(36 - rx * 0.55, 76, 36 - rx * 0.3, 75, BLOOD[3]);
  // ondinha a cada batida
  if (f % 12 < 6) layer.ring(36, 77, 3 + (f % 12) * 2.2, BLOOD[3], { flatten: 0.2, alpha: 1 - (f % 12) / 7 });
  emit(layer, {
    seed: 3, count: 6, life: 8, frame: f, frames: 24,
    spawn: (random, i) => ({ x: 36 + [-11, 9, -4, 13, -14, 3][i] + random(), y: 79, vy: 0.2, ay: 0.14 }),
    draw: (c, d) => { c.line(d.x, 78, d.x, Math.min(82, d.y), BLOOD[1], fade(d.age, 0, 0.6)); c.px(d.x, Math.min(82, d.y), BLOOD[2]); c.px(d.x + 1, Math.min(82, d.y), BLOOD[1]); },
  });
  layer.outline(INK);
  canvas.paste(layer);
}

export default {
  id: "hemorrhage",
  label: "Hemorragia",
  frames: 24,
  still: 4,
  severity: 5,
  draw(canvas, f) {
    pool(canvas, f);
    rim(canvas, f);
    spurts(canvas, f);
    hourglass(canvas, f);
  },
};
