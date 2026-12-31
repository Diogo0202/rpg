import type { FxNode, StateFx } from "../types.ts";
import { arc, held, solid, stroke } from "./mente-sentidos.ts";

const TAU = Math.PI * 2;
const RIM = "#2b2a2e";

const disc = (x: number, y: number, size: number, stretch: number, color: string, rotation = 0): FxNode => ({
  ...held, spawn: { shape: "point", x, y }, draw: { as: "sprite", shape: "dot", size, stretch }, rotation, color: solid(color),
});
/** A thick bar with a dark rim. */
const bar = (x: number, y: number, angle: number, length: number, width: number, color: string): FxNode[] => [
  stroke(x, y, angle, length, width + 0.06, RIM), stroke(x, y, angle, length, width, color),
];

// Surdo: sound that travels to the ear and dies there.
const sound = (delay: number): FxNode => ({
  life: 1.5, every: 1.5, delay, max: 1, spawn: { shape: "point", x: 1.25, y: -0.02 }, motion: { velocity: { x: -0.2 } },
  draw: { as: "ring", radius: 0.42, width: 0.075, sweep: 1.2 }, rotation: Math.PI - 0.6,
  alpha: [[0, 0], [0.2, 1], [0.6, 0.9], [1, 0]], color: [[0, "#2f9fd0"], [1, "#8b95a3"]],
});

// Membro quebrado: half a bone, with the two knobs at the healthy end.
const BONE = "#f3ead2";
const halfBone = (side: -1 | 1, y: number, angle: number): FxNode[] => {
  const x = side * 0.36;
  const [endX, endY] = [x + side * Math.cos(angle) * 0.27, y + side * Math.sin(angle) * 0.27];
  return [
    disc(endX, endY - 0.09, 0.26, 1, BONE), disc(endX, endY + 0.09, 0.26, 1, BONE),
    ...bar(x, y, angle, 0.44, 0.15, BONE),
  ];
};

// Infeccionado: inflamed veins creeping out of the wound.
const vein = (angle: number, length: number): FxNode =>
  stroke(0.4 + Math.cos(angle) * (0.16 + length / 2), 0.32 + Math.sin(angle) * (0.16 + length / 2), angle, length, 0.05, "#c22f45");
const pustule = (x: number, y: number, size: number, delay: number): FxNode => ({
  life: 2.4, every: 2.4, delay, max: 1, spawn: { shape: "point", x, y }, draw: { as: "sprite", shape: "dot", size },
  scale: [[0, 0.35], [0.7, 1], [0.92, 1.2], [1, 0.3]], alpha: [[0, 0], [0.2, 1], [0.92, 1], [1, 0]], color: [[0, "#e08a4a"], [0.6, "#d8d24a"]],
});

// Sobrecarregado: pressure arrows on both sides of the load.
const pressure = (side: -1 | 1): FxNode => ({
  life: 1.2, every: 0.6, max: 2, spawn: { shape: "point", x: side * 0.76, y: -0.3 }, motion: { velocity: { y: 0.6 } },
  draw: { as: "sprite", shape: "arrow", size: 0.3 }, rotation: Math.PI,
  alpha: [[0, 0], [0.2, 1], [0.7, 1], [1, 0]], color: solid("#c9743a"),
});

// Alucinando: an eye that opens somewhere it should not be.
const vision = (x: number, y: number, delay: number, color: string): FxNode => ({
  life: 1.9, every: 2.4, delay, max: 1, spawn: { shape: "point", x, y }, motion: { orbit: 0.35 },
  draw: { as: "sprite", shape: "eye", size: 0.44 }, scale: [[0, 0.2], [0.25, 1], [0.8, 1], [1, 0.2]],
  alpha: [[0, 0], [0.2, 1], [0.8, 1], [1, 0]], color: solid(color),
});
/** One full turn per life, so the respawn does not show. */
const rainbow = (radius: number, turn: number, rotation: number, from: string, to: string): FxNode => ({
  life: Math.abs(turn), every: Math.abs(turn), max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius, width: 0.09, sweep: 4.4 },
  rotation, spin: TAU / turn, scale: [[0, 1], [0.25, 1.07], [0.5, 1], [0.75, 1.07], [1, 1]], color: [[0, from], [0.5, to], [1, from]],
});

export const CORPO_LESOES_FX: StateFx[] = [
  {
    id: "surdo", label: "Surdo", group: "corpo", tone: "#2f8fb8", icon: "petal", loop: true, duration: 2.2,
    nodes: [
      sound(0), sound(0.5), sound(1),
      // The ear: outer rim, lobe and inner fold.
      disc(0.42, -0.04, 0.5, 1.4, "#e2ab80"),
      arc(0.44, -0.12, 0.13, -0.5, 3.6, 0.065, "#8a5230"),
      disc(0.4, 0.06, 0.14, 1.2, "#8a5230"),
      ...bar(0.42, -0.04, -0.85, 0.95, 0.1, "#e0303a"),
    ],
  },
  {
    id: "membro_quebrado", label: "Membro quebrado", group: "corpo", tone: "#b08a4a", icon: "shard", loop: true, duration: 1.6,
    nodes: [
      ...halfBone(-1, 0.5, 0.3),
      ...halfBone(1, 0.6, -0.42),
      // Splinters and pain at the break.
      {
        life: 0.75, every: 1.5, max: 5, burst: 5, spawn: { shape: "circle", radius: 0.12, y: 0.55, arc: [Math.PI + 0.3, TAU - 0.3], ordered: true },
        motion: { radial: 0.75, drag: 1.5 }, draw: { as: "sprite", shape: "spark", size: 0.2, stretch: 1.7 }, faceMotion: true,
        alpha: [[0, 1], [0.6, 1], [1, 0]], color: solid("#e8402f"),
      },
      {
        life: 1.1, every: 0.55, max: 3, spawn: { shape: "point", y: 0.55 },
        motion: { velocity: { x: [-0.4, 0.4], y: [-0.55, -0.3] }, acceleration: { y: 1.5 } }, draw: { as: "sprite", shape: "shard", size: [0.12, 0.17] },
        spin: [-5, 5], alpha: [[0, 1], [0.75, 1], [1, 0]], color: solid(BONE),
      },
    ],
  },
  {
    id: "olho_perdido", label: "Olho perdido", group: "corpo", tone: "#a3202e", icon: "eye", loop: true, duration: 2,
    nodes: [
      // Strap going round the head, then the patch.
      stroke(0, -0.2, -0.42, 1.06, 0.13, "#7c5a40"),
      stroke(0, -0.2, -0.42, 1.06, 0.07, "#3a2a20"),
      disc(0.17, -0.2, 0.42, 1.05, "#33272a"),
      ...bar(0.17, -0.2, 0.75, 0.2, 0.04, "#a3202e"), ...bar(0.17, -0.2, -0.75, 0.2, 0.04, "#a3202e"),
      // Tears of blood.
      {
        life: 1.5, every: 0.65, max: 3, spawn: { shape: "line", from: [0.1, 0.05], to: [0.25, 0.05] },
        motion: { velocity: { y: 0.12 }, acceleration: { y: 0.55 } }, draw: { as: "sprite", shape: "drop", size: [0.17, 0.22], stretch: 1.35 },
        scale: [[0, 0.3], [0.25, 1]], alpha: [[0, 0.4], [0.15, 1], [0.8, 1], [1, 0]], color: solid("#c81e30"),
      },
    ],
  },
  {
    id: "armadura_avariada", label: "Armadura avariada", group: "corpo", tone: "#6f7f92", icon: "shard", loop: true, duration: 2,
    nodes: [
      // Breastplate with pauldrons and a jagged crack.
      ...bar(0, 0.74, 0, 0.36, 0.24, "#8595a8"),
      ...bar(0, 0.56, 0, 0.42, 0.28, "#93a3b5"),
      ...bar(0, 0.34, 0, 0.5, 0.34, "#a9b7c6"),
      ...bar(-0.46, 0.24, -0.5, 0.18, 0.24, "#7d8da0"), ...bar(0.46, 0.24, 0.5, 0.18, 0.24, "#7d8da0"),
      stroke(0.05, 0.16, 1.15, 0.22, 0.07, RIM), stroke(0.02, 0.35, 2.2, 0.24, 0.07, RIM),
      stroke(0.02, 0.54, 0.95, 0.24, 0.07, RIM), stroke(0.02, 0.72, 2.1, 0.18, 0.06, RIM),
      stroke(-0.16, 0.48, 0.25, 0.2, 0.05, RIM), stroke(0.2, 0.52, -0.5, 0.2, 0.05, RIM),
      // Plates coming loose.
      {
        life: 1.3, every: 0.5, max: 4, spawn: { shape: "line", from: [-0.3, 0.45], to: [0.35, 0.4] },
        motion: { velocity: { x: [-0.6, 0.6], y: [-0.5, -0.2] }, acceleration: { y: 1.3 } }, draw: { as: "sprite", shape: "shard", size: [0.2, 0.28] },
        spin: [-4, 4], alpha: [[0, 1], [0.75, 1], [1, 0]], color: solid("#b9c6d4"),
      },
    ],
  },
  {
    id: "sobrecarregado", label: "Sobrecarregado", group: "corpo", tone: "#c9743a", icon: "drop", loop: true, duration: 1.9,
    nodes: [
      pressure(-1), pressure(1),
      // Iron weight resting on the head.
      arc(0, -0.83, 0.11, -Math.PI / 2, 4.6, 0.13, RIM), arc(0, -0.83, 0.11, -Math.PI / 2, 4.6, 0.07, "#8a909c"),
      ...bar(0, -0.62, 0, 0.42, 0.2, "#5b616d"), ...bar(0, -0.46, 0, 0.7, 0.2, "#6d7480"),
      stroke(-0.08, -0.52, 0, 0.42, 0.045, "#b4bac6"),
      // Sweat of the effort.
      {
        life: 0.9, every: 0.45, max: 3, spawn: { shape: "line", from: [-0.42, -0.12], to: [0.42, -0.12] },
        motion: { velocity: { x: [-0.35, 0.35], y: [-0.2, 0] }, acceleration: { y: 1.1 } }, draw: { as: "sprite", shape: "drop", size: 0.18, stretch: 1.3 },
        faceMotion: true, alpha: [[0, 0], [0.15, 1], [0.75, 1], [1, 0]], color: solid("#4bb4e6"),
      },
    ],
  },
  {
    id: "alucinando", label: "Alucinando", group: "mente", tone: "#c23fb0", icon: "eye", loop: true, duration: 2.6,
    nodes: [
      rainbow(0.62, 7, 0, "#e64a8b", "#f0a02c"),
      rainbow(0.73, -9, 1.6, "#f0a02c", "#35b36b"),
      rainbow(0.84, 12, 3.1, "#2f9be0", "#8a4be0"),
      vision(-0.66, -0.34, 0, "#f3e08a"), vision(0.64, -0.02, 0.8, "#8fe3c0"), vision(-0.3, 0.68, 1.6, "#f0a6d8"),
      {
        life: 1.6, every: 0.4, max: 4, spawn: { shape: "circle", radius: [0.2, 0.7] }, motion: { velocity: { y: -0.2 }, turbulence: { amount: 0.6, scale: 4, speed: 2 } },
        draw: { as: "sprite", shape: "star", size: [0.13, 0.19] }, spin: [-2, 2], alpha: [[0, 0], [0.3, 1], [0.7, 1], [1, 0]], color: [[0, "#e64a8b"], [0.5, "#f0a02c"], [1, "#2f9be0"]],
      },
    ],
  },
  {
    id: "infeccionado", label: "Infeccionado", group: "corpo", tone: "#a8a02a", icon: "bubble", loop: true, duration: 2.1,
    nodes: [
      // Throbbing redness around an open sore.
      {
        life: 1.6, every: 1.6, max: 1, spawn: { shape: "point", x: 0.4, y: 0.32 }, draw: { as: "sprite", shape: "glow", size: 1 },
        scale: [[0, 0.85], [0.5, 1.1], [1, 0.85]], alpha: [[0, 0.8], [0.5, 1], [1, 0.8]], color: solid("#e0344a"),
      },
      vein(-2.5, 0.34), vein(-1.75, 0.3), vein(-0.7, 0.28), vein(2.7, 0.36), vein(1.7, 0.22), vein(0.5, 0.2),
      disc(0.4, 0.32, 0.38, 0.75, "#8c1626"), disc(0.4, 0.33, 0.22, 0.7, "#d8d24a"),
      pustule(0.17, 0.14, 0.2, 0), pustule(0.66, 0.2, 0.17, 0.7), pustule(0.24, 0.56, 0.18, 1.3), pustule(0.6, 0.5, 0.15, 1.8),
      // Pus running down.
      {
        life: 1.3, every: 0.65, max: 2, spawn: { shape: "line", from: [0.34, 0.45], to: [0.47, 0.45] }, motion: { velocity: { y: 0.1 }, acceleration: { y: 0.4 } },
        draw: { as: "sprite", shape: "drop", size: 0.17, stretch: 1.4 }, alpha: [[0, 0], [0.2, 1], [0.8, 1], [1, 0]], color: solid("#c9c53a"),
      },
    ],
  },
  {
    id: "nauseado", label: "Vomitando", group: "corpo", tone: "#7f9a24", icon: "drop", loop: true, duration: 2,
    nodes: [
      {
        ...held, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.6 }, alpha: [[0, 0.5], [1, 0.5]], color: solid("#8fae2e"),
      },
      disc(0, 0.82, 1, 0.24, "#7f9a24"),
      // Open mouth and the gush falling into the puddle.
      disc(0, 0.17, 0.28, 0.8, "#4a1d22"),
      {
        life: 0.62, every: 0.07, max: 9, spawn: { shape: "line", from: [-0.05, 0.2], to: [0.05, 0.2] },
        motion: { velocity: { x: [-0.1, 0.1], y: 0.45 }, acceleration: { y: 1.7 } }, draw: { as: "sprite", shape: "dot", size: [0.2, 0.28] },
        scale: [[0, 0.7], [1, 1.1]], color: [[0, "#b7c93f"], [1, "#8ba52a"]],
      },
      {
        life: 0.6, every: 0.22, max: 4, spawn: { shape: "line", from: [-0.2, 0.76], to: [0.2, 0.76] },
        motion: { velocity: { x: [-0.7, 0.7], y: [-0.7, -0.4] }, acceleration: { y: 2.2 } }, draw: { as: "sprite", shape: "drop", size: [0.13, 0.18] },
        faceMotion: true, alpha: [[0, 1], [0.8, 1], [1, 0]], color: solid("#a5bb36"),
      },
      // Queasy swirls over the head.
      ...[-1, 1].map((side): FxNode => ({
        ...held, spawn: { shape: "point", x: side * 0.36, y: -0.68 }, draw: { as: "ring", radius: 0.13, width: 0.06, sweep: 4.6 }, spin: side * Math.PI, color: solid("#7f9a24"),
      })),
    ],
  },
  {
    id: "sufocando", label: "Sufocando", group: "corpo", tone: "#4a63b8", icon: "bubble", loop: true, duration: 2.2,
    nodes: [
      // Face going blue.
      {
        life: 2, every: 2, max: 1, spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.45 },
        alpha: [[0, 0.45], [0.5, 0.8], [1, 0.45]], color: solid("#3f56b0"),
      },
      // Rings that close on the throat.
      ...[0, 0.55, 1.1].map((delay): FxNode => ({
        life: 1.65, every: 1.65, delay, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.95, width: 0.08 },
        scale: [[0, 1], [1, 0.52]], alpha: [[0, 0], [0.25, 0.8], [0.85, 1], [1, 0]], color: [[0, "#8a9ad8"], [1, "#2c3a80"]],
      })),
      disc(0, 0.2, 0.26, 1.15, "#1f2650"),
      // The last air.
      {
        life: 1.5, every: 0.3, max: 5, spawn: { shape: "line", from: [-0.08, 0.16], to: [0.08, 0.16] },
        motion: { velocity: { x: [-0.3, 0.3], y: [-0.7, -0.5] }, turbulence: { amount: 0.5, scale: 5, speed: 2 } }, draw: { as: "sprite", shape: "bubble", size: [0.16, 0.28] },
        scale: [[0, 0.4], [1, 1.1]], alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]], color: solid("#5cc3ea"),
      },
    ],
  },
];
