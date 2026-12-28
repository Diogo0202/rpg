import type { ColorCurve, FxNode, StateFx } from "../types.ts";

const ivory: ColorCurve = [[0, "#f4ead2"]];

/** A jaw closes and opens again: speed and pull cancel at half life. */
const bite = (top: boolean) => ({
  life: 1.38, every: 1.5, delay: 0.55, max: 1,
  motion: { velocity: { y: top ? 0.9 : -0.9 }, acceleration: { y: top ? -1.3 : 1.3 } },
  alpha: [[0, 0], [0.12, 1], [0.86, 1], [1, 0]] as const,
});

const gum = (top: boolean): FxNode => ({
  ...bite(top),
  spawn: { shape: "point", y: top ? -0.1 : 0.1 },
  draw: { as: "ring", radius: 0.74, width: 0.14, sweep: 1.7 }, rotation: (top ? -1 : 1) * (Math.PI / 2) - 0.85,
  color: [[0, "#a3283a"]],
});

/** One fang hanging from a jaw. */
const fang = (x: number, top: boolean, width: number): FxNode => ({
  ...bite(top),
  spawn: { shape: "point", x, y: (top ? -1 : 1) * (0.62 - Math.abs(x) * 0.12) },
  draw: { as: "sprite", shape: "drop", size: width, stretch: 2.1 },
  rotation: top ? Math.PI : 0,
  color: ivory,
});

/** Stomach growl: short arcs spreading from the belly to one side. */
const growl = (from: number): FxNode => ({
  life: 0.9, every: 0.45, max: 2,
  spawn: { shape: "point", y: 0.3 },
  draw: { as: "ring", radius: 0.86, width: 0.075, sweep: 0.8 }, rotation: from - 0.4,
  scale: [[0, 0.45], [1, 1.05]], alpha: [[0, 0], [0.25, 1], [1, 0]], color: [[0, "#c9781c"]],
});

export const SISTEMA_FX: StateFx[] = [
  {
    id: "faminto", label: "Faminto", group: "sistema", tone: "#c9781c", icon: "drop", loop: true, duration: 2.5,
    nodes: [
      {
        life: 1.5, every: 1.5, max: 1, layer: "back", spawn: { shape: "point", y: 0.2 }, draw: { as: "sprite", shape: "glow", size: 1.55 },
        scale: [[0, 0.7], [0.45, 1], [1, 0.7]], alpha: [[0, 0.2], [0.45, 0.6], [1, 0.2]], color: [[0, "#c9781c"]],
      },
      growl(0),
      growl(Math.PI),
      gum(true),
      gum(false),
      fang(-0.34, true, 0.24), fang(0.34, true, 0.24), fang(-0.11, true, 0.13), fang(0.11, true, 0.13),
      fang(-0.22, false, 0.18), fang(0.22, false, 0.18), fang(0, false, 0.13),
      // Drool.
      {
        life: 0.8, every: 1.5, delay: 1.1, max: 1, spawn: { shape: "point", x: 0.34, y: -0.12 },
        motion: { acceleration: { y: 1.8 } }, draw: { as: "sprite", shape: "drop", size: 0.15, stretch: 1.4 },
        scale: [[0, 0.4], [0.4, 1]], alpha: [[0, 0], [0.2, 0.9], [1, 0]], color: [[0, "#6fb7c9"]],
      },
    ],
  },
];
