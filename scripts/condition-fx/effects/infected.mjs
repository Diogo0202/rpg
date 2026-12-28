/**
 * Infeccionado. Guia: 01_Pierre02/LossOfBlood do Effekseer — de lá vêm os jatos curtos em rajada que saem
 * de um ponto da borda, as gotas com impulso inicial, queda e vida desencontrada e o rastro que escorre.
 * Aqui o sinal é ferida e pus: veias que crescem do aro, pústula que incha e estoura, moscas.
 */
import { Canvas, FRAME, TAU, clamp, curve, easeOut, lerp, mix, rng } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const DARK = "#24091c";
const PUS = ["#7a5214", "#b88a1f", "#e2bd3c", "#f6e27a", "#fff9d0"];
const FLESH = ["#4a1230", "#7e2245", "#b23a52", "#dc6a68"];
const PURPLE = ["#3b1650", "#6d2b84", "#a557b4"];
const GREEN = ["#2c4418", "#57762a", "#97b43c"];

const at = (angle, radius) => [CX + Math.cos(angle * TAU) * radius, CY + Math.sin(angle * TAU) * radius];

/** Veias: tronco em (ângulo, raio) do aro para dentro, serpenteando de leve, com dois galhos abertos. */
const VEINS = [[0.99, 12], [0.16, 11], [0.3, 9], [0.47, 12], [0.6, 12], [0.73, 9]].map(([angle, depth], index) => {
  const side = index % 2 ? 1 : -1;
  const wiggle = [0, 0.016, -0.006, 0.024, 0.01, 0.036];
  const trunk = (step) => [angle + wiggle[step] * side, 22 - depth * (step / 5)];
  const branch = (from, turn, reach) => {
    const [origin, start] = trunk(from);
    return [at(origin, start), at(origin + turn * 0.6, start - reach * 0.35), at(origin + turn, start - reach * 0.5), at(origin + turn * 1.7, start - reach * 0.8)];
  };
  return {
    path: wiggle.map((_, step) => at(...trunk(step))),
    forks: [branch(1, -0.048 * side, 5.5), branch(3, 0.05 * side, 4.5)],
    tones: index % 2 ? GREEN : PURPLE, delay: index * 0.13,
  };
});

const cut = (points, length) => {
  const total = (points.length - 1) * clamp(length);
  const whole = Math.floor(total);
  const out = points.slice(0, whole + 1);
  if (whole < points.length - 1) {
    const [a, b] = [points[whole], points[whole + 1]];
    out.push([lerp(a[0], b[0], total - whole), lerp(a[1], b[1], total - whole)]);
  }
  return out;
};

function veins(canvas, phase) {
  for (const vein of VEINS) {
    const grow = curve([[0, 0.7], [0.3, 0.95], [0.45, 0.9], [0.68, 1], [1, 0.7]], phase + vein.delay);
    const fork = curve([[0, 0.35], [0.45, 0.6], [0.75, 1], [1, 0.35]], phase + vein.delay);
    // Sangue ruim correndo pela veia, duas vezes por volta.
    const beat = (phase * 2 + vein.delay) % 1;
    for (const [points, length, thick] of [[vein.path, grow, 2.6], [vein.forks[0], fork, 1], [vein.forks[1], fork, 1]]) {
      const trail = cut(points, length);
      if (trail.length < 2) continue;
      // Posição na veia inteira, mesmo com ela encolhida.
      const whole = (t) => (t * (trail.length - 1)) / (points.length - 1);
      // Pele avermelhada em volta do tronco.
      if (thick > 1) canvas.ribbon(trail, { width: (t) => 4.4 - whole(t) * 2, color: FLESH[2], alpha: () => 0.25 });
      canvas.ribbon(trail, {
        width: (t) => Math.max(1, thick * (1 - whole(t) * 0.7)),
        color: (t) => vein.tones[Math.abs(whole(t) - beat) < 0.16 ? 2 : thick > 1 && whole(t) < 0.55 ? 0 : 1],
      });
    }
  }
}

/** Aro inflamado: carne irregular, com crostas. */
function rim(canvas, phase) {
  const layer = new Canvas();
  const swell = curve([[0, 0], [0.62, 1], [0.7, 0.2], [1, 0]], phase);
  for (let step = 0; step < 220; step++) {
    const angle = step / 220;
    const lump = Math.sin(angle * TAU * 7 + 1) * 0.6 + Math.sin(angle * TAU * 13) * 0.4;
    const near = clamp(1 - Math.abs(((angle - 0.875 + 1.5) % 1) - 0.5) / 0.2);
    const thick = 1.6 + lump * 0.9 + near * (1.6 + swell);
    for (let d = -0.8; d <= thick; d += 0.6) {
      const [x, y] = at(angle, 21 + d);
      const lit = Math.sin(angle * TAU + 2.3) * -0.5 + (d < 0.4 ? -0.6 : d > thick - 0.8 ? 0.7 : 0.1);
      const tone = lit > 0.65 ? 3 : lit > 0 ? 2 : lit > -0.6 ? 1 : 0;
      const green = Math.sin(angle * TAU * 3 + 4) > 0.55 && near < 0.3;
      layer.px(x, y, green ? GREEN[Math.min(2, tone)] : FLESH[tone]);
    }
  }
  layer.outline(DARK);
  canvas.paste(layer);
}

/** Cúpula de pus com luz no alto à esquerda, sobre um colar de pele inflamada. */
function boil(layer, x, y, r, head) {
  for (let py = Math.floor(y - r - 3); py <= y + r + 3; py++) for (let px = Math.floor(x - r - 3); px <= x + r + 3; px++) {
    const dx = px - x;
    const dy = py - y;
    const d = Math.hypot(dx, dy);
    const collar = r + 2.4 + Math.sin(Math.atan2(dy, dx) * 5) * 0.6;
    if (d > collar) continue;
    const light = (-dx - dy) / (r * 1.4);
    if (d > r) { layer.px(px, py, FLESH[light > 0.3 ? 3 : light > -0.4 ? 2 : 1]); continue; }
    const z = Math.sqrt(Math.max(0, 1 - (d / r) ** 2));
    const value = light * 0.75 + z * 0.55;
    let tone = value > 0.82 ? 3 : value > 0.35 ? 2 : value > -0.15 ? 1 : 0;
    let color = PUS[tone];
    // Borda da cúpula puxa para o vermelho da pele esticada.
    if (d > r - 1.6) color = mix(color, FLESH[2], 0.55);
    layer.px(px, py, color);
  }
  // Grumos de pus sob a pele e rachaduras no colar.
  for (const [ux, uy, size] of [[0.4, 0.3, 0.2], [-0.35, 0.42, 0.15], [0.1, -0.55, 0.13]]) {
    layer.disc(x + ux * r, y + uy * r, size * r, PUS[3]);
    layer.px(x + ux * r + 1, y + uy * r + 1, PUS[0]);
  }
  for (const turn of [0.1, 0.42, 0.63]) {
    const [c, s] = [Math.cos(turn * TAU), Math.sin(turn * TAU)];
    layer.line(x + c * (r - 1), y + s * (r - 1), x + c * (r + 2), y + s * (r + 2), FLESH[0]);
  }
  // Ponta amarela quase branca, prestes a romper.
  if (head > 0) {
    layer.disc(x + r * 0.08, y - r * 0.05, r * 0.45 * head, PUS[3]);
    layer.disc(x, y - r * 0.12, r * 0.25 * head, PUS[4]);
  }
  layer.px(x - r * 0.45, y - r * 0.5, "#ffffff");
  layer.px(x - r * 0.45 + 1, y - r * 0.5, PUS[4]);
  layer.px(x - r * 0.45, y - r * 0.5 + 1, PUS[4]);
}

/** Ferida aberta depois do estouro: bordas rasgadas, buraco escuro e pus sobrando. */
function crater(layer, x, y, r, ooze) {
  for (let py = Math.floor(y - r - 4); py <= y + r + 4; py++) for (let px = Math.floor(x - r - 4); px <= x + r + 4; px++) {
    const dx = px - x;
    const dy = (py - y) * 1.12;
    const d = Math.hypot(dx, dy);
    const flap = r + 1.4 + Math.max(0, Math.sin(Math.atan2(dy, dx) * 6 + 0.8)) * 2.2;
    if (d > flap) continue;
    const light = (-dx - dy) / (r * 1.5);
    let color = FLESH[light > 0.25 ? 3 : light > -0.35 ? 2 : 1];
    if (d < r * 0.68) color = d < r * 0.4 ? DARK : light > 0 ? FLESH[0] : FLESH[1];
    layer.px(px, py, color);
  }
  layer.ellipse(x + 1, y + r * 0.35, r * 0.5 * ooze, r * 0.3 * ooze, PUS[2]);
  layer.px(x, y + r * 0.3, PUS[4]);
}

const BOIL = [54, 33];
const BURST = 15;

function pustule(canvas, frame) {
  const [x, y] = BOIL;
  const layer = new Canvas();
  if (frame < BURST) {
    // Incha em dois trancos, treme antes de romper.
    const r = curve([[0, 4.6], [0.2, 6.8], [0.28, 6.4], [0.5, 9], [0.56, 8.6], [0.625, 10.4], [1, 10.4]], frame / 24);
    const shake = frame >= 12 ? (frame % 2 ? 1 : -1) : 0;
    boil(layer, x + shake, y, r, clamp((frame - 7) / 6));
  } else {
    const t = (frame - BURST) / (24 - BURST);
    if (t < 0.65) crater(layer, x, y, curve([[0, 8.5], [0.2, 7], [1, 7]], t), 1 - t * 0.4);
    else boil(layer, x, y, lerp(5.2, 4.6, (t - 0.65) / 0.35), 0);
    // Fio de pus que escorre da ferida e pinga.
    const drop = easeOut(clamp(t * 1.2));
    const length = 3 + drop * 12;
    const fade = t > 0.78 ? 0.5 : 1;
    layer.ribbon([[x + 2, y + 4], [x + 3, y + 4 + length * 0.55], [x + 3, y + 4 + length]], { width: (s) => (s > 0.85 ? 3 : 1.8), color: (s) => (s > 0.85 ? PUS[2] : PUS[1]), alpha: () => fade });
    layer.px(x + 2, y + 3 + length, PUS[4]);
  }
  // Pústula menor do outro lado, em contratempo.
  const small = curve([[0, 2.6], [0.3, 2.4], [0.8, 4.4], [0.86, 2.4], [1, 2.6]], (frame / 24 + 0.35) % 1);
  boil(layer, 19, 65, small, 0);
  layer.outline(DARK);
  canvas.paste(layer);
}

/** Rajada de gotas no estouro: sobe, cai e encolhe. */
function spray(canvas, frame) {
  const layer = new Canvas();
  const [x, y] = BOIL;
  const age = frame - BURST;
  if (age < 0) return;
  for (let index = 0; index < 11; index++) {
    const random = rng(97 + index);
    const angle = 0.61 + (index / 10) * 0.45 + (random() - 0.5) * 0.03;
    const speed = 1.6 + random() * 1.3;
    const life = 6 + Math.floor(random() * 4);
    if (age >= life) continue;
    const move = (t) => [
      x + Math.cos(angle * TAU) * (5 + speed * t * (1 - t * 0.06)),
      y + Math.sin(angle * TAU) * (5 + speed * t) + 0.28 * t * t,
    ];
    const head = move(age + 0.6);
    const tail = move(Math.max(0, age - 0.5));
    const r = (index % 3 === 0 ? 2.1 : 1.4) * (1 - (age / life) * 0.45);
    const tones = index % 4 === 3 ? [FLESH[2], FLESH[3], "#ffd0c0"] : [PUS[1], PUS[2], PUS[4]];
    layer.ribbon([tail, head], { width: (t) => 1 + t * r, color: tones[0] });
    layer.disc(head[0], head[1], r, tones[1]);
    layer.px(head[0] - 0.6, head[1] - 0.6, tones[2]);
  }
  layer.outline(DARK);
  canvas.paste(layer);
}

/** Mosca de perfil, olhando para a direita: asas para cima e asas deitadas. */
const FLY = [
  ["ww.......", "wWWw.....", ".wWWw....", "..wWWkk..", ".kkkkkkrr", "kgkgkkkrr", ".kkkk.l..", ".l..l..l."],
  [".........", ".........", "wwww.....", "wWWWWkk..", ".wwWWkkrr", "kgkwwkkrr", ".kkkk.l..", "l..l....l"],
];

/** Voo nervoso: soma de voltas inteiras de frequências diferentes, fecha em loop. */
function flies(canvas, frame, frames) {
  const layer = new Canvas();
  const swarm = [[17, 15, 11, 7, 0.1], [40, 11, 10, 5, 0.55], [10, 46, 4, 9, 0.8]];
  swarm.forEach(([x, y, rx, ry, seed], index) => {
    const p = frame / frames + seed;
    const fx = x + rx * 0.65 * Math.sin(TAU * p) + rx * 0.35 * Math.sin(TAU * p * 3 + index * 2);
    const fy = y + ry * 0.55 * Math.sin(TAU * p * 2 + 1) + ry * 0.45 * Math.cos(TAU * p * 3 + index);
    // Vira o corpo para o lado em que está voando.
    const left = Math.cos(TAU * p) * rx * 0.65 + Math.cos(TAU * p * 3 + index * 2) * rx * 1.05 < 0;
    layer.sprite(FLY[(frame + index) % 2], { w: "#9aaac2", W: "#e4ecf8", k: "#342a3c", g: "#8a9a42", r: "#c8362e", l: "#7a687e" }, fx, fy, { flip: left });
  });
  layer.outline("#0d0710");
  canvas.paste(layer);
}

export default {
  id: "infected",
  label: "Infeccionado",
  frames: 24,
  still: 13,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    veins(canvas, phase);
    rim(canvas, phase);
    pustule(canvas, frame);
    spray(canvas, frame);
    flies(canvas, frame, frames);
  },
};
