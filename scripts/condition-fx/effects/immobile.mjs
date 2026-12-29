// Imóvel: as botas sobre um torrão, presas por raízes que sobem pelo aro. Cada bota tenta erguer o pé
// e a raiz puxa de volta. Ideia do Effekseer (HolySandstorm): um gerador preso à base, com um corpo grande
// e, em outro ritmo, material miúdo que surge e some perto do chão.
import { Canvas, TAU, curve, emit, lerp } from "../engine.mjs";

const INK = "#160f0a";
const WOOD = ["#2b241c", "#4f4434", "#776a4c", "#a89a6c"];
const LEATHER = { h: "#ffb48a", l: "#d9603a", m: "#b03a28", s: "#7a2420", k: "#3a1f14", y: "#fff6d0" };

const BOOT = [
  "..hhhhhhll......",
  "..kkkkkkkk......",
  "..hllllmms......",
  "..hlllyyms......",
  "..hllllmms......",
  "..hlllyyms......",
  "..hllllmms......",
  "..hlllyyms......",
  "..hllllmms......",
  "..hlllyyms......",
  "..hllllmmms.....",
  "..hllllmmmmhhh..",
  ".hhlllllllllhhl.",
  ".hllllllllllllmm",
  ".hlllmmmmmmmmmms",
  ".kkkkkkkkkkkkkkk",
  ".kkkk...kkkkkkkk",
];

/** Raiz: afina para a ponta, com fio de luz no lado de cima. */
function root(target, points, thick, tip = 1) {
  const own = new Canvas();
  own.ribbon(points, { width: (t) => lerp(thick, tip, t), color: WOOD[1] });
  own.ribbon(points.map(([x, y]) => [x - 0.5, y - 0.8]), { width: (t) => lerp(thick * 0.45, 0.8, t), color: WOOD[2] });
  for (let i = 1; i < points.length; i++) own.px(points[i][0] - 1, points[i][1] - 1, WOOD[3]);
  own.outline(INK);
  target.paste(own);
}

/** Curva de Bézier quadrática em pontos. */
const bend = (a, b, c, count = 12) => Array.from({ length: count + 1 }, (_, i) => {
  const t = i / count;
  return [0, 1].map((k) => lerp(lerp(a[k], b[k], t), lerp(b[k], c[k], t), t));
});

/** Raízes das laterais: abraçam o aro e apertam quando um pé puxa. */
function sides(canvas, grip) {
  for (const side of [-1, 1]) {
    const at = (x, y) => [36 + side * x, y];
    const pull = side < 0 ? grip[0] : grip[1];
    root(canvas, bend(at(19, 80), at(33 - pull * 2, 70), at(25 - pull, 49)), 6.5, 3);
    root(canvas, bend(at(25 - pull, 49), at(21 - pull * 2, 36), at(28 - pull, 34)), 3.2, 1);
    root(canvas, bend(at(27 - pull, 58), at(34, 55), at(32, 48)), 2.6, 1);
    for (const [x, y, flip] of [[29, 33, 1], [32, 47, -1]]) {
      const leaf = new Canvas();
      leaf.sprite(["..gg.", ".gGGg", "gGGd.", ".dd.."], { g: "#b6dd63", G: "#7fae3c", d: "#4d7a2a" }, 36 + side * (x - pull), y, { flip: side * flip < 0 });
      leaf.outline(INK);
      canvas.paste(leaf);
    }
  }
}

function ground(canvas) {
  const own = new Canvas();
  const top = [75, 74, 75, 73, 74, 75, 76, 75, 73, 74, 75, 76];
  for (let x = 12; x <= 60; x++) {
    const edge = Math.abs(x - 36) / 24;
    const from = Math.round(top[Math.floor((x - 12) / 4) % 12] + edge ** 3 * 6);
    const to = Math.round(82 - edge ** 2 * 2);
    for (let y = from; y <= to; y++) own.px(x, y, y === from ? "#d0ab78" : y < from + 3 ? "#9a754e" : y > to - 3 ? "#452f22" : "#6d5039");
  }
  for (const [x, y] of [[18, 80], [31, 80], [44, 79], [54, 79], [37, 77], [24, 81]]) {
    own.ellipse(x, y, 2.6, 1.6, "#8f8a80");
    own.px(x - 1, y - 1, "#c9c3b5");
  }
  own.outline(INK);
  canvas.paste(own);
}

export default {
  id: "immobile",
  label: "Imóvel",
  frames: 24,
  still: 5,
  severity: 3,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    // Cada pé: agacha (antecipa), puxa para cima, treme no limite e é arrancado de volta.
    const tug = (p) => curve([[0, 0], [0.08, 1], [0.24, -4], [0.3, -3], [0.34, -4], [0.4, 1], [0.48, 0], [1, 0]], p);
    const lifts = [tug(phase), tug(phase + 0.5)].map(Math.round);
    const grip = lifts.map((v) => Math.max(0, -v) / 4);
    sides(canvas, grip);
    ground(canvas);
    for (const [index, side] of [-1, 1].entries()) {
      const x = 36 + side * 11.5;
      const boot = new Canvas();
      boot.sprite(BOOT, LEATHER, x, 65 + lifts[index], { flip: side < 0 });
      boot.outline(INK);
      canvas.paste(boot);
      // Uma volta de raiz no tornozelo e uma ponta curta até o chão: o resto da bota fica à mostra.
      const ankle = x - side * 2.5;
      const y = 66 + lifts[index];
      root(canvas, bend([ankle - side * 6, 77], [ankle - side * 9, (77 + y) / 2], [ankle - side * 6, y]), 2.4, 2);
      // Sem contorno, para o cano da bota seguir inteiro até o pé.
      for (let step = -5; step <= 5; step++) {
        const at = ankle + step;
        canvas.px(at, y - 1, step % 3 ? WOOD[2] : WOOD[3]);
        canvas.px(at, y, WOOD[1]);
      }
    }
    // Torrões que saltam quando o pé é puxado de volta.
    for (const [index, side] of [-1, 1].entries()) emit(canvas, {
      seed: 31 + index, count: 5, life: 8, frame: (frame - 9 - index * 12 + frames * 2) % frames, frames: 24,
      spawn: (random) => {
        const a = -TAU * (0.05 + random() * 0.4);
        return { born: random(), x: 36 + side * (11 + random() * 8 - 4), y: 74, vx: Math.cos(a) * 1.4 + side * 0.4, vy: Math.sin(a) * 1.6, ay: 0.35 };
      },
      draw: (c, p) => {
        // Só a rajada que acompanha o tranco.
        const since = (frame - 9 - index * 12 + frames * 2) % frames;
        if (since > 7) return;
        c.sprite([".oo.", "ohlo", "olso", ".oo."], { o: INK, h: "#e0bc86", l: "#a07a50", s: "#634833" }, p.x, p.y);
      },
    });
  },
};
