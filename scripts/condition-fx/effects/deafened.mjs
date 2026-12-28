/**
 * Surdo: orelha riscada no alto; ondas sonoras chegam pelos lados, batem no aro e se despedaçam.
 * Guia: MagicShield do Effekseer. Dele vêm os anéis curtos em sequência no ponto de impacto (vida curta,
 * nascimento escalonado) e as faíscas miúdas com velocidade própria saindo da barreira.
 */
import { Canvas, TAU, clamp, curve, easeIn, easeOut, rng } from "../engine.mjs";

const INK = "#140d14";
const EAR = [
  "......ooooooo......",
  "....oohhhhhhhoo....",
  "...ohhlllllllllo...",
  "..ohllbbbbbbbbbbo..",
  ".ohllbsssssssbbbbo.",
  ".ohlbsdddddddsbbbo.",
  "ohlbsdbbbbbbbdsbbbo",
  "ohlbsblllllbbddsbbo",
  "ohlbsblbbbbsbbdsbso",
  "ohlbbsblbssddbdsbso",
  "ohlbbbsblsdddsdbbso",
  "ohlbbbbslsdddsdbso.",
  ".ohlbbbbllsddsbbso.",
  ".ohlbbblllbsdsbso..",
  "..ohlbbllbsddbbso..",
  "..ohlbbbbsdddbso...",
  "...ohlbbbbssbbso...",
  "...ohlllbbbbbso....",
  "....ohllllbbbso....",
  "....ohhlllbbso.....",
  ".....ohlbbbso......",
  "......osssso.......",
  ".......oooo........",
];
const SKIN = { o: INK, h: "#ffe6cc", l: "#f2bd94", b: "#d38f6b", s: "#9c5a48", d: "#5a2c2c" };
const WAVE = { dark: "#2f6f8f", base: "#6fc3df", light: "#e8fbff" };

/** Frente de onda ")" (side -1 vem da esquerda). `front` é a distância até o centro do retrato. */
function wave(canvas, side, front, size, alpha) {
  const layer = new Canvas();
  const radius = 13;
  const center = 36 + side * (front + radius);
  const turn = side < 0 ? 0 : 0.5;
  for (let t = -1; t <= 1.001; t += 0.04) {
    const angle = (turn + t * 0.112 * size) * TAU;
    const x = center + Math.cos(angle) * radius;
    const y = 50 + Math.sin(angle) * radius;
    const thick = Math.abs(t) < 0.65;
    layer.px(x, y, Math.abs(t) < 0.45 ? WAVE.light : WAVE.base);
    if (thick) layer.px(x + side, y, Math.abs(t) < 0.3 ? WAVE.base : WAVE.dark);
  }
  // Eco: segundo arco, menor, logo atrás da frente.
  for (let t = -1; t <= 1.001; t += 0.06) {
    const angle = (turn + t * 0.075 * size) * TAU;
    const x = center + side * 5 + Math.cos(angle) * radius;
    const y = 50 + Math.sin(angle) * radius;
    layer.px(x, y, Math.abs(t) < 0.5 ? WAVE.base : WAVE.dark);
  }
  layer.outline(INK);
  canvas.paste(layer, 0, 0, alpha);
}

/** Estilhaços: a onda vira cacos que saltam para fora e caem. */
function shatter(canvas, side, age, seed) {
  const random = rng(seed);
  const time = age * 6;
  const layer = new Canvas();
  for (let index = 0; index < 16; index++) {
    const along = (index / 15) * 2 - 1;
    const startY = 50 + along * 10;
    const startX = 36 + side * (26 + along * along * 3);
    const speed = 0.5 + random() * 1.1;
    const x = clamp(startX + side * speed * time, 2, 69);
    const y = startY + along * (0.5 + random() * 0.6) * time + 0.14 * time * time;
    const color = [WAVE.light, WAVE.base, WAVE.light, WAVE.dark][index % 4];
    const big = index % 2 === 0 && age < 0.55;
    layer.px(x, y, color);
    if (big) { layer.px(x + 1, y, WAVE.base); layer.px(x, y + 1, WAVE.dark); }
    else if (age < 0.7) layer.px(x, y + 1, WAVE.base);
  }
  layer.outline(INK, age < 0.6 ? 1 : 0.5);
  canvas.paste(layer, 0, 0, age > 0.7 ? 0.6 : 1);
}

/** Ondulação da barreira no ponto de contato: dois arcos curtos, um atrás do outro. */
function ripple(canvas, side, time) {
  const turn = side < 0 ? 0.5 : 0;
  for (const delay of [0, 2]) {
    const age = (time - delay) / 4;
    if (age < 0 || age >= 1) continue;
    const radius = 3 + 6 * easeOut(age);
    const layer = new Canvas();
    layer.ring(36 + side * 22, 50, radius, delay ? "#6fc3df" : "#e8fbff", { from: turn - 0.2, to: turn + 0.2 });
    layer.outline("#2f6f8f");
    canvas.paste(layer, 0, 0, 1 - age * 0.7);
  }
}

/** Placa abafadora presa ao aro, que recua e acende no impacto. */
function muffler(canvas, side, hit) {
  const layer = new Canvas();
  const turn = side < 0 ? 0.5 : 0;
  const shift = hit > 0.7 ? -side : 0;
  const tones = hit > 0.5 ? ["#8d9bb0", "#c9d6e6", "#ffffff"] : ["#4a4f63", "#7b829a", "#b9c0d4"];
  tones.forEach((color, index) => {
    const span = 0.115 - index * 0.008;
    layer.ring(36 + shift, 50, 21 + index, color, { from: turn - span, to: turn + span });
  });
  for (const end of [-0.07, 0, 0.07]) {
    const angle = (turn + end) * TAU;
    layer.px(36 + shift + Math.cos(angle) * 22, 50 + Math.sin(angle) * 22, INK);
  }
  layer.outline(INK);
  canvas.paste(layer);
}

function draw(canvas, frame, frames) {
  const phase = frame / frames;
  const PERIOD = 12;
  let jolt = 0;
  for (const [side, offset] of [[-1, 0], [1, 6]]) {
    const time = (frame + offset) % PERIOD;
    const impact = 6;
    const since = (time - impact + PERIOD) % PERIOD;
    const hit = since < 3 ? 1 - since / 3 : 0;
    muffler(canvas, side, hit);
    if (time < impact) {
      const t = easeIn(time / impact) * 0.45 + (time / impact) * 0.55;
      const front = 29 - 3 * t;
      wave(canvas, side, front, 1 + 0.3 * t, time === 0 ? 0.5 : 1);
    }
    if (since < 6) shatter(canvas, side, since / 6, side < 0 ? 11 : 29);
    if (since < 6) ripple(canvas, side, since);
    if (since === 0) jolt = side;
    if (since === 1) jolt = -side;
  }

  const symbol = new Canvas();
  const bob = Math.round(curve([[0, 0], [0.3, -1], [0.55, 0], [0.8, 1], [1, 0]], phase));
  const x = 36 + jolt;
  const y = 13 + bob;
  symbol.sprite(EAR, SKIN, x, y);
  // Risco diagonal: faixa vermelha em três tons com brilho que escorre uma vez por volta.
  const slash = new Canvas();
  for (let step = 0; step <= 22; step++) {
    const px = x - 11 + step;
    const py = y + 11 - step;
    const glint = Math.abs(step - (phase * 34 - 6)) < 2;
    slash.px(px, py - 1, glint ? "#ffffff" : "#ff8a72");
    slash.px(px, py, glint ? "#ffc4b8" : "#e2363c");
    slash.px(px + 1, py, "#8c1630");
  }
  slash.outline(INK);
  symbol.paste(slash);
  symbol.outline(INK);
  canvas.paste(symbol);
}

export default { id: "deafened", label: "Surdo", frames: 24, still: 3, severity: 2, draw };
