// Assustado: uma sombra de garras e olhos cresce por trás, gotas de suor escorrem e o aro treme.
// Guia: MagicDark do Effekseer. Dele vêm o olho (hitomi) aceso sobre massa escura e a névoa (moya) que
// ondula devagar atrás do alvo, em ritmo diferente das partículas da frente.
import { Canvas, FRAME, TAU, curve, emit, fade, lerp, pulse } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#120820";
const BODY = "#2b1645";
const RIM = "#8a58c8";
// Cresce devagar, estaca, avança e recua.
const LOOM = [[0, 0], [0.3, 0.35], [0.55, 0.45], [0.7, 1], [0.82, 0.92], [1, 0]];

/** Remove o que ficaria na frente do retrato: a sombra está atrás. */
function behind(layer) {
  for (let y = 0; y < layer.height; y++) for (let x = 0; x < layer.width; x++) {
    if (Math.hypot(x - CX, y - CY) <= FRAME.portraitRadius) layer.data[(y * layer.width + x) * 4 + 3] = 0;
  }
}

function shadow(canvas, loom, phase) {
  const layer = new Canvas();
  const top = lerp(12, 3, loom);
  const wide = lerp(22, 30, loom);
  // Cabeça com chifres e ombros largos, com a borda em labaredas.
  layer.ellipse(CX, top + 14, 13 + loom * 5, 13 + loom, BODY);
  for (let y = Math.round(top + 22); y < 68; y++) {
    const t = (y - top - 22) / 40;
    const flame = Math.sin(y * 0.55 - TAU * phase * 2) * 2.2;
    const half = Math.min(wide, 17 + t * 36) + flame - Math.max(0, t - 0.45) * 45;
    layer.line(CX - half, y, CX + half, y, BODY);
  }
  for (const side of [-1, 1]) layer.ribbon(
    [[CX + side * 9, top + 7], [CX + side * 17, top + 3], [CX + side * 20, top - 3]],
    { width: (t) => 6 * (1 - t) + 1, color: BODY },
  );
  behind(layer);
  layer.outline(RIM);
  layer.outline(INK);
  canvas.paste(layer);

  // Olhos oblíquos que se arregalam no avanço.
  const eyes = new Canvas();
  const y = Math.round(top + 13);
  const art = loom > 0.6
    ? ["yy.....", "yyyyy..", "ywwwyyy", ".ywwryy", "..yyyy."]
    : ["yy.....", ".yyyy..", ".ywwryy", "...yyy."];
  for (const side of [-1, 1]) eyes.sprite(art, { y: "#ffc22e", w: "#fff6c0", r: "#c22a1a" }, CX + side * 7, y, { flip: side > 0 });
  eyes.outline("#d4501c", 0.75);
  eyes.outline(INK);
  canvas.paste(eyes);
}

/** Mão em garra que abraça o aro pela lateral. */
function claw(canvas, side, loom) {
  const layer = new Canvas();
  const HAND = "#553289";
  const x = (dx) => CX + side * dx;
  const reach = loom * 4;
  layer.ribbon([[x(31), 70], [x(31), 58], [x(28 - reach / 2), 47]], { width: (t) => 8 - 2 * t, color: HAND });
  layer.disc(x(28 - reach / 2), 47, 5, HAND);
  const fingers = [
    [[28, 44], [27, 34], [20 - reach, 33]],
    [[27, 47], [23, 41], [17 - reach, 44]],
    [[27, 50], [22, 49], [18 - reach, 55]],
    [[28, 52], [24, 58], [21 - reach, 64]],
  ];
  for (const [a, b, c] of fingers) {
    layer.ribbon([[x(a[0] - reach / 2), a[1]], [x(b[0] - reach / 2), b[1]], [x(c[0]), c[1]]], { width: (t) => 4.4 - 3 * t, color: HAND });
  }
  layer.outline("#a878e0");
  layer.outline(INK);
  // Unhas claras nas pontas.
  for (const [, b, c] of fingers) {
    const tip = [x(c[0]), c[1]];
    const back = [lerp(tip[0], x(b[0] - reach / 2), 0.3), lerp(tip[1], b[1], 0.3)];
    layer.ribbon([back, tip], { width: (t) => 2.2 - 1.4 * t, color: (t) => (t < 0.5 ? "#b9a6d8" : "#f4ecff") });
  }
  canvas.paste(layer);
}

const DROP = ["...o...", "..oho..", "..obo..", ".ohbbo.", "owhbbbo", "owbbbso", "obbbsso", ".obsso.", "..ooo.."];
const WATER = { o: "#0c2a4a", h: "#e8fbff", w: "#e8fbff", b: "#63c2f2", s: "#2d7fc4" };

export default {
  id: "frightened",
  label: "Assustado",
  frames: 24,
  still: 17,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    const loom = curve(LOOM, phase);
    // Tremor: 1 px de um lado para o outro, mais forte quando a sombra avança.
    const shake = (frame % 2 ? 1 : -1) * (loom > 0.3 ? 1 : 0);

    shadow(canvas, loom, phase);

    const rim = new Canvas();
    rim.ring(CX + shake, CY, 22, "#4a2a72", { width: 2 });
    rim.outline(INK);
    canvas.paste(rim);

    for (const side of [-1, 1]) claw(canvas, side, curve(LOOM, phase - 0.05));

    // Riscos de tremor sob o aro.
    const jitter = new Canvas();
    for (const side of [-1, 1]) for (const [turn, length] of [[0.19, 0.05], [0.135, 0.035]]) {
      const from = side > 0 ? turn : 0.5 - turn - length;
      jitter.ring(CX - shake, CY, 27 + (turn < 0.15 ? 2 : 0), "#e9dcff", { from, to: from + length, width: 1 });
    }
    jitter.outline(INK);
    canvas.paste(jitter);

    // Gotas de suor que brotam na testa e escorrem.
    for (const [x, y, delay] of [[19, 32, 0], [54, 34, 0.45], [16, 47, 0.72]]) {
      const age = (phase - delay + 1) % 1;
      if (age > 0.8) continue;
      const t = age / 0.8;
      canvas.sprite(DROP, WATER, x + shake, y + 16 * t * t, { alpha: fade(t, 0.12, 0.25) });
    }
    emit(canvas, {
      seed: 12, count: 6, life: 14, frame, frames,
      spawn: (random) => ({ x: 8 + random() * 56, y: 78 + random() * 4, vy: -0.35, vx: (random() - 0.5) * 0.2 }),
      draw: (target, p) => target.disc(p.x, p.y, 2.4 * (1 - p.age) + 0.5, BODY, 0.75 * pulse(p.age)),
    });
  },
};
