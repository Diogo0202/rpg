// Prejudicado: a engrenagem de dente quebrado gira, trava quando a falha chega ao pinhão, força e solta.
// Do drill (Effekseer) veio a rotação como motor do efeito, com riscos curtos e faíscas soltas no atrito
// em um ritmo próprio; aqui o giro falha.
import { Canvas, TAU, curve } from "../engine.mjs";

const INK = "#171019";
const BRASS = { h: "#fff0bd", l: "#e8bc58", b: "#b9842f", d: "#71481d" };
const STEEL = { h: "#f0f5fb", l: "#aebbd0", b: "#76849c", d: "#47516a" };

const BIG = { x: 43, y: 17, root: 10.5, tip: 14.5, teeth: 10 };
const SMALL = { x: 20, y: 17, root: 6, tip: 9.5, teeth: 7 };

/** Engrenagem por pixel: dentes retos, luz vinda de cima à esquerda, cubo e furos. `broken` = dente partido. */
function gear(canvas, { x: cx, y: cy, root, tip, teeth }, turn, tone, broken) {
  const layer = new Canvas();
  for (let y = Math.floor(cy - tip); y <= cy + tip; y++) for (let x = Math.floor(cx - tip); x <= cx + tip; x++) {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const at = (((Math.atan2(dy, dx) / TAU - turn) % 1) + 1) % 1;
    const tooth = Math.floor(at * teeth);
    const inside = at * teeth - tooth;
    let edge = root;
    if (inside > 0.2 && inside < 0.75) edge = tip;
    // O dente quebrado vira um toco em bisel.
    if (broken && tooth === 0) edge = inside > 0.15 && inside < 0.8 ? root - 3.5 + Math.abs(inside - 0.4) * 4 : root - 1;
    if (d > edge) continue;
    const light = d ? (-dx - dy) / (d * 1.42) : 0;
    let color = d > root - 2 ? (light > 0.45 ? tone.h : light > -0.2 ? tone.l : tone.b) : light > 0.3 ? tone.l : light > -0.6 ? tone.b : tone.d;
    if (Math.abs(d - (root - 2.6)) < 0.6) color = tone.d;
    if (d < root * 0.38) color = light > 0 ? tone.h : tone.l;
    if (d < root * 0.2) color = INK;
    // Borda viva da quebra, em vermelho.
    if (broken && tooth === 0 && d > edge - 2) color = d > edge - 1 ? "#ff6a5a" : "#a8283c";
    layer.px(x, y, color);
  }
  // Raios vazados giram junto e mostram o movimento.
  for (let i = 0; i < 3; i++) {
    const a = (turn + i / 3 + 0.17) * TAU;
    if (root > 8) layer.disc(cx + Math.cos(a) * 5.8, cy + Math.sin(a) * 5.8, 1.5, tone.d);
  }
  // Trinca que desce do toco até o cubo.
  if (broken) {
    const a = (turn + 0.5 / teeth) * TAU;
    const point = (r, off) => [cx + Math.cos(a + off) * r, cy + Math.sin(a + off) * r];
    const path = [point(root - 1, 0), point(root - 3.5, 0.18), point(root - 5.5, -0.08)];
    for (let i = 1; i < path.length; i++) layer.line(...path[i - 1], ...path[i], "#e0455a");
  }
  layer.outline(INK);
  canvas.paste(layer);
}

/** Lasca do dente, que salta no solavanco e cai pela direita. */
function chip(canvas, time) {
  if (time < 0 || time >= 10) return;
  const layer = new Canvas();
  const x = 56 + time * 1.1;
  const y = 22 - time * 1.6 + time * time * 0.34;
  const art = time % 4 < 2 ? ["hh.", "hlb", ".bd"] : [".h", "hl", "lb", ".d"];
  layer.sprite(art, BRASS, x, y);
  layer.outline(INK);
  canvas.paste(layer, 0, 0, time > 7 ? 0.5 : 1);
}

/** Faíscas no ponto de contato. */
function sparks(canvas, age, x, y, size) {
  if (age < 0 || age > 2) return;
  const layer = new Canvas();
  for (const turn of [0.22, 0.6, 0.77]) {
    const a = turn * TAU;
    const from = 2 + age * 2.5;
    const to = from + size - age;
    layer.line(x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to, y + Math.sin(a) * to, age < 1 ? "#ffffff" : "#ffd25a");
  }
  layer.outline("#8a3b0c");
  canvas.paste(layer);
}

/** Aro discreto com dois vãos: penalidade leve. */
function rim(canvas) {
  const layer = new Canvas();
  layer.ring(36, 50, 22, STEEL.d, { from: 0.03, to: 0.47 });
  layer.ring(36, 50, 23, STEEL.b, { from: 0.1, to: 0.4 });
  layer.outline(INK, 0.75);
  canvas.paste(layer);
}

export default {
  id: "impaired",
  label: "Prejudicado",
  frames: 24,
  still: 11,
  severity: 1,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Uma volta por ciclo: corre, trava (recua um tico, força), dispara e assenta. A falha para sobre o pinhão.
    const lock = 0.5 - 0.5 / BIG.teeth;
    const turn = curve([[0, 0], [0.3, lock], [0.38, lock - 0.035], [0.46, lock + 0.012], [0.54, lock - 0.025], [0.62, lock + 0.02], [0.74, 0.8], [0.82, 0.76], [1, 1]], phase);
    rim(canvas);
    const stuck = frame >= 7 && frame < 15;
    const jolt = stuck ? frame % 2 : 0;
    // O pinhão engrena: gira ao contrário na razão dos dentes (uma volta = 10 passos; soma-se o que falta).
    const drive = -(turn * BIG.teeth) / SMALL.teeth - curve([[0, 0], [0.62, 0], [0.82, 4 / SMALL.teeth], [1, 4 / SMALL.teeth]], phase);
    gear(canvas, { ...SMALL, x: SMALL.x - jolt }, drive + 0.02, STEEL, false);
    gear(canvas, { ...BIG, x: BIG.x + jolt }, turn, BRASS, true);
    sparks(canvas, frame - 8, 30, 17, 5);
    sparks(canvas, frame - 12, 30, 17, 4);
    sparks(canvas, frame - 15, 31, 17, 6);
    chip(canvas, frame - 15);
  },
};
