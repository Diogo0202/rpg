// Atordoado: galo que pulsa e três estrelas pesadas em órbita baixa. Do hit_eff (Effekseer) vêm as camadas
// do impacto: clarão em estouro atrás, linhas curtas de ação e faíscas, cada uma com vida própria.
import { Canvas, FRAME, TAU, curve, emit, fade } from "../engine.mjs";

const [PX, PY] = FRAME.pivot;
const INK = "#2a0c1c";

/** Polígono preenchido com tom escolhido por pixel (luz em cima à esquerda). */
function polygon(layer, points, shade) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[j];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) layer.px(x, y, shade(x, y));
  }
}

const starPoints = (cx, cy, outer, inner, turn) => Array.from({ length: 10 }, (_, i) => {
  const a = (turn + i / 10) * TAU;
  const r = i % 2 ? inner : outer;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
});

function star(canvas, { x, y, depth }, turn) {
  const size = 6.4 + 2.2 * depth;
  const layer = new Canvas();
  const back = depth < -0.2;
  const tones = back ? ["#e8b64a", "#c98a24", "#8f5a18"] : ["#fff6a8", "#ffd12e", "#e88a12"];
  polygon(layer, starPoints(x, y, size, size * 0.52, turn), (px, py) => {
    const d = (px - x) + (py - y) * 1.3;
    return tones[d < -size * 0.35 ? 0 : d > size * 0.45 ? 2 : 1];
  });
  if (!back) {
    layer.px(x - 2, y - 2, "#ffffff");
    layer.px(x - 1, y - 2, "#ffffff");
  }
  layer.outline(INK);
  layer.outline("#5a2408", 0.5);
  // Estrela de trás some por baixo do retrato.
  if (depth < 0) for (let row = 0; row < layer.height; row++) for (let column = 0; column < layer.width; column++) {
    if (Math.hypot(column - PX, row - PY) <= FRAME.portraitRadius) layer.data[(row * layer.width + column) * 4 + 3] = 0;
  }
  canvas.paste(layer);
}

/** Posição na órbita: corre no fundo e arrasta na frente, como coisa pesada. */
function orbit(phase) {
  const t = phase + 0.045 * Math.cos(TAU * phase);
  const angle = TAU * t;
  const depth = Math.sin(angle);
  return { x: PX + 27 * Math.cos(angle), y: 27.5 + 7 * depth + 1.5 * depth * depth, depth };
}

/** Galo: bola inchada no alto da cabeça, com dois fios de cabelo espetados. `swell` 0..1. */
function bump(canvas, swell) {
  const layer = new Canvas();
  const rx = 10 + 2 * swell;
  const ry = 8.5 + 3 * swell;
  const base = 32;
  const cy = base - 3 - ry * 0.75;
  const inside = (x, y) => ((x - PX) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    || (y >= cy && y <= base && Math.abs(x - PX) <= rx * 0.78 + ((y - cy) / (base - cy)) ** 3 * 5);
  for (let y = Math.floor(cy - ry); y <= base; y++) for (let x = PX - 18; x <= PX + 18; x++) {
    if (!inside(x, y)) continue;
    const light = -(x - PX) / rx * 0.6 - (y - cy) / ry * 0.8;
    layer.px(x, y, light > 0.6 ? "#ffa595" : light > -0.15 ? "#ee6268" : light > -0.6 ? "#cc3f58" : "#9c2850");
  }
  const top = Math.round(cy - ry);
  // Brilho de pele esticada.
  layer.ellipse(PX - rx * 0.42, cy - ry * 0.38, 2.4, 1.7, "#ffd9cc");
  layer.px(PX - rx * 0.62, cy + 1, "#ffd9cc");
  layer.outline(INK);
  const hair = new Canvas();
  hair.ribbon([[PX, top], [PX - 1, top - 3], [PX - 4, top - 5]], { color: INK });
  hair.ribbon([[PX + 2, top], [PX + 4, top - 3], [PX + 7, top - 3]], { color: INK });
  hair.outline("#f0d8c8", 0.75);
  canvas.paste(hair);
  // Curativo em X.
  const patch = new Canvas();
  const py = Math.round(cy);
  for (const s of [-1, 1]) patch.ribbon([[PX + 1, py - 3 * s], [PX + 7, py + 3 * s]], { width: () => 3, color: "#f4e3bd" });
  patch.outline("#7a3a2a");
  layer.paste(patch);
  canvas.paste(layer);
}

/** Estouro pontudo atrás do galo, só na hora da pancada. */
function burst(canvas, size) {
  if (size <= 0.05) return;
  const layer = new Canvas();
  const spikes = (r, inner) => Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18 + 0.028) * TAU;
    const radius = i % 2 ? inner : r;
    return [PX + Math.cos(a) * radius * 1.25, 18 + Math.sin(a) * radius * 0.9];
  });
  polygon(layer, spikes(12 + 8 * size, 10 + 2 * size), () => "#ff9a2e");
  polygon(layer, spikes(10 + 5 * size, 9 + size), () => "#ffe266");
  layer.outline(INK);
  canvas.paste(layer);
}

export default {
  id: "reeling",
  label: "Atordoado",
  frames: 24,
  still: 4,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Duas pancadas de dor por volta, a segunda mais fraca: incha rápido e desincha devagar.
    const swell = curve([[0, 0.15], [0.08, 0], [0.17, 1], [0.27, 0.45], [0.36, 0.6], [0.5, 0.15], [0.58, 0.05], [0.67, 0.75], [0.78, 0.3], [1, 0.15]], phase);
    const flash = curve([[0, 0], [0.08, 0], [0.17, 1], [0.38, 0.2], [0.46, 0], [0.58, 0], [0.67, 0.65], [0.84, 0], [1, 0]], phase);
    const stars = [0, 1, 2].map((i) => ({ ...orbit(phase + i / 3), i })).sort((a, b) => a.depth - b.depth);
    const spin = (s) => -0.25 + 0.07 * Math.sin(TAU * (phase * 2 + s.i / 3));
    burst(canvas, flash);
    for (const s of stars) if (s.depth < 0) star(canvas, s, spin(s));
    bump(canvas, swell);
    for (const s of stars) if (s.depth >= 0) star(canvas, s, spin(s));
    // Faíscas que saltam do galo e caem.
    emit(canvas, {
      seed: 41, count: 6, life: 12, frame, frames,
      spawn: (random, i) => ({ x: PX + (i % 2 ? 11 : -11), y: 17 + random() * 4, vx: (i % 2 ? 1 : -1) * (0.9 + random() * 0.7), vy: -1.3 - random() * 0.5, ay: 0.24 }),
      draw: (c, p) => {
        const layer = new Canvas();
        layer.sprite(p.age < 0.55 ? [".y.", "ywy", ".y."] : ["y"], { y: "#ffd12e", w: "#ffffff" }, p.x, p.y);
        layer.outline(INK);
        c.paste(layer, 0, 0, fade(p.age, 0, 0.35));
      },
    });
  },
};
