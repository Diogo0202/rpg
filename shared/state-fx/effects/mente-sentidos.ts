import type { ColorCurve, FxNode, Range, StateFx } from "../types.ts";

/** A part that never leaves: reborn as soon as its life ends. */
export const held = { life: 8, every: 0.05, max: 1 } as const;
export const solid = (color: string): ColorCurve => [[0, color]];

/** Arc of a circle whose middle points at `facing`. */
export const arc = (x: number, y: number, radius: Range, facing: number, sweep: number, width: number, color: string): FxNode => ({
  ...held, spawn: { shape: "point", x, y }, draw: { as: "ring", radius, width, sweep }, rotation: facing - sweep / 2, color: solid(color),
});

/** Straight stroke, drawn as a sliver of a very large ring. */
export const stroke = (x: number, y: number, angle: number, length: number, width: number, color: string): FxNode => {
  const far = 20;
  const facing = angle + Math.PI / 2;
  return arc(x - Math.cos(facing) * far, y - Math.sin(facing) * far, far, facing, length / far, width, color);
};

// Anger mark: four corners bulging towards one centre.
const vein = (x: number, y: number, width: number, color: string): FxNode[] => [0, 1, 2, 3].map((corner) => {
  const facing = Math.PI / 4 + (corner * Math.PI) / 2;
  return arc(x - Math.cos(facing) * 0.31, y - Math.sin(facing) * 0.31, 0.15, facing, 1.65, width, color);
});

const steam = (side: -1 | 1): FxNode => ({
  life: [0.6, 0.75], every: 0.13, max: 6, spawn: { shape: "line", from: [side * 0.52, -0.16], to: [side * 0.52, -0.08] },
  motion: { velocity: { x: side < 0 ? [-0.75, -0.6] : [0.6, 0.75], y: [-0.65, -0.2] }, drag: 1.6 },
  draw: { as: "sprite", shape: "dot", size: [0.24, 0.34] }, scale: [[0, 0.45], [1, 1.1]],
  alpha: [[0, 0], [0.1, 1], [0.6, 0.85], [1, 0]], color: [[0, "#ffffff"], [1, "#bcc3cd"]],
});

// Blindfold: a shallow curve across the eyes.
const band = (width: number, color: string): FxNode => arc(0, -1.62, 1.5, Math.PI / 2, 0.78, width, color);

const tail = (x: number, y: number, rotation: number): FxNode => ({
  ...held, spawn: { shape: "point", x, y }, draw: { as: "sprite", shape: "drop", size: 0.2, stretch: 2.1 }, rotation, color: solid("#4a4763"),
});

const mist = (side: -1 | 1): FxNode => ({
  life: 3, every: 1, max: 3, layer: "back", spawn: { shape: "line", from: [side * 0.55, -0.3], to: [side * 0.45, 0.45] },
  motion: { velocity: { x: side < 0 ? [0.02, 0.1] : [-0.1, -0.02], y: [-0.08, 0] } },
  draw: { as: "sprite", shape: "smoke", size: [0.75, 0.95] }, alpha: [[0, 0], [0.3, 0.9], [0.7, 0.8], [1, 0]], color: solid("#767b8c"),
});

// Speech that leaves the mouth and stops at the bar.
const voice = (facing: number): FxNode => ({
  life: 0.9, every: 0.45, max: 2, spawn: { shape: "point", y: 0.24 }, draw: { as: "ring", radius: 0.66, width: 0.07, sweep: 1.25 },
  rotation: facing - 0.625, scale: [[0, 0.45], [1, 1]], alpha: [[0, 0], [0.15, 1], [0.85, 0.9], [1, 0]], color: solid("#6f86ad"),
});

export const MENTE_SENTIDOS_FX: StateFx[] = [
  {
    id: "enfurecido", label: "Enfurecido", group: "mente", tone: "#d91f26", icon: "spark", loop: true, duration: 2,
    nodes: [
      // Blood rushing to the head.
      {
        life: 1, every: 0.5, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.75 },
        scale: [[0, 0.75], [0.5, 1], [1, 1.1]], alpha: [[0, 0], [0.35, 0.8], [1, 0]], color: solid("#e3242b"),
      },
      steam(-1),
      steam(1),
      ...vein(0.52, -0.58, 0.115, "#6e0b12"),
      ...vein(0.52, -0.58, 0.07, "#f0262e"),
    ],
  },
  {
    id: "adormecido", label: "Adormecido", group: "mente", tone: "#6f7fe0", icon: "zzz", loop: true, duration: 2.4,
    nodes: [
      // Slow breathing light.
      {
        life: 3.2, every: 1.6, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.8 },
        scale: [[0, 0.7], [0.5, 1], [1, 0.8]], alpha: [[0, 0], [0.5, 0.6], [1, 0]], color: solid("#5566d8"),
      },
      {
        life: 2.4, every: 0.8, max: 3, spawn: { shape: "point", x: 0.22, y: -0.24 },
        motion: { velocity: { x: 0.44, y: -0.23 }, acceleration: { x: -0.17 } }, draw: { as: "sprite", shape: "zzz", size: 0.48 },
        scale: [[0, 0.4], [1, 1]], rotation: 0.12, alpha: [[0, 0], [0.12, 1], [0.8, 1], [1, 0]], color: [[0, "#6c74e6"], [1, "#8fa8f5"]],
      },
      {
        life: [1.2, 1.8], every: 0.35, max: 5, spawn: { shape: "circle", radius: [0.62, 0.85], arc: [Math.PI * 0.75, Math.PI * 1.4] },
        draw: { as: "sprite", shape: "star", size: [0.11, 0.17] }, scale: [[0, 0.2], [0.5, 1], [1, 0.2]],
        alpha: [[0, 0], [0.4, 1], [0.6, 1], [1, 0]], color: solid("#b9a6ff"),
      },
    ],
  },
  {
    id: "cego", label: "Cego", group: "mente", tone: "#77749a", icon: "eye", loop: true, duration: 3,
    nodes: [
      mist(-1),
      mist(1),
      tail(0.66, -0.06, -0.45),
      tail(0.77, -0.15, -1.05),
      band(0.3, "#a9a6c4"),
      band(0.23, "#24222f"),
      { ...held, spawn: { shape: "point", x: 0.58, y: -0.23 }, draw: { as: "sprite", shape: "dot", size: 0.26 }, color: solid("#4a4763") },
    ],
  },
  {
    id: "silenciado", label: "Silenciado", group: "mente", tone: "#5f7397", icon: "link", loop: true, duration: 1.8,
    nodes: [
      voice(0),
      voice(Math.PI),
      stroke(0.76, 0.24, Math.PI / 2, 0.66, 0.09, "#8d9bb8"),
      stroke(-0.76, 0.24, Math.PI / 2, 0.66, 0.09, "#8d9bb8"),
      // The gag: a cross of tape over the mouth.
      {
        life: 1.8, every: 0.05, max: 1, spawn: { shape: "point", y: 0.24 }, draw: { as: "sprite", shape: "cross", size: 0.56 },
        rotation: Math.PI / 4, scale: [[0, 1.16], [0.14, 1]], color: solid("#56688c"),
      },
    ],
  },
];
