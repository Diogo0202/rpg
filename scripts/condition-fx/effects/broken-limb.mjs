/**
 * Membro quebrado: um osso grande parte em dois acima do retrato, as metades se afastam e voltam num estalo.
 * Guia do Effekseer: 01_AndrewFM01/electric_dust (rajada em direções sorteadas, gravidade, escala variada,
 * sumiço no fim da vida e filhos em fita quebrada, aqui as linhas de dor).
 */
import { Canvas, curve, fade, rng, TAU } from "../engine.mjs";

const OUT = "#1a1014";
const BONE = { s: "#7d6650", m: "#b79f7c", b: "#e0cfa6", h: "#fbf2d4", k: "#4a3428" };

// Metade esquerda: cabeça com dois côndilos, haste e ponta lascada.
const LEFT = [
  "...hhh...............",
  "..hhbbb..............",
  ".hhbbbbm.............",
  ".hbbbbbms............",
  ".hbbbbbbm............",
  "..mbbbbbbbhhhhhhhhh..",
  "...sbbbbbbbbbbbbbhhhb",
  "...hbbbbbbbbbbbbbbk..",
  "..hbbbbbbbmmmmmmmmmm.",
  ".hbbbbbbmsssssssssk..",
  ".hbbbbbms.......s....",
  ".mbbbbmms............",
  "..mmmmss.............",
  "...sss...............",
];
// Metade direita: espelho, com a fratura que encaixa na da esquerda.
const RIGHT = [
  "...............hhh...",
  "..............bbbhh..",
  ".............hbbbbbh.",
  "............hbbbbbbm.",
  "............hbbbbbbm.",
  "...hhhhhhhhhhbbbbbm..",
  "...kbbbbbbbbbbbbbs...",
  ".hhhbbbbbbbbbbbbbm...",
  "..kbbbbbbmmbbbbbbbm..",
  ".mmmmmmmmssmbbbbbbbm.",
  "...ksss......mbbbbbs.",
  ".............mmbbbms.",
  "..............ssmms..",
  "................ss...",
];

/** Desenha uma metade inclinada: cada coluna desce conforme a distância até a fratura. */
function half(canvas, art, left, top, bend, breakColumn) {
  art.forEach((row, line) => [...row].forEach((letter, column) => {
    if (BONE[letter]) canvas.px(left + column, top + line + Math.round(bend * (1 - Math.abs(column - breakColumn) / 20)), BONE[letter]);
  }));
}

const BREAK = 4;
const SNAP = 18;
const since = (frame, born, frames) => (((frame - born) % frames) + frames) % frames;

/** Lascas: nascem na fratura, saem para os lados e caem. */
function chips(canvas, frame, frames, born, count, life, power, seed) {
  const time = since(frame, born, frames);
  if (time >= life) return;
  const layer = new Canvas();
  for (let index = 0; index < count; index++) {
    const random = rng(seed + index * 31);
    const side = index % 2 ? 1 : -1;
    const vx = side * (0.8 + random() * 1.9) * power;
    const vy = (index % 3 === 0 ? 1.0 : -(0.6 + random() * 1.3)) * power;
    const t = time + 0.8;
    const x = Math.round(36 + vx * t);
    const y = Math.round(14 + vy * t + 0.17 * t * t);
    const alpha = fade(time / life, 0, 0.3);
    // Lasca pontuda que gira em quatro posições enquanto voa.
    const turn = (time + index) % 4;
    const [dx, dy] = [[1, 0], [1, 1], [0, 1], [-1, 1]][turn];
    const long = random() > 0.35 ? 2 : 1;
    for (let k = -1; k <= long; k++) layer.px(x + dx * k, y + dy * k, k < 0 ? BONE.h : k === long ? BONE.m : BONE.b, alpha);
    if (long === 2) layer.px(x + (dy ? 1 : 0), y + (dy ? 0 : 1), BONE.s, alpha);
  }
  layer.outline(OUT, 0.75, 100);
  canvas.paste(layer);
}

/** Traços de dor em zigue-zague, curtos, saindo da fratura. */
function pain(canvas, grow, alpha) {
  const layer = new Canvas();
  for (const [angle, near, reach] of [[-0.25, 8, 5], [-0.34, 10, 4], [-0.16, 10, 4], [0.25, 8, 4], [0.34, 10, 3], [0.16, 10, 3]]) {
    const cos = Math.cos(angle * TAU);
    const sin = Math.sin(angle * TAU);
    const at = (r, side) => [36 + cos * r - sin * side, 14 + sin * r + cos * side];
    const a = at(near, 0);
    const b = at(near + reach * grow * 0.5, 1);
    const c = at(near + reach * grow, -0.3);
    layer.line(...a, ...b, "#ff5a36", alpha);
    layer.line(...b, ...c, "#ffd257", alpha);
  }
  layer.outline("#4a0c10", alpha, 60);
  canvas.paste(layer);
}

/** Tala no aro: duas ripas de madeira presas por ataduras, deitadas sobre a borda inferior direita. */
function splint(canvas, throb) {
  const layer = new Canvas();
  // Faixa enrolada no aro, saindo da tala para os dois lados.
  layer.ring(36, 50, 21, "#8e8269", { from: 0.0, to: 0.3 });
  layer.ring(36, 50, 22, "#d8ccab", { width: 2, from: 0.0, to: 0.3 });
  const slats = new Canvas();
  // (u) corre ao longo da tala, (v) atravessa; a tala sobe em 45 graus.
  const at = (u, v) => [52 + (u + v) * 0.707, 66 + (v - u) * 0.707];
  const plank = (center) => {
    for (let u = -13; u <= 13; u += 0.5) for (let v = -2; v <= 2; v += 0.5) {
      if (Math.abs(u) > 12 && Math.abs(v) > 1) continue;
      const color = v < -0.8 ? "#eab878" : v > 0.8 ? "#6f4524" : Math.abs(u - 3) < 1 || Math.abs(u + 7) < 0.6 ? "#8a552c" : "#b8793f";
      slats.px(...at(u, center + v), color);
    }
  };
  plank(-3.5);
  plank(3.5);
  slats.outline(OUT, 1, 100);
  layer.paste(slats);
  const wraps = new Canvas();
  for (const u of [-7, 6]) {
    for (let v = -7; v <= 7; v += 0.5) for (let k = -2; k <= 2; k += 0.5) {
      const color = k < -1 ? "#fbf4dc" : k > 1 ? "#9a8d70" : Math.abs(k - v * 0.12) < 0.4 ? "#b9ac8c" : "#e4d9ba";
      wraps.px(...at(u + k, v), color);
    }
  }
  wraps.outline(OUT, 1, 100);
  layer.paste(wraps);
  // Pontas soltas do nó, que se mexem no estalo.
  layer.line(49, 76, 47 - throb, 81, "#d8ccab", 1, 2);
  layer.line(51, 76, 54 + throb, 80, "#b3a485", 1, 2);
  layer.outline(OUT, 1, 100);
  canvas.paste(layer);
}

export default {
  id: "broken-limb",
  label: "Membro quebrado",
  frames: 24,
  still: 10,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Afastamento de cada metade: estouro rápido, assentamento, recuo de antecipação e estalo.
    const gap = [0, 0, 0, 0, 2, 5, 6, 5, 4, 4, 4, 4, 4, 4, 5, 5, 6, 3, 0, 1, 0, 0, 0, 0][frame];
    const bend = [0, 0, 1, 1, 2, 3, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3, 4, 2, -1, 1, 0, 0, 0, 0][frame];
    const shake = [0, 0, 1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0][frame];
    const bob = Math.round(curve([[0, 0], [0.45, -1], [0.75, 0], [0.82, 1], [1, 0]], phase));

    splint(canvas, frame === SNAP || frame === BREAK ? 1 : 0);

    // Lascas atrás do osso, para não riscarem as metades.
    chips(canvas, frame, frames, BREAK, 9, 11, 1, 11);
    chips(canvas, frame, frames, SNAP, 5, 6, 0.7, 77);

    const bone = new Canvas();
    const top = 7 + bob + shake;
    // bend > 0 faz o meio ceder (osso dobrado).
    half(bone, LEFT, 16 - gap, top, bend, 20);
    half(bone, RIGHT, 36 + gap, top, bend, 0);
    bone.outline(OUT, 1, 100);
    // Trinca sempre visível quando as metades se tocam.
    if (gap <= 1) {
      const y = top + bend;
      for (const [dx, dy] of [[1, 5], [0, 6], [0, 7], [-1, 8], [0, 9], [0, 10]]) bone.px(36 + dx, y + dy, OUT);
    }
    canvas.paste(bone);

    const hurt = since(frame, BREAK, frames);
    if (hurt < 11) pain(canvas, [0.6, 1, 1, 0.8, 0.8, 1, 1, 0.9, 0.8, 0.6, 0.4][hurt], hurt > 8 ? 0.6 : 1);
    const click = since(frame, SNAP, frames);
    if (click < 3) {
      const flash = new Canvas();
      const r = 7 + click * 2;
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) flash.line(36 + x * r * 0.5, 14 + y * r, 36 + x * (r * 0.5 + 2), 14 + y * (r + 3 - click), "#fff4c2");
      flash.outline("#6a3210", 1, 60);
      canvas.paste(flash);
    }
  },
};
