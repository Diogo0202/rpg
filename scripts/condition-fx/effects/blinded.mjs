// Cego. Do MagicDark (Effekseer) veio o par "olho + névoa": a moya nasce espalhada, cresce de 1x a 3x,
// escurece e some devagar (entrada curta, saída longa). Aqui ela nasce no aro e fecha para o centro.
import { Canvas, TAU, clamp, curve, emit, fade, lerp, pulse } from "../engine.mjs";

const INK = "#0d0a14";
const CLOTH = ["#2a2235", "#43384f", "#5b4e6b", "#7a6c8c", "#a596b4"];

function mist(canvas, frame, frames, phase) {
  // Vinheta: a borda interna avança e recua num pulso lento, com orla irregular.
  const inner = curve([[0, 20], [0.15, 20.5], [0.6, 14], [0.75, 14], [1, 20]], phase);
  for (let y = 26; y <= 74; y++) for (let x = 12; x <= 60; x++) {
    const d = Math.hypot(x - 36, y - 50);
    if (d > 23) continue;
    const a = Math.atan2(y - 50, x - 36);
    const edge = inner + 1.8 * Math.sin(a * 5 + phase * TAU) + 1.2 * Math.sin(a * 8 - phase * TAU * 2);
    if (d < edge) continue;
    canvas.px(x, y, d < edge + 1.3 ? "#4a2d72" : d < edge + 3.5 ? "#21123a" : "#0e0819", d < edge + 1.3 ? 0.5 : 0.75);
  }
  emit(canvas, {
    seed: 11, count: 10, life: 18, frame, frames,
    spawn: (random, index) => ({ a: (index / 10) * TAU * 3 + random() * 0.6, turn: index % 2 ? 1 : -1 }),
    draw: (c, p) => {
      const alpha = fade(p.age, 0.2, 0.5);
      // Fiapo em gancho que entra girando; o fio claro evita que suma em fundo escuro.
      const at = (t) => {
        const d = lerp(23, 16, clamp(p.age * 1.3 - t * 0.3)) + t * 2.5;
        const a = p.a + p.turn * (p.age * 0.9 - t * 0.6);
        return [36 + Math.cos(a) * d, 50 + Math.sin(a) * d];
      };
      const points = Array.from({ length: 8 }, (_, i) => at(i / 7));
      c.ribbon(points, { width: (t) => lerp(5, 1.5, t), color: "#1c0f33", alpha: () => alpha });
      c.ribbon(points.slice(0, 6), { width: () => 1, color: (t) => (t < 0.4 ? "#c4a0ff" : "#7a52b8"), alpha: () => alpha });
    },
  });
}

function rim(canvas, phase) {
  canvas.ring(36, 50, 22, "#160d26", { width: 2 });
  canvas.ring(36, 50, 24, "#6a49a3", { alpha: 0.75 });
  for (const offset of [0, 0.5]) canvas.ring(36, 50, 24, "#c4a6ff", { from: offset + phase * 0.5, to: offset + phase * 0.5 + 0.07 });
}

function tail(canvas, phase, from, to, lag, gust) {
  const points = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const wave = Math.sin(phase * TAU * 2 - t * 5.5 - lag) * gust * t;
    return [Math.min(67, lerp(from[0], to[0], t) + wave * 0.6), lerp(from[1], to[1], t) - wave];
  });
  const own = new Canvas();
  // A fita afina e abre no fim; a torção alterna face clara e avesso escuro.
  const width = (t) => (t < 0.55 ? lerp(3, 4.5, t / 0.55) : lerp(4.5, 6.5, (t - 0.55) / 0.45));
  const twist = (t) => Math.sin(t * 6.5 - phase * TAU * 2 - lag);
  own.ribbon(points, { width, color: (t) => CLOTH[twist(t) > 0 ? 2 : 1] });
  own.ribbon(points.map(([x, y]) => [x, y - 1]), { width: () => 1.6, color: (t) => CLOTH[twist(t) > 0.4 ? 4 : twist(t) > -0.3 ? 3 : 2] });
  // Ponta rasgada em V.
  const [x, y] = points.at(-1);
  const [px, py] = points.at(-3);
  const length = Math.hypot(x - px, y - py) || 1;
  const [ux, uy] = [(x - px) / length, (y - py) / length];
  for (let row = -6; row <= 6; row++) for (let column = -6; column <= 6; column++) {
    const along = column * ux + row * uy;
    const across = Math.abs(row * ux - column * uy);
    if (along + 1.5 > across * 1.3) {
      const cx = Math.round(x + column);
      const cy = Math.round(y + row);
      if (along > -2 && cx >= 0 && cy >= 0 && cx < own.width && cy < own.height) own.data[(cy * own.width + cx) * 4 + 3] = 0;
    }
  }
  own.outline(INK);
  canvas.paste(own);
}

function blindfold(canvas, phase) {
  const gust = curve([[0, 1.6], [0.3, 1], [0.55, 3], [0.8, 2], [1, 1.6]], phase);
  tail(canvas, phase, [61, 46], [70, 58], 0, gust);
  tail(canvas, phase, [59, 49], [65, 72], 2.2, gust * 0.9);

  const band = new Canvas();
  for (let x = 12; x <= 59; x++) {
    const u = (x - 36) / 23;
    const mid = 44.5 + u * u * 2.5;
    const top = Math.round(mid - 5);
    for (let row = 0; row <= 10; row++) {
      let tone = row === 0 ? 4 : row < 3 ? 3 : row < 7 ? 2 : row < 9 ? 1 : 0;
      // Dobras do pano: vincos diagonais que puxam para o nó.
      const fold = (x + row * 1.6 + Math.round(Math.sin(phase * TAU) * 0.8)) % 13;
      if (row > 1 && row < 9 && fold < 2) tone = Math.max(0, tone - 2);
      else if (row > 1 && row < 9 && fold < 3.2) tone = Math.min(4, tone + 1);
      band.px(x, top + row, CLOTH[tone]);
    }
    // Vinco central onde os olhos afundam o pano.
    if ((x > 22 && x < 31) || (x > 41 && x < 50)) {
      band.px(x, mid + 1, CLOTH[0]);
      band.px(x, mid + 2, CLOTH[3]);
    }
  }
  band.outline(INK);
  canvas.paste(band);

  const knot = new Canvas();
  knot.ellipse(60.5, 47, 4.5, 6, CLOTH[2]);
  knot.ellipse(59.5, 45, 2.6, 3, CLOTH[3]);
  knot.px(59, 43, CLOTH[4]);
  knot.px(60, 43, CLOTH[4]);
  knot.line(57, 47, 63, 50, CLOTH[0]);
  knot.line(58, 50, 62, 52, CLOTH[1]);
  knot.outline(INK);
  canvas.paste(knot);
}

/** Olho fechado: um arco grosso com cílios longos e separados. Levanta um nada (antecipa) e aperta. */
function closedEye(canvas, phase) {
  const squeeze = curve([[0, 0.35], [0.38, 0.35], [0.5, 0], [0.6, 1], [0.78, 1], [1, 0.35]], phase);
  const own = new Canvas();
  const sag = lerp(4, 7, squeeze);
  const lid = (x) => 8.5 + sag * (1 - ((x - 36) / 14) ** 2);
  for (const [x, lean] of [[24.5, -4], [30, -2], [36, 0], [42, 2], [47.5, 4]]) {
    const root = lid(x) + 1;
    const long = lerp(7, 5.5, squeeze);
    own.ribbon([[x, root], [x + lean * 0.5, root + long * 0.6], [x + lean, root + long]], { width: (t) => (t < 0.6 ? 2.2 : 1), color: "#d8c4ee" });
  }
  for (let x = 22; x <= 50; x++) {
    const y = Math.round(lid(x));
    const end = x < 24 || x > 48;
    own.px(x, y - 1, "#fff2e6");
    own.px(x, y, "#f0d6d4");
    if (!end) own.px(x, y + 1, "#b58cae");
    if (!end) own.px(x, y + 2, "#6d4a78");
  }
  own.outline(INK);
  // Rugas do aperto.
  if (squeeze > 0.6) for (const side of [-1, 1]) {
    canvas.line(36 + side * 18, 8, 36 + side * 22, 6, "#a57ee6");
    canvas.line(36 + side * 18, 12, 36 + side * 22, 13, "#a57ee6");
  }
  canvas.paste(own, 0, Math.round(pulse(phase) - 0.3));
}

export default {
  id: "blinded",
  label: "Cego",
  frames: 24,
  still: 16,
  severity: 3,
  coversPortrait: true,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    mist(canvas, frame, frames, phase);
    rim(canvas, phase);
    blindfold(canvas, phase);
    closedEye(canvas, phase);
  },
};
