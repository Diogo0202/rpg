// Exausto. Guia: 01_Pierre01/Atmosphere do Effekseer (partículas iguais, nascimento escalonado, deriva lenta e
// sumiço por opacidade). Aqui o peso desce: ondas caídas nos ombros, bafo grosso e a barra quase zerada.
import { Canvas, TAU, clamp, curve, fade, lerp, pulse } from "../engine.mjs";

const INK = "#160c1e";
const SLUMP = ["#c9c0ee", "#8b7cc4", "#54467e"];

/** Barra comprida, quase vazia, que verga no meio e pende para a direita. */
function gauge(canvas, sag, glow) {
  const own = new Canvas();
  for (let x = 0; x < 56; x++) {
    const u = x / 55;
    const top = Math.round(6 + u * u * (5 + sag * 3) + Math.sin(u * Math.PI) * sag * 2);
    for (let y = 0; y < 14; y++) {
      if ((x === 0 || x === 55) && (y === 0 || y === 13)) continue;
      const frame = x < 3 || x > 52 || y < 3 || y > 10;
      let color = y < 5 ? "#1c1622" : "#2e2636";
      if (frame) color = y === 0 || x === 0 ? "#e4def0" : y > 11 || x > 53 ? "#5a5070" : "#a196b8";
      else if (x < 11) {
        const lit = ["#ffb08a", "#ff4b3a", "#a8141e"];
        const dim = ["#a8584c", "#8c2a2a", "#54121c"];
        const tone = y < 5 ? 0 : y > 8 ? 2 : 1;
        color = glow > 0.66 ? lit[tone] : glow > 0.33 ? (tone === 1 ? "#cc3a32" : lit[2]) : dim[tone];
      } else if ((x - 3) % 10 === 9) color = "#54486a";
      own.px(8 + x, top + y, color);
    }
  }
  own.outline(INK);
  canvas.paste(own);
}

/** Ombros que cedem: o tronco por trás do aro, que desaba a cada soltar de ar. */
function shoulders(canvas, sag) {
  const own = new Canvas();
  for (let x = 4; x <= 67; x++) {
    // Do pescoço para fora o ombro cai; no desabar, a ponta desce mais que o meio.
    const u = Math.abs(x - 35.5) / 31.5;
    const top = Math.round(53 + sag * 3 + u ** 1.7 * (13 + sag * 8) + (u > 0.9 ? (u - 0.9) * 40 : 0));
    for (let y = top; y <= 80; y++) {
      if (Math.hypot(x - 36, y - 50) <= 23) continue;
      own.px(x, y, y < top + 2 ? SLUMP[0] : y < top + 7 && x < 50 ? SLUMP[1] : SLUMP[2]);
    }
  }
  own.outline(INK);
  canvas.paste(own);
}

/** Ondas caídas: traços moles que escorrem de cima dos ombros e somem. */
function slump(canvas, phase, side) {
  for (let index = 0; index < 2; index++) {
    const t = (phase + index / 2 + (side > 0 ? 0.25 : 0)) % 1;
    const own = new Canvas();
    const y = lerp(36, 52, t * t * 0.5 + t * 0.5);
    const points = Array.from({ length: 8 }, (_, step) => {
      const u = step / 7;
      return [36 + side * (25 + u * 8), y + u * u * lerp(2, 8, t)];
    });
    own.ribbon(points, { width: () => 2, color: SLUMP[0] });
    own.outline(INK);
    canvas.paste(own, 0, 0, fade(t, 0.25, 0.4));
  }
}

/** Bafo pesado: nuvem que despenca dos dois lados do queixo e se arrasta no chão. */
function breathe(canvas, phase) {
  const t = clamp(((phase - 0.3 + 1) % 1) / 0.62);
  if (t >= 1) return;
  const go = 1 - (1 - t) ** 2;
  for (const side of [-1, 1]) {
    const own = new Canvas();
    const x = 36 + side * (4 + 16 * go);
    const y = 71 + 5 * go;
    const size = lerp(2.5, 6, go);
    for (const [dx, dy, r] of [[-7, -1, 0.6], [0, 0, 1], [6, 1, 0.75], [1, -4, 0.65]]) {
      own.disc(x + side * dx * go, y + dy * go, size * r, "#9d93b8");
      own.disc(x + side * dx * go - 0.5, y + dy * go - 1, size * r * 0.68, "#dcd5ee");
    }
    own.outline("#3a2f52");
    canvas.paste(own, 0, 0, fade(t, 0.08, 0.45));
  }
}

function sweat(canvas, phase) {
  const own = new Canvas();
  const t = (phase + 0.1) % 1;
  if (t > 0.8) return;
  const water = { h: "#d8f4ff", w: "#ffffff", l: "#6cc4f4", s: "#2a78c0" };
  const art = ["...h...", "..hll..", "..hll..", ".hllll.", "hwlllls", "hlllsss", ".sssss."];
  own.sprite(art, water, 57, lerp(30, 48, t * t));
  own.sprite(art.slice(1), water, 14, lerp(34, 50, ((t + 0.5) % 0.8) ** 2));
  own.outline(INK);
  canvas.paste(own, 0, 0, fade(t / 0.8, 0.1, 0.2));
}

function rim(canvas, sag) {
  const own = new Canvas();
  // Aro que derrete para baixo a cada fôlego.
  for (let step = 0; step < 300; step++) {
    const a = (step / 300) * TAU;
    const low = Math.max(0, Math.sin(a));
    for (let d = 0; d <= 1 + low * 2; d += 0.5) {
      own.px(36 + Math.cos(a) * (22 + d), 50 + Math.sin(a) * (22 + d) + low ** 3 * sag * 2, Math.sin(a) < -0.5 ? SLUMP[0] : Math.sin(a) < 0.4 ? SLUMP[1] : SLUMP[2]);
    }
  }
  own.outline(INK);
  canvas.paste(own);
}

export default {
  id: "exhausted",
  label: "Exausto",
  frames: 24,
  still: 11,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Um fôlego longo: puxa com esforço, segura e desaba.
    const sag = curve([[0, 0.7], [0.25, 0], [0.32, 0], [0.55, 1], [0.7, 0.85], [1, 0.7]], phase);
    shoulders(canvas, sag);
    rim(canvas, sag);
    slump(canvas, phase, -1);
    slump(canvas, phase, 1);
    sweat(canvas, phase);
    gauge(canvas, sag, pulse(phase + 0.5));
    breathe(canvas, phase);
  },
};
