// Sufocando. Do CosmicMist (Effekseer) veio a fumaça em camadas: poucos flocos de vida longa que incham,
// giram devagar e somem, em ritmos diferentes, mais pontos miúdos soltos. Aqui ela é o braço das mãos.
import { Canvas, TAU, curve, emit, fade, lerp, mix } from "../engine.mjs";

const INK = "#0e0818";
const GHOST = ["#3a2c66", "#5d4c9c", "#877bc8", "#b7aeea", "#e8e4ff"];

/** Um dedo (ou o polegar): ossudo, com nó, unha em garra e contorno próprio para separar dos vizinhos. */
function finger(target, points, thick) {
  const own = new Canvas();
  own.ribbon(points, { width: (t) => lerp(thick, thick - 1.4, t), color: GHOST[1] });
  own.ribbon(points.map(([x, y]) => [x, y - 0.6]), { width: (t) => lerp(thick - 1.4, 1, t), color: GHOST[2] });
  const [kx, ky] = points[1];
  own.disc(kx, ky, thick / 2 + 0.3, GHOST[2]);
  own.px(kx, ky - 1, GHOST[4]);
  own.px(kx - 1, ky - 1, GHOST[3]);
  const [x, y] = points.at(-1);
  own.px(x, y, GHOST[4]);
  own.px(x + 1, y + 1, GHOST[3]);
  own.outline(INK);
  target.paste(own);
}

/** Mão esquerda; a direita é o espelho. `grip` 0 aberta, 1 estrangulando. */
function hand(grip) {
  const own = new Canvas();
  const dx = lerp(-4, 3, grip);
  const palm = [15 + dx, 62];
  // Punho fino que some na fumaça.
  own.ribbon([[2, 78], [7 + dx * 0.5, 72], palm], { width: (t) => lerp(2, 7, t), color: (t) => GHOST[t < 0.35 ? 0 : 1], alpha: (t) => (t < 0.2 ? 0.5 : 1) });
  own.ribbon([[4, 75], [9 + dx * 0.5, 69], [palm[0], palm[1] - 1]], { width: (t) => lerp(1, 2.4, t), color: GHOST[2] });
  own.ellipse(palm[0], palm[1], 5.5, 8.5, GHOST[1]);
  own.ellipse(palm[0] - 0.5, palm[1] - 1.5, 3.4, 6, GHOST[2]);
  own.ellipse(palm[0] - 1.5, palm[1] - 3.5, 1.2, 2.5, GHOST[3]);
  own.outline(INK);
  // Polegar sobe até debaixo do queixo; três dedos descem abraçando o pescoço, sem encontrar os do outro lado.
  finger(own, [[palm[0] - 1, 58], [palm[0] + 3 + grip, 52], [palm[0] + 9 + grip * 2, lerp(48, 52, grip)]], 5);
  [[58, 11], [64.5, 12.5], [71, 9.5]].forEach(([y, long]) => {
    const reach = palm[0] + long + grip;
    const curl = lerp(-1.5, 2.5, grip);
    finger(own, [[palm[0] + 2, y - 0.5], [palm[0] + 7, y - 2], [reach, y - 1 + curl * 0.4], [reach + 1.5, y + curl]], 4.6);
  });
  return own;
}

function smoke(canvas, frame, frames) {
  for (const [seed, count, life, size, color, alpha] of [[5, 8, 24, 4.5, "#4b3a86", 0.5], [9, 8, 16, 3, "#7d6cc4", 0.5]]) {
    emit(canvas, {
      seed, count, life, frame, frames,
      spawn: (random, index) => ({ side: index % 2 ? 1 : -1, x: 22 + random() * 6, y: 67 + random() * 7, vx: -(0.35 + random() * 0.4), vy: random() * 0.35 - 0.1 }),
      draw: (c, p) => {
        const x = 36 + p.side * (36 - p.x);
        c.disc(x, p.y, lerp(1.2, size, p.age), color, alpha * fade(p.age, 0.2, 0.6));
        c.px(x + p.side * Math.cos(p.age * TAU) * 3, p.y + Math.sin(p.age * TAU) * 3, GHOST[3], fade(p.age, 0.2, 0.5));
      },
    });
  }
}

/** Aro que encolhe com o aperto e vai do azulado ao arroxeado. */
function collar(canvas, grip, phase) {
  const radius = lerp(23, 21, grip);
  const tint = (a, b) => mix(a, b, grip);
  canvas.ring(36, 50, radius - 1, INK);
  canvas.ring(36, 50, radius, tint("#2f6fa8", "#5a1f78"));
  canvas.ring(36, 50, radius + 1, tint("#63b4e0", "#9a3fb8"));
  canvas.ring(36, 50, radius + 2, tint("#b8e6f8", "#d27ae0"), { from: 0.55, to: 0.95 });
  canvas.ring(36, 50, radius + 2, tint("#2f6fa8", "#5a1f78"), { from: -0.05, to: 0.55 });
  canvas.ring(36, 50, radius + 3, INK);
  // Linhas de compressão: aparecem só quando aperta.
  if (grip > 0.65) for (const turn of [0.58, 0.67, 0.83, 0.92]) {
    const a = turn * TAU;
    const far = radius + 8 + Math.sin(phase * TAU * 6) * 0.7;
    canvas.line(36 + Math.cos(a) * (radius + 5), 50 + Math.sin(a) * (radius + 5), 36 + Math.cos(a) * far, 50 + Math.sin(a) * far, "#c66ee0", 1);
  }
}

/** Perfil do pulmão direito, linha a linha: [borda interna, borda externa] a partir do eixo. */
const LOBE = [[3, 5], [3, 7], [2, 8], [2, 9], [2, 10], [2, 10], [2, 11], [2, 11], [2, 12], [3, 12], [3, 12], [4, 12], [5, 13], [6, 13], [7, 13], [8, 12], [10, 11]];

/** Par de pulmões que murcha: estreita, encurta, enruga e arroxeia. */
function lungs(canvas, air) {
  const own = new Canvas();
  const tone = (full, empty) => mix(empty, full, air);
  const tones = [tone("#8e2f4a", "#3d2858"), tone("#c9546a", "#644a82"), tone("#ee8a93", "#8a70aa"), tone("#ffc4c0", "#b7a2d0")];
  const wide = lerp(0.62, 1, air);
  const rows = Math.round(lerp(13, LOBE.length, air));
  const top = 7 + Math.round((LOBE.length - rows) * 0.7);
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const [inner, outer] = LOBE[Math.round((row / (rows - 1)) * (LOBE.length - 1))];
      const near = Math.max(2, Math.round(inner * wide));
      const far = Math.round(outer * wide) - (air < 0.5 && row % 4 === 2 ? 2 : 0);
      for (let d = near; d <= far; d++) {
        const v = (d - near) / Math.max(1, far - near);
        const t = row / (rows - 1);
        const shade = v > 0.82 || t > 0.9 ? 0 : v > 0.66 || t > 0.74 ? 1 : v > 0.3 && v < 0.55 && t > 0.1 && t < 0.4 ? 3 : 2;
        own.px(36 + side * d, top + row, tones[shade]);
      }
    }
    // Brônquios saindo da forquilha.
    const fork = top + Math.round(rows * 0.35);
    own.line(36 + side, fork - 1, 36 + side * Math.round(7 * wide), fork + 3, tones[0]);
    own.line(36 + side * Math.round(4 * wide), fork + 1, 36 + side * Math.round(5 * wide), fork + 6, tones[0]);
    own.line(36 + side * Math.round(5 * wide), fork + 2, 36 + side * Math.round(9 * wide), fork, tones[0]);
  }
  own.outline(INK);
  const pipe = new Canvas();
  for (let y = 3; y <= top + Math.round(rows * 0.35) - 1; y++) {
    pipe.px(35, y, "#f0e6da");
    pipe.px(36, y, y % 3 ? "#d9c6b8" : "#8d7670");
    pipe.px(37, y, y % 3 ? "#a89088" : "#8d7670");
  }
  pipe.outline(INK);
  canvas.paste(own);
  canvas.paste(pipe);
  // Setas espremendo os pulmões quando o ar acaba.
  if (air < 0.3) for (const side of [-1, 1]) {
    const x = 36 + side * 15;
    for (const [dx, dy] of [[0, 0], [1, -1], [1, 1], [2, -2], [2, 2]]) {
      canvas.px(x + side * dx, 16 + dy, "#d27ae0");
      canvas.px(x + side * (dx + 1), 16 + dy, "#7a2f96");
    }
  }
}

const BUBBLES = [
  ["...kkk...", ".kkbbbkk.", ".kbwwbbk.", "kbww...bk", "kbw....bk", "kb....dbk", ".kb..ddk.", ".kkbbbkk.", "...kkk..."],
  ["..kkk..", ".kwwbk.", "kwb..bk", "kb...bk", "kb..dbk", ".kbddk.", "..kkk.."],
  [".kkk.", "kwbbk", "kb.bk", "kbbdk", ".kkk."],
  ["..k..", ".kwk.", "kb.dk", ".kdk.", "..k.."],
];

/** Bolhas que escapam na hora do aperto, cada uma menor que a anterior. */
function bubbles(canvas, frame, frames) {
  const palette = { k: "#10223c", b: "#8fd4f4", w: "#ffffff", d: "#3f86c4" };
  for (const side of [-1, 1]) BUBBLES.forEach((art, index) => {
    const born = 5 + index * 3 + (side > 0 ? 2 : 0);
    const life = 12;
    const time = (((frame - born) % frames) + frames) % frames;
    if (time >= life) return;
    const t = time / life;
    const x = 36 + side * (lerp(14, 29, Math.sqrt(t)) + Math.sin(t * TAU * 1.5 + index) * 1.5 - index);
    const y = lerp(52, 8 + index * 4, t);
    canvas.sprite(art, palette, x, y, { alpha: fade(t, 0, 0.2) });
  });
}

export default {
  id: "suffocating",
  label: "Sufocando",
  frames: 24,
  still: 11,
  severity: 5,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Alivia, abre um pouco mais (antecipa), aperta, segura tremendo, solta.
    const grip = curve([[0, 0.2], [0.14, 0], [0.34, 1], [0.7, 1], [0.92, 0.12], [1, 0.2]], phase);
    const air = curve([[0, 0.8], [0.17, 1], [0.45, 0.15], [0.7, 0], [1, 0.8]], phase);
    const shake = phase > 0.34 && phase < 0.7 ? (frame % 2 ? 1 : 0) : 0;
    smoke(canvas, frame, frames);
    collar(canvas, grip, phase);
    const left = hand(grip);
    canvas.paste(left, shake, 0);
    for (let y = 0; y < left.height; y++) for (let x = 0; x < left.width; x++) {
      const at = (y * left.width + x) * 4;
      if (left.data[at + 3]) canvas.px(72 - x - shake, y, [left.data[at], left.data[at + 1], left.data[at + 2]], left.data[at + 3] / 255);
    }
    lungs(canvas, air);
    bubbles(canvas, frame, frames);
  },
};
