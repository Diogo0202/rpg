import type { FxNode, StateFx } from "../types.ts";

// Three stars and their tails share spawn and orbit, so they stay together; 8 s = four full turns.
const circling = { life: 8, every: 8, max: 3, burst: 3, motion: { orbit: Math.PI } } as const;
const halo: FxNode["spawn"] = { shape: "circle", radius: 0.7, ordered: true };

// Pieces of one figure share timing and have no randomness, so they stay together.
const held = { life: 4, every: 4, max: 1 } as const;
const fade: FxNode["alpha"] = [[0, 0], [0.12, 1], [0.82, 1], [1, 0]];

// Arcs born one after another, each turned further and growing: together they read as a spiral.
const spiral = (x: number, turn: number): FxNode => ({
  life: 1.8, every: 0.45, max: 4, spawn: { shape: "point", x, y: 0.18 }, draw: { as: "ring", radius: 0.27, width: 0.065, sweep: 4.3 },
  rotation: turn > 0 ? 0 : Math.PI, spin: turn, scale: [[0, 0.12], [1, 1]], alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]], color: [[0, "#0f9b9b"], [1, "#22b8ae"]],
});

// Half a heart: two mirrored drops, tips meeting below, that rise together.
const heart = (side: -1 | 1, x: number, delay: number): FxNode => ({
  life: 2.4, every: 2.4, delay, max: 1, spawn: { shape: "point", x: x + side * 0.09, y: 0.45 }, motion: { velocity: { y: -0.45 } },
  draw: { as: "sprite", shape: "drop", size: 0.31 }, rotation: side * -2.55,
  scale: [[0, 0.5], [0.15, 1.1], [0.25, 0.95], [0.35, 1.08], [1, 1]], alpha: fade, color: [[0, "#f23d86"]],
});

// A third of the broken ring that closes around the character.
const cage = (start: number, sweep: number): FxNode => ({
  life: 3, every: 3, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.93, width: 0.075, sweep },
  rotation: start, spin: 0.12, scale: [[0, 1.04], [0.85, 0.7], [1, 0.66]], alpha: [[0, 0.2], [0.12, 1], [0.9, 1], [1, 0.2]], color: [[0, "#6b709c"], [1, "#4a4f7c"]],
});

export const MENTE_FX: StateFx[] = [
  {
    id: "atordoado", label: "Atordoado", group: "mente", tone: "#e8a300", icon: "star", loop: true, duration: 3,
    nodes: [
      // Wobbling swirl above the head.
      {
        life: 1.6, every: 0.8, max: 2, layer: "back", spawn: { shape: "point", y: -0.42 }, draw: { as: "ring", radius: 0.46, width: 0.06, sweep: 4.2 },
        scale: [[0, 0.35], [1, 1.15]], spin: -5, alpha: [[0, 0], [0.3, 0.7], [1, 0]], color: [[0, "#b98a2e"]],
      },
      { ...circling, spawn: halo, draw: { as: "trail", length: 0.75, width: 0.17 }, alpha: [[0, 0.7], [1, 0.7]], color: [[0, "#f2a900"]] },
      { ...circling, spawn: halo, draw: { as: "sprite", shape: "star", size: 0.44 }, spin: 2.5, color: [[0, "#ffc21a"]] },
      // Sparks of the blow.
      {
        life: 0.55, every: 1.5, delay: 0.25, max: 5, burst: 5, spawn: { shape: "circle", radius: 0.12, y: -0.55, arc: [Math.PI, Math.PI * 2], ordered: true },
        motion: { radial: 0.8, drag: 3 }, draw: { as: "sprite", shape: "spark", size: 0.16, stretch: 2 }, faceMotion: true,
        alpha: [[0, 1], [0.6, 1], [1, 0]], color: [[0, "#f2a900"], [1, "#e07800"]],
      },
    ],
  },
  {
    id: "assustado", label: "Assustado", group: "mente", tone: "#4f6fd8", icon: "eye", loop: true, duration: 2,
    nodes: [
      // The dark where something is watching.
      {
        life: 2, every: 1, max: 2, layer: "back", spawn: { shape: "point", y: -0.46 }, draw: { as: "sprite", shape: "glow", size: 1.05 },
        alpha: [[0, 0], [0.5, 0.95], [1, 0]], color: [[0, "#1d2456"]],
      },
      // Shudder: short rays that jump around the head.
      {
        life: 0.22, every: 0.2, max: 9, burst: 9, spawn: { shape: "circle", radius: [0.7, 0.78], arc: [Math.PI * 0.86, Math.PI * 2.14], ordered: true },
        motion: { radial: 0.12 }, draw: { as: "sprite", shape: "spark", size: 0.17, stretch: 2.4 }, faceMotion: true, color: [[0, "#4f6fd8"]],
      },
      // Wide eyes, one blink each cycle.
      ...[-0.19, 0.19].map((x): FxNode => ({
        life: 3, every: 3, max: 1, spawn: { shape: "point", x, y: -0.66 }, draw: { as: "sprite", shape: "eye", size: 0.34, stretch: 1.55 },
        scale: [[0, 0.2], [0.07, 1.15], [0.12, 1], [1, 1]], alpha: [[0, 0], [0.05, 1], [0.5, 1], [0.52, 0], [0.56, 0], [0.58, 1], [0.93, 1], [1, 0]], color: [[0, "#f4f1d8"]],
      })),
      // Cold sweat.
      {
        life: 1.2, every: 0.6, max: 2, burst: 1, spawn: { shape: "circle", radius: 0.6, arc: [Math.PI * 0.97, Math.PI * 2.03], ordered: true, y: -0.02 },
        motion: { velocity: { y: 0.08 }, acceleration: { y: 0.45 } }, draw: { as: "sprite", shape: "drop", size: 0.22, stretch: 1.2 },
        scale: [[0, 0.4], [0.25, 1], [1, 1]], alpha: fade, color: [[0, "#8ed4f5"]],
      },
    ],
  },
  {
    id: "confuso", label: "Confuso", group: "mente", tone: "#0f9b9b", icon: "rune", loop: true, duration: 3.6,
    nodes: [
      spiral(-0.68, -5.5),
      spiral(0.68, 5.5),
      // Question mark: hook, stem and point.
      {
        ...held, spawn: { shape: "point", y: -0.75 }, draw: { as: "ring", radius: 0.17, width: 0.11, sweep: Math.PI * 1.5 },
        rotation: Math.PI, color: [[0, "#14a8a0"]],
      },
      { ...held, spawn: { shape: "point", y: -0.55 }, draw: { as: "sprite", shape: "dot", size: 0.13, stretch: 1.4 }, color: [[0, "#14a8a0"]] },
      { ...held, spawn: { shape: "point", y: -0.34 }, draw: { as: "sprite", shape: "dot", size: 0.17 }, color: [[0, "#14a8a0"]] },
      // Thoughts wandering off.
      {
        life: 2, every: 0.35, max: 6, spawn: { shape: "circle", radius: [0.62, 0.8], arc: [0.3, Math.PI - 0.3] },
        motion: { orbit: [-0.9, 0.9], turbulence: { amount: 0.35, scale: 5, speed: 2.5 } }, draw: { as: "sprite", shape: "dot", size: [0.07, 0.12] },
        alpha: fade, color: [[0, "#2cc4b8"], [1, "#0f9b9b"]],
      },
    ],
  },
  {
    id: "enfeiticado", label: "Enfeitiçado", group: "mente", tone: "#e8468f", icon: "petal", loop: true, duration: 3.2,
    nodes: [
      // Hypnotic rings that widen from behind the portrait.
      {
        life: 2.1, every: 0.7, max: 3, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.96, width: 0.06 },
        scale: [[0, 0.56], [1, 1]], alpha: [[0, 0], [0.15, 0.9], [0.7, 0.6], [1, 0]], color: [[0, "#f0509a"], [1, "#b65ad8"]],
      },
      heart(-1, -0.6, 0), heart(1, -0.6, 0),
      heart(-1, 0.62, 1.2), heart(1, 0.62, 1.2),
      // Loose petals.
      {
        life: 2.2, every: 0.42, max: 6, spawn: { shape: "line", from: [-0.7, -0.78], to: [0.7, -0.78] },
        motion: { velocity: { y: [0.2, 0.34] }, turbulence: { amount: 0.3, scale: 4, speed: 2 } }, draw: { as: "sprite", shape: "petal", size: [0.11, 0.16] },
        rotation: [0, 6.28], spin: [-2.5, 2.5], alpha: fade, color: [[0, "#ff8fc0"], [1, "#e8468f"]],
      },
      // Glints.
      {
        life: 0.7, every: 0.45, max: 2, spawn: { shape: "circle", radius: [0.6, 0.76] }, draw: { as: "sprite", shape: "spark", size: 0.26, stretch: 1.2 },
        spin: 1.5, scale: [[0, 0], [0.5, 1], [1, 0]], color: [[0, "#ffd23f"]],
      },
    ],
  },
  {
    id: "insano", label: "Insano", group: "mente", tone: "#8b35d6", icon: "eye", loop: true, duration: 3,
    nodes: [
      // Restless violet haze.
      {
        life: 1.6, every: 0.4, max: 4, layer: "back", spawn: { shape: "circle", radius: 0.4 }, motion: { orbit: [-1.5, 1.5] },
        draw: { as: "sprite", shape: "smoke", size: [0.8, 1] }, spin: [-1, 1], alpha: [[0, 0], [0.5, 0.6], [1, 0]], color: [[0, "#5b1e9c"]],
      },
      // Jagged discharges between the eyes.
      {
        life: 0.3, every: 0.13, max: 3, layer: "back", spawn: { shape: "circle", radius: [0.66, 0.74] }, motion: { radial: 0.1 },
        draw: { as: "sprite", shape: "bolt", size: 0.4, stretch: 1.2 }, faceMotion: true, rotation: 1.57, color: [[0, "#c77dff"], [1, "#8b35d6"]],
      },
      // Eyes that open and close one after another.
      {
        life: 2.4, every: 0.4, max: 6, spawn: { shape: "circle", radius: 0.73, arc: [-Math.PI / 2, Math.PI * 1.5], ordered: true },
        draw: { as: "sprite", shape: "eye", size: 0.42, stretch: 1.15 }, rotation: [-0.35, 0.35],
        scale: [[0, 0.3], [0.1, 1.15], [0.18, 1], [0.86, 1], [1, 0.3]], alpha: [[0, 0], [0.08, 1], [0.9, 1], [1, 0]], color: [[0, "#e9c8ff"], [0.5, "#d9a0ff"]],
      },
    ],
  },
  {
    id: "desesperado", label: "Desesperado", group: "mente", tone: "#565c92", icon: "drop", loop: true, duration: 1.8,
    nodes: [
      cage(-1.35, 1.75), cage(0.75, 1.75), cage(2.85, 1.75),
      // Ribbons dragging in and down.
      {
        life: 1.6, every: 0.25, max: 7, layer: "back", spawn: { shape: "circle", radius: 0.96, arc: [Math.PI * 0.92, Math.PI * 2.08] },
        motion: { radial: -0.35, orbit: [-0.5, 0.5], acceleration: { y: 0.55 }, turbulence: { amount: 0.25, scale: 6, speed: 2 } }, draw: { as: "trail", length: 0.85, width: 0.12 },
        alpha: [[0, 0], [0.25, 0.9], [0.75, 0.9], [1, 0]], color: [[0, "#6a5f9e"], [1, "#39376a"]],
      },
      // The single tear.
      {
        life: 2.4, every: 2.4, max: 1, spawn: { shape: "point", x: -0.2, y: -0.06 },
        motion: { acceleration: { y: 0.25 } }, draw: { as: "sprite", shape: "drop", size: 0.3, stretch: 1.3 },
        scale: [[0, 0.2], [0.35, 1], [1, 1]], alpha: [[0, 0], [0.08, 1], [0.9, 1], [1, 0]], color: [[0, "#7cc8f2"]],
      },
    ],
  },
];
