// Incapacitado. Guia: 01_AndrewFM01/boss_death do Effekseer (golpe final seguido de fumaça lenta que sobe
// acelerando e esmaece). Aqui um X grande se fecha, um véu cinza desce sobre o retrato e a arma fica caída.
import { Canvas, clamp, curve, easeOut, fade, lerp } from "../engine.mjs";

const INK = "#140c10";
const [XC, YC] = [36, 18];

/** Uma barra do X: grossa, com luz em cima, sombra embaixo e contorno próprio. */
function bar(canvas, angle, half) {
  const own = new Canvas();
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  for (let y = 0; y < 44; y++) for (let x = 6; x < 67; x++) {
    const u = (x - XC) * c + (y - YC) * s;
    const v = -(x - XC) * s + (y - YC) * c;
    const wide = 3.6 + (Math.abs(u) / half) * 1.2;
    if (Math.abs(u) > half || Math.abs(v) > wide) continue;
    const up = v * c;
    own.px(x, y, up < -wide + 1.6 ? "#ff9a8a" : up > wide - 1.8 ? "#7c1222" : "#d62c38");
  }
  own.outline(INK);
  canvas.paste(own);
}

/** Véu cinza: faixas que descem sobre o retrato, sem esconder o rosto. */
function veil(canvas, phase) {
  for (let y = 29; y < 74; y++) for (let x = 14; x < 59; x++) {
    if (Math.hypot(x - 36, y - 50) > 21) continue;
    const wave = -Math.abs(Math.sin((x - 36) * 0.28)) * 3;
    const t = ((y + wave - 29) / 45 - phase + 2) % 1;
    canvas.px(x, y, t > 0.94 ? "#24242e" : "#4c4c5a", t > 0.8 ? 0.5 : 0.25);
  }
}

function rim(canvas) {
  const own = new Canvas();
  own.ring(36, 50, 21, "#6c6c78", { width: 4 });
  own.ring(36, 50, 23, "#a8a8b4", { from: 0.5, to: 1 });
  own.ring(36, 50, 24, "#d2d2dc", { from: 0.56, to: 0.72 });
  own.ring(36, 50, 21, "#3e3e4a", { from: 0, to: 0.5 });
  own.outline(INK);
  canvas.paste(own);
}

/** Espada largada aos pés do aro. */
function sword(canvas) {
  const own = new Canvas();
  own.ribbon([[25, 78], [55, 76]], { width: (t) => (t > 0.85 ? lerp(5, 1, (t - 0.85) / 0.15) : 5), color: "#aab2c4" });
  own.line(25, 76, 52, 74, "#eef2fa");
  own.line(26, 79, 52, 78, "#636b80");
  own.line(23, 72, 23, 82, "#d9a43a", 1, 3);
  own.line(14, 78, 22, 78, "#8a5a2c", 1, 3);
  own.disc(13, 79, 2.4, "#d9a43a");
  own.outline(INK);
  canvas.paste(own);
}

/** Fumaça final: dois rolos de cada lado, ondulados, que sobem acelerando e se desfazem. */
function smoke(canvas, phase) {
  for (let index = 0; index < 4; index++) {
    const side = index % 2 ? 1 : -1;
    const t = ((phase - 0.36 - index * 0.25 + 2) % 1) / 0.9;
    if (t >= 1) continue;
    const own = new Canvas();
    const x = 36 + side * (24 + t * 3);
    const y = 76 - 14 * t - 26 * t * t;
    const points = Array.from({ length: 14 }, (_, step) => {
      const u = step / 13;
      return [x + side * Math.sin(u * 7 - t * 6 + index) * (1 + 2.5 * u), y + 3 - u * (8 + 8 * t)];
    });
    own.ribbon(points, { width: (u) => lerp(3.5, 1, u), color: "#b4b4c2" });
    for (const [dx, dy, r] of [[0, 2, 1], [-side * 3, 4, 0.65], [side * 2, 0, 0.6]]) {
      const size = lerp(2.5, 4.5, easeOut(t)) * r;
      own.disc(x + dx, y + dy, size, "#8a8a98");
      own.disc(x + dx - 0.6, y + dy - 0.8, size * 0.65, "#d4d4de");
    }
    own.outline("#34343e");
    canvas.paste(own, 0, 0, fade(t, 0.12, 0.5));
  }
}

export default {
  id: "incapacitated",
  label: "Incapacitado",
  frames: 24,
  still: 14,
  severity: 5,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // 0 aberto, 1 fechado em X. Abre devagar, segura um instante e bate.
    const shut = curve([[0, 1], [0.04, 1], [0.21, 0.25], [0.27, 0.15], [0.375, 1], [0.42, 0.93], [0.46, 1], [1, 1]], phase);
    const thud = frame === 9 ? 2 : frame === 10 ? 1 : 0;
    rim(canvas);
    veil(canvas, phase);
    sword(canvas);
    smoke(canvas, phase);
    const angle = lerp(0.36, 0.72, shut);
    const half = lerp(21, 19, clamp(shut));
    const x = new Canvas();
    bar(x, angle, half);
    bar(x, -angle, half);
    canvas.paste(x, 0, thud);
    // Choque do fechamento: traços curtos dos dois lados.
    if (frame >= 9 && frame <= 13) {
      const far = 19 + (frame - 9) * 2;
      for (const side of [-1, 1]) for (const lean of [-0.45, 0, 0.45]) {
        const at = (r) => [XC + side * Math.cos(lean) * r, YC + Math.sin(lean) * r];
        const [a, b] = [at(far), at(far + 5 - (frame - 9))];
        canvas.line(a[0], a[1] + 1, b[0], b[1] + 1, INK);
        canvas.line(...a, ...b, "#f4f0f8");
      }
    }
  },
};
