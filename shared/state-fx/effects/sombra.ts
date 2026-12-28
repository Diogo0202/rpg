import type { ColorCurve, FxNode, StateFx } from "../types.ts";

type Point = readonly [number, number];

/**
 * A fly darting around a closed path. Each straight leg is its own node, so the body and both
 * wings turn together with the direction of flight.
 */
function fly(path: readonly Point[], leg: number): FxNode[] {
  return path.flatMap(([x, y], index) => {
    const [endX, endY] = path[(index + 1) % path.length];
    const heading = Math.atan2(endY - y, endX - x) + Math.PI / 2;
    const part = (side: number, draw: FxNode["draw"], color: string, alpha: number): FxNode => ({
      life: leg, every: leg * path.length, delay: leg * index, max: 1,
      // Wings sit beside the body, across the heading.
      spawn: { shape: "point", x: x + Math.cos(heading) * side * 0.11, y: y + Math.sin(heading) * side * 0.11 },
      motion: { velocity: { x: (endX - x) / leg, y: (endY - y) / leg } },
      draw, rotation: heading + side * 1.15, alpha: [[0, alpha], [1, alpha]], color: [[0, color]],
    });
    const wing: FxNode["draw"] = { as: "sprite", shape: "petal", size: 0.14, stretch: 1.6 };
    return [
      part(-1, wing, "#b9cbd6", 0.9),
      part(1, wing, "#b9cbd6", 0.9),
      part(0, { as: "sprite", shape: "dot", size: 0.21, stretch: 1.35 }, "#454e16", 1),
    ];
  });
}

/** Flakes of rot peeling off one side of the body. */
const flakes = (x: number, delay: number, color: string): FxNode => ({
  life: 1.5, every: 0.8, delay, max: 2,
  spawn: { shape: "line", from: [x - 0.18, 0.05], to: [x + 0.18, 0.4] },
  motion: { velocity: { x: [-0.06, 0.06], y: [0, 0.1] }, acceleration: { y: 0.55 } },
  draw: { as: "sprite", shape: "shard", size: [0.14, 0.2], stretch: 0.8 },
  rotation: [0, 6.28], spin: [-3, 3], alpha: [[0, 0], [0.15, 1], [0.75, 1], [1, 0]], color: [[0, color]],
});

/** Tendril reaching in from the rim; two nodes with the same path give it a bright core. */
const tendrils = (width: number, color: string): FxNode => ({
  life: 2.4, every: 0.4, max: 6,
  spawn: { shape: "circle", radius: 0.93, ordered: true, arc: [0.25, 0.25 + Math.PI * 2] },
  motion: { radial: -0.24, orbit: 0.75 },
  draw: { as: "trail", length: 0.9, width },
  alpha: [[0, 0], [0.12, 1], [0.8, 1], [1, 0]], color: [[0, color]],
});

/** Vortex strand: a comet circling the body while it closes in. */
const strand = (angle: number, color: string): FxNode => ({
  life: 2, every: 1, max: 2,
  spawn: { shape: "point", x: Math.cos(angle) * 0.86, y: Math.sin(angle) * 0.86 },
  motion: { velocity: { x: -Math.cos(angle) * 0.13, y: -Math.sin(angle) * 0.13 }, orbit: 3.4 },
  draw: { as: "trail", length: 1.3, width: 0.17 },
  alpha: [[0, 0], [0.2, 1], [0.75, 1], [1, 0]], color: [[0, color]],
});

/** Feathers or petals spiralling up around the body. */
const plumage = (shape: "feather" | "petal", delay: number, color: string): FxNode => ({
  life: 2.4, every: 0.8, delay, max: 3,
  spawn: { shape: "circle", radius: [0.62, 0.74] },
  motion: { radial: 0.04, orbit: 1.5 },
  draw: { as: "sprite", shape, size: [0.27, 0.34], stretch: 1.15 },
  rotation: [0, 6.28], spin: 2.4, scale: [[0, 0.4], [0.3, 1], [1, 0.8]], alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]], color: [[0, color]],
});

/** A butterfly beating its wings: the open and closed poses take turns. */
function butterfly(x: number, y: number): FxNode[] {
  const beat = 0.3;
  return [1, 0.5].flatMap((open, frame) => {
    const wing = (dx: number, dy: number, size: number, rotation: number, color: string): FxNode => ({
      life: beat, every: beat * 2, delay: beat * frame, max: 1,
      spawn: { shape: "point", x: x + dx * open, y: y + dy },
      draw: { as: "sprite", shape: "petal", size: size * open, stretch: 1.25 / open },
      rotation, color: [[0, color]],
    });
    return [
      wing(-0.14, -0.07, 0.27, -0.95, "#f2a81d"),
      wing(0.14, -0.07, 0.27, 0.95, "#f2a81d"),
      wing(-0.11, 0.11, 0.19, -2.2, "#14a89a"),
      wing(0.11, 0.11, 0.19, 2.2, "#14a89a"),
    ];
  });
}

const morph: ColorCurve = [[0, "#14a89a"], [0.5, "#e89a14"], [1, "#14a89a"]];

/** Dark smoke climbing from the feet. */
const gloom = (layer: "back" | "front", y: number, half: number, size: readonly [number, number], color: string): FxNode => ({
  life: 2.4, every: 0.3, max: 8, layer,
  spawn: { shape: "line", from: [-half, y], to: [half, y] },
  motion: { velocity: { y: [-0.3, -0.14] }, turbulence: { amount: 0.12, scale: 4, speed: 1 } },
  draw: { as: "sprite", shape: "smoke", size }, rotation: [0, 6.28], spin: [-0.4, 0.4],
  scale: [[0, 0.75], [1, 1.1]], alpha: [[0, 0], [0.15, 1], [0.65, 0.85], [1, 0]], color: [[0, color]],
});

export const SOMBRA_FX: StateFx[] = [
  {
    id: "metamorfoseado", label: "Metamorfoseado", group: "magia", tone: "#14a89a", icon: "feather", loop: true, duration: 3,
    nodes: [
      {
        life: 3, every: 3, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.9 },
        alpha: [[0, 0.55], [1, 0.55]], color: morph,
      },
      strand(0, "#14a89a"),
      strand(Math.PI, "#e89a14"),
      plumage("feather", 0, "#2fc4b2"),
      plumage("petal", 0.4, "#f2a81d"),
      ...butterfly(0.56, -0.56),
      // The change itself: a ring bursting out.
      {
        life: 0.9, every: 1.5, delay: 0.75, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.5, width: 0.09 },
        scale: [[0, 1], [1, 1.85]], alpha: [[0, 0], [0.2, 1], [1, 0]], color: [[0, "#e89a14"], [1, "#14a89a"]],
      },
    ],
  },
  {
    id: "corrompido", label: "Corrompido", group: "magia", tone: "#c0186e", icon: "eye", loop: true, duration: 3,
    nodes: [
      {
        life: 3, every: 1.5, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 2 },
        alpha: [[0, 0], [0.5, 0.55], [1, 0]], color: [[0, "#6d0f4c"]],
      },
      tendrils(0.21, "#2a0620"),
      tendrils(0.085, "#e0248c"),
      // An eye opens on the brow.
      {
        life: 2.7, every: 3, delay: 1.2, max: 1, spawn: { shape: "point", y: -0.56 }, draw: { as: "sprite", shape: "eye", size: 0.68 },
        scale: [[0, 0.2], [0.18, 1.08], [0.3, 1], [0.9, 1], [1, 0.2]], alpha: [[0, 0], [0.12, 1], [0.9, 1], [1, 0]], color: [[0, "#f0309a"]],
      },
    ],
  },
  {
    id: "apodrecendo", label: "Apodrecendo", group: "magia", tone: "#77701c", icon: "skull", loop: true, duration: 3,
    nodes: [
      // Foul haze.
      {
        life: 3, every: 0.5, max: 6, layer: "back",
        spawn: { shape: "line", from: [-0.45, 0.35], to: [0.45, 0.35] },
        motion: { velocity: { y: [-0.22, -0.12] }, turbulence: { amount: 0.1, scale: 4, speed: 1 } },
        draw: { as: "sprite", shape: "smoke", size: [0.75, 1.05] }, spin: [-0.3, 0.3],
        alpha: [[0, 0], [0.3, 0.85], [0.7, 0.6], [1, 0]], color: [[0, "#8a8a1e"], [1, "#6b5a1c"]],
      },
      flakes(-0.3, 0, "#7c5a22"),
      flakes(0.3, 0.4, "#6f7a1f"),
      ...fly([[-0.72, -0.38], [-0.3, -0.72], [-0.44, -0.3], [-0.12, -0.56], [-0.62, -0.66]], 0.42),
      ...fly([[0.74, -0.12], [0.48, -0.58], [0.76, -0.44], [0.4, -0.2], [0.7, 0.3], [0.56, -0.04]], 0.36),
      ...fly([[-0.68, 0.26], [-0.44, 0.62], [-0.76, 0.5], [-0.5, 0.1], [-0.3, 0.44]], 0.46),
    ],
  },
  {
    id: "sombrio", label: "Sombrio", group: "sistema", tone: "#69739e", icon: "smoke", loop: true, duration: 3,
    nodes: [
      // The slow dark ring and its faint ember rim.
      {
        life: 30, every: 30, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.76, width: 0.15 },
        alpha: [[0, 0.92], [1, 0.92]], color: [[0, "#393d58"]],
      },
      {
        life: 30, every: 30, max: 3, burst: 3, spawn: { shape: "circle", radius: 0, ordered: true }, draw: { as: "ring", radius: 0.845, width: 0.045, sweep: 1.25 },
        rotation: [0, 2], spin: 0.45, alpha: [[0, 0.85], [1, 0.85]], color: [[0, "#c4561f"]],
      },
      gloom("back", 0.62, 0.52, [0.56, 0.68], "#626b94"),
      gloom("front", 0.7, 0.45, [0.42, 0.56], "#3a4062"),
      // A lone ember escapes.
      {
        life: 1.6, every: 0.7, max: 3, spawn: { shape: "circle", radius: 0.8, arc: [0.3, 2.84] },
        motion: { velocity: { y: [-0.3, -0.18] }, turbulence: { amount: 0.15, scale: 5, speed: 2 } },
        draw: { as: "sprite", shape: "dot", size: 0.09 }, alpha: [[0, 0], [0.2, 1], [1, 0]], color: [[0, "#f0782c"], [1, "#8a3214"]],
      },
    ],
  },
];
