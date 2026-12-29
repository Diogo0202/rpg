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

/** A straight stroke between two points, made of one stretched sprite. */
const stroke = (x1: number, y1: number, x2: number, y2: number, width: number) => ({
  spawn: { shape: "point", x: (x1 + x2) / 2, y: (y1 + y2) / 2 } as const,
  draw: { as: "sprite", shape: "dot", size: width, stretch: (Math.hypot(x2 - x1, y2 - y1) * 1.08) / (width * 0.82) } as const,
  rotation: Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2,
});

/** One claw mark of a rake: it cuts in fast, stays and fades. */
const claw = (x: number, y: number, delay: number, length: number, tilt: number): FxNode => ({
  life: 1.25, every: 1.6, delay, max: 1, spawn: { shape: "point", x, y },
  draw: { as: "sprite", shape: "spark", size: 0.3, stretch: length / 0.3 }, rotation: tilt,
  scale: [[0, 0.3], [0.1, 1], [1, 0.95]], alpha: [[0, 0], [0.05, 1], [0.75, 1], [1, 0]], color: [[0, "#ff3b47"], [0.25, "#d4142c"], [1, "#8e0716"]],
});

/** Red eye burning over the face. */
const redEye = (x: number): FxNode => ({
  life: 0.8, every: 0.8, max: 1, spawn: { shape: "point", x, y: -0.16 }, draw: { as: "sprite", shape: "glow", size: 0.24 },
  scale: [[0, 1], [0.2, 1.35], [0.5, 1], [1, 1]], color: [[0, "#ff1a26"]],
  children: [{ life: 0.8, every: 0.8, max: 1, spawn: { shape: "point" }, draw: { as: "sprite", shape: "dot", size: 0.085 }, color: [[0, "#ff2a36"]] }],
});

/** Eye wide open, trembling. */
const wideEye = (x: number): FxNode => ({
  life: 1.2, every: 1.2, max: 1, spawn: { shape: "point", x, y: -0.16 },
  motion: { turbulence: { amount: 0.16, scale: 9, speed: 26 } },
  draw: { as: "sprite", shape: "eye", size: 0.23, stretch: 1.35 }, color: [[0, "#eef8ff"]],
});

/** Flames of one size along the lower left, where the fear comes from. */
const dread = (size: number, color: ColorCurve, every: number, max: number): FxNode => ({
  life: [0.55, 0.8], every, max, spawn: { shape: "line", from: [-0.83, 0.3], to: [-0.3, 0.8] },
  motion: { velocity: { y: [-0.3, -0.15] }, turbulence: { amount: 0.2, scale: 7, speed: 5 } },
  draw: { as: "sprite", shape: "drop", size: [size * 0.8, size], stretch: 1.55 },
  scale: [[0, 0.5], [0.3, 1], [1, 0.35]], alpha: [[0, 0], [0.15, 1], [0.75, 0.95], [1, 0]], color,
});

/** One side of the closed coffin. */
const lid = (x1: number, y1: number, x2: number, y2: number): FxNode => ({
  life: 3, every: 3, max: 1, ...stroke(x1, y1, x2, y2, 0.105), color: [[0, "#8d6f86"]],
});

/** A wisp curving away from the mouth and back, with its bright head. Both move alike, so the head leads. */
const soulWisp = (side: 1 | -1, delay: number): FxNode[] => {
  const flight = {
    life: 1.55, every: 1.86, delay, max: 1, spawn: { shape: "point", y: 0 },
    motion: { velocity: { x: side * 0.7, y: -0.57 }, acceleration: { x: side * -0.95 } },
    alpha: [[0, 0], [0.12, 1], [0.7, 1], [1, 0]],
  } as const;
  return [
    { ...flight, draw: { as: "trail", length: 0.95, width: 0.2 }, color: [[0, "#2f86cc"], [1, "#7fc0ee"]] },
    { ...flight, draw: { as: "sprite", shape: "dot", size: 0.21 }, color: [[0, "#d8efff"]] },
  ];
};

/** Points of the fallen halo, an ellipse over the head. */
const halo = (angle: number) => [Math.cos(angle) * 0.56, -0.7 + Math.sin(angle) * 0.2] as const;
const haloPiece = (from: number, to: number, drop = 0): FxNode => {
  const [x1, y1] = halo(from);
  const [x2, y2] = halo(to);
  return { life: 2.4, every: 2.4, max: 1, ...stroke(x1, y1 + drop, x2, y2 + drop * 1.6, 0.11), color: [[0, "#c01628"]] };
};

/** Heavy chain sagging below the chin, link by link. */
const chain: FxNode[] = Array.from({ length: 11 }, (_, index) => {
  const at = index / 10;
  const x = -0.86 + 1.72 * at;
  const y = 0.2 + 0.58 * Math.sin(Math.PI * at);
  const along = Math.atan2(0.58 * Math.PI * Math.cos(Math.PI * at), 1.72);
  return {
    life: 2.4, every: 2.4, max: 1, spawn: { shape: "point", x, y },
    draw: { as: "sprite", shape: "link", size: index % 2 ? 0.17 : 0.24 }, rotation: along + Math.PI / 2,
    color: [[0, "#857680"]],
  };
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
  {
    id: "frenesi", label: "Frenesi", group: "sistema", tone: "#d4142c", icon: "spark", loop: true, duration: 1.6,
    nodes: [
      // Blood ring beating like a racing heart.
      {
        life: 0.8, every: 0.8, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.68, width: 0.11 },
        scale: [[0, 0.95], [0.12, 1.14], [0.25, 0.98], [0.38, 1.09], [0.6, 0.95], [1, 0.95]], color: [[0, "#e0182e"], [0.3, "#b30f22"], [1, "#7d0a18"]],
      },
      {
        life: 0.8, every: 0.8, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.95 },
        alpha: [[0, 0.35], [0.12, 0.75], [0.6, 0.35], [1, 0.35]], color: [[0, "#c80f24"]],
      },
      redEye(-0.105), redEye(0.105),
      // Two rakes of three claws, opposite corners.
      claw(0.34, -0.55, 1.15, 0.78, 0.7), claw(0.52, -0.42, 1.2, 0.95, 0.7), claw(0.68, -0.26, 1.25, 0.74, 0.7),
      claw(-0.68, 0.28, 0.35, 0.74, 0.7), claw(-0.52, 0.44, 0.4, 0.95, 0.7), claw(-0.34, 0.57, 0.45, 0.78, 0.7),
    ],
  },
  {
    id: "rotschreck", label: "Rötschreck", group: "sistema", tone: "#2f8fe0", icon: "eye", loop: true, duration: 2.4,
    nodes: [
      dread(0.34, [[0, "#ff8a12"], [1, "#e0420c"]], 0.09, 9),
      dread(0.18, [[0, "#ffe04a"], [1, "#ffa21a"]], 0.13, 6),
      // Cold streaks bolting up and away from the fire.
      {
        life: [0.45, 0.55], every: 0.08, max: 9, spawn: { shape: "circle", radius: [0.56, 0.7], arc: [-2.3, 0.85] },
        motion: { velocity: { x: 0.85, y: -0.65 } }, draw: { as: "trail", length: 0.55, width: 0.11 },
        alpha: [[0, 0], [0.25, 1], [0.7, 1], [1, 0]], color: [[0, "#2f8fe0"]],
      },
      wideEye(-0.14), wideEye(0.14),
    ],
  },
  {
    id: "torpor", label: "Torpor", group: "sistema", tone: "#8d6f86", icon: "shard", loop: true, duration: 3,
    nodes: [
      lid(-0.34, -0.9, 0.34, -0.9), lid(0.34, -0.9, 0.72, -0.4), lid(0.72, -0.4, 0.38, 0.9),
      lid(0.38, 0.9, -0.38, 0.9), lid(-0.38, 0.9, -0.72, -0.4), lid(-0.72, -0.4, -0.34, -0.9),
      // Dust settling very slowly.
      {
        life: 3.6, every: 0.4, max: 9, spawn: { shape: "line", from: [-0.55, -0.75], to: [0.55, -0.2] },
        motion: { velocity: { y: [0.09, 0.17] }, turbulence: { amount: 0.05, scale: 5, speed: 0.8 } },
        draw: { as: "sprite", shape: "dot", size: [0.045, 0.08] },
        alpha: [[0, 0], [0.2, 0.85], [0.75, 0.85], [1, 0]], color: [[0, "#b3a18c"]],
      },
      // The ember that is left of the heart.
      {
        life: 3, every: 3, max: 1, spawn: { shape: "point", y: 0.62 }, draw: { as: "sprite", shape: "dot", size: 0.13 },
        color: [[0, "#6e1020"]],
      },
      // One slow beat, long silence.
      {
        life: 1.5, every: 3, delay: 2.5, max: 1, spawn: { shape: "point", y: 0.62 }, draw: { as: "sprite", shape: "glow", size: 0.85 },
        scale: [[0, 0.4], [0.15, 1], [0.3, 0.65], [0.45, 0.95], [1, 0.45]], alpha: [[0, 0], [0.12, 1], [0.3, 0.6], [0.45, 0.9], [1, 0]], color: [[0, "#d01c34"]],
      },
    ],
  },
  {
    id: "atormentado", label: "Atormentado", group: "sistema", tone: "#a3142a", icon: "link", loop: true, duration: 2.4,
    nodes: [
      {
        life: 2.4, every: 1.2, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.95 },
        alpha: [[0, 0], [0.5, 0.55], [1, 0]], color: [[0, "#8c0a22"]],
      },
      // Halo: an ellipse with a bite out of it and the piece sinking.
      haloPiece(-1.05, -0.35), haloPiece(-0.35, 0.35), haloPiece(0.35, 1.05), haloPiece(1.05, 1.75), haloPiece(1.75, 2.45),
      haloPiece(2.45, 3.15), haloPiece(3.15, 3.85), haloPiece(3.85, 4.45),
      haloPiece(4.75, 5.15, 0.17),
      ...chain,
      // Black feathers falling from what were wings.
      {
        life: 2.2, every: 0.45, max: 5, spawn: { shape: "line", from: [-0.82, -0.45], to: [-0.6, -0.2] },
        motion: { velocity: { x: [-0.05, 0.05], y: [0.3, 0.45] }, turbulence: { amount: 0.22, scale: 4, speed: 2 } },
        draw: { as: "sprite", shape: "feather", size: [0.26, 0.34], stretch: 1.4 }, rotation: [-0.9, 0.9], spin: [-0.9, 0.9],
        alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]], color: [[0, "#633346"]],
      },
      {
        life: 2.2, every: 0.45, delay: 0.22, max: 5, spawn: { shape: "line", from: [0.6, -0.45], to: [0.82, -0.2] },
        motion: { velocity: { x: [-0.05, 0.05], y: [0.3, 0.45] }, turbulence: { amount: 0.22, scale: 4, speed: 2 } },
        draw: { as: "sprite", shape: "feather", size: [0.26, 0.34], stretch: 1.4 }, rotation: [-0.9, 0.9], spin: [-0.9, 0.9],
        alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]], color: [[0, "#633346"]],
      },
    ],
  },
  {
    id: "ultimo_alento", label: "Último alento", group: "sistema", tone: "#4a9fd8", icon: "spark", loop: true, duration: 2.8,
    nodes: [
      // Puffs left behind as the breath climbs out above the head.
      {
        life: 1.5, every: 0.16, max: 10, spawn: { shape: "point", y: -0.08 },
        motion: { velocity: { x: [-0.1, 0.1], y: [-0.56, -0.48] }, turbulence: { amount: 0.3, scale: 5, speed: 2.2 } },
        draw: { as: "sprite", shape: "smoke", size: 0.44 },
        scale: [[0, 0.25], [0.6, 0.85], [1, 1]], alpha: [[0, 0], [0.3, 0.55], [0.55, 1], [1, 0]], color: [[0, "#3f8fd0"], [1, "#8ac6ee"]],
      },
      // The soul itself winding upward, first to one side, then to the other.
      ...soulWisp(1, 0),
      ...soulWisp(-1, 0.93),
      // Last spark, guttering.
      {
        life: 1.4, every: 1.4, max: 1, spawn: { shape: "point", y: 0.68 }, draw: { as: "sprite", shape: "spark", size: 0.5, stretch: 1.25 },
        scale: [[0, 1], [0.15, 0.55], [0.25, 0.9], [0.45, 0.35], [0.55, 0.75], [0.8, 0.5], [1, 1]], color: [[0, "#2f8fe0"]],
        children: [{ life: 1.4, every: 1.4, max: 1, spawn: { shape: "point" }, draw: { as: "sprite", shape: "spark", size: 0.36 }, rotation: Math.PI / 2, scale: [[0, 1], [0.15, 0.55], [0.25, 0.9], [0.45, 0.35], [0.55, 0.75], [0.8, 0.5], [1, 1]], color: [[0, "#2f8fe0"]] }],
      },
    ],
  },
];
