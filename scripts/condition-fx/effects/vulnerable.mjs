// Vulnerável: escudo com uma brecha e uma mira que procura, encaixa na falha e trava. Do Effekseer
// (MagicShield e actionLines_shockwave) vêm os anéis de vida curta que se abrem em resposta ao impacto,
// aqui no instante do encaixe.
import { Canvas, TAU, curve, emit, lerp } from "../engine.mjs";

const INK = "#10131f";
const [HX, HY] = [42, 20];

/** Meia largura do escudo em cada linha. */
const half = (row) => (row < 1 ? 14 : row < 13 ? 15 : Math.round(15 * Math.cos(((row - 13) / 19) * (Math.PI / 2)) ** 0.8));

/** Contorno irregular da brecha: raio por direção. */
const SPIKES = [7.5, 4, 6, 3.5, 8, 4.5, 6.5, 3.5, 7, 4];
function hole(x, y) {
  const at = ((Math.atan2(y - HY, x - HX) / TAU + 1) % 1) * SPIKES.length;
  const i = Math.floor(at);
  return Math.hypot(x - HX, y - HY) - lerp(SPIKES[i], SPIKES[(i + 1) % SPIKES.length], at - i);
}

function shield(canvas, heat) {
  const own = new Canvas();
  const inside = (x, y, inset) => y >= 5 + inset && y <= 36 - inset && Math.abs(x - 36) <= half(y - 5) - inset;
  for (let y = 5; y <= 36; y++) for (let x = 20; x <= 52; x++) {
    if (!inside(x, y, 0)) continue;
    const gap = hole(x, y);
    if (gap <= 0) { own.px(x, y, gap < -2.5 ? "#1c0a10" : "#4a1a1c"); continue; }
    const left = x < 36;
    let color = left ? "#5d8fd6" : "#3c66ad";
    if (!inside(x, y, 3)) color = left || y < 9 ? "#dfe6f2" : "#8f9ab3";
    else if (!inside(x, y, 4)) color = "#26406f";
    else if (Math.abs(x - 36 + 0.5) < 2 || Math.abs(y - 16) < 2) color = left ? "#c3cee2" : "#8f9ab3";
    else if (left && y < 13) color = "#8fbaf0";
    // Borda quebrada: metal em brasa.
    if (gap < 1.3) color = heat > 0.5 ? "#fff0a8" : "#ffab3d";
    else if (gap < 2.4) color = heat > 0.5 ? "#f0742c" : "#8a3a24";
    own.px(x, y, color);
  }
  // Rachaduras saindo da brecha.
  for (const crack of [[[37, 25], [34, 27], [35, 30], [32, 33]], [[36, 17], [32, 15], [30, 11], [26, 10]], [[47, 25], [48, 28], [46, 31]]]) {
    for (let i = 1; i < crack.length; i++) {
      own.line(...crack[i - 1], ...crack[i], INK);
      own.line(crack[i - 1][0] + 1, crack[i - 1][1], crack[i][0] + 1, crack[i][1], "#dfe6f2", 0.75);
    }
  }
  own.outline(INK);
  canvas.paste(own);
}

/** Mira: aro com quatro hastes e ponto central; gira enquanto procura. */
function reticle(canvas, x, y, radius, turn, locked) {
  const own = new Canvas();
  const [main, light] = locked ? ["#ff2f3f", "#ffd0c8"] : ["#e8414a", "#ff9a8c"];
  for (let i = 0; i < 4; i++) {
    const from = i / 4 + turn;
    own.ring(x, y, radius, main, { from: from + 0.04, to: from + 0.21 });
    const a = from * TAU;
    own.line(x + Math.cos(a) * (radius - 3), y + Math.sin(a) * (radius - 3), x + Math.cos(a) * (radius + 4), y + Math.sin(a) * (radius + 4), main);
    own.px(x + Math.cos(a) * (radius + 4), y + Math.sin(a) * (radius + 4), light);
  }
  own.sprite(locked ? [".l.", "lml", ".l."] : ["m"], { m: main, l: light }, x, y);
  own.outline("#3a0710");
  canvas.paste(own);
}

export default {
  id: "vulnerable",
  label: "Vulnerável",
  frames: 24,
  still: 15,
  severity: 2,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    const locked = frame >= 10 && frame <= 17;
    // O escudo leva um tranco no encaixe.
    const jolt = frame === 10 ? 1 : frame === 11 ? -1 : 0;
    const own = new Canvas();
    shield(own, curve([[0, 0], [0.36, 0], [0.45, 1], [0.6, 0], [0.68, 1], [0.8, 0], [1, 0]], phase));
    canvas.paste(own, jolt, 0);

    // Brasas e lascas que caem da brecha, por fora do rosto.
    emit(canvas, {
      seed: 12, count: 6, life: 10, frame, frames,
      spawn: (random) => ({ x: HX + 3 + random() * 4, y: HY + random() * 4, vx: 0.5 + random() * 0.9, vy: -0.6 - random() * 0.5, ay: 0.22 }),
      draw: (c, p) => c.sprite(p.age < 0.55 ? [".o.", "ohlo", ".o."] : ["o", "h"], { o: INK, h: "#fff0a8", l: "#ff8a2c" }, p.x, p.y, { alpha: p.age > 0.8 ? 0.5 : 1 }),
    });

    // Procura em arco, passa um pouco do ponto (antecipa), fecha e solta.
    const x = curve([[0, 25], [0.16, 24], [0.32, 47], [0.42, HX], [0.75, HX], [0.9, 30], [1, 25]], phase) + jolt;
    const y = curve([[0, 29], [0.16, 17], [0.32, 16], [0.42, HY], [0.75, HY], [0.9, 30], [1, 29]], phase);
    const radius = curve([[0, 9], [0.3, 10], [0.44, 7], [0.5, 9], [0.75, 8.5], [0.9, 9], [1, 9]], phase);
    const turn = curve([[0, 0.125], [0.3, 0.02], [0.42, 0], [0.75, 0], [1, 0.125]], phase);
    reticle(canvas, x, y, radius, turn, locked);

    // Anel curto que abre no encaixe.
    const age = frame - 10;
    if (age >= 0 && age < 4) {
      const flash = new Canvas();
      flash.ring(HX, HY, 11 + age * 2, age < 2 ? "#ffe2a0" : "#ff8a5c", { alpha: 1 - age * 0.22 });
      flash.outline("#7a2410", 1 - age * 0.22);
      canvas.paste(flash);
    }
  },
};
