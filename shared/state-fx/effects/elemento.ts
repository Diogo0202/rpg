import type { ColorCurve, FxNode, StateFx } from "../types.ts";

const fire: ColorCurve = [[0, "#ffc52e"], [0.4, "#ff7a14"], [1, "#d12a0c"]];

// Six-armed snowflake: three crossed sparks born on an invisible point, all falling at the same fixed speed.
const flakeArm = (rotation: number): FxNode => ({
  life: 2.4, every: 9, max: 1, spawn: { shape: "point" }, motion: { velocity: { x: 0.04, y: 0.42 } },
  draw: { as: "sprite", shape: "spark", size: 0.2 }, rotation,
  alpha: [[0, 0], [0.12, 1], [0.8, 1], [1, 0]], color: [[0, "#5fb4ee"]],
});

// Stone or ice pieces pushed in from the rim; faceMotion keeps the tip pointing at the centre.
const closing = (radius: number, arc: readonly [number, number], count: number, size: number, stretch: number, color: string): FxNode => ({
  life: 4, every: 4, max: count, burst: count, spawn: { shape: "circle", radius, arc, ordered: true },
  motion: { radial: -0.55, drag: 4.5 }, draw: { as: "sprite", shape: "shard", size, stretch }, faceMotion: true,
  scale: [[0, 0.45], [0.2, 1], [1, 1]], alpha: [[0, 0.25], [0.08, 1], [0.92, 1], [1, 0.25]], color: [[0, color]],
});

// One straight piece of a crack; pieces that overlap at the ends read as a single jagged line.
const crack = (x: number, y: number, rotation: number, length: number): FxNode => ({
  life: 4, every: 4, max: 1, delay: 0.3, spawn: { shape: "point", x, y }, draw: { as: "sprite", shape: "spark", size: 0.11, stretch: (length * 1.35) / 0.11 },
  rotation, alpha: [[0, 0], [0.08, 1], [0.94, 1], [1, 0]], color: [[0, "#3f3a35"]],
});

// A vine is an arc of a large circle: a dark stroke with a lighter one on top, plus leaves on the same arc.
const vine = (x: number, y: number, radius: number, from: number, sweep: number, width: number, color: string): FxNode => ({
  life: 3, every: 3, max: 1, spawn: { shape: "point", x, y }, draw: { as: "ring", radius, width, sweep }, rotation: from,
  scale: [[0, 1], [0.5, 1.025], [1, 1]], color: [[0, color]],
});
const leaves = (x: number, y: number, radius: number, arc: readonly [number, number], count: number, rotation: number): FxNode => ({
  life: 3, every: 3, max: count, burst: count, spawn: { shape: "circle", x, y, radius, arc, ordered: true },
  draw: { as: "sprite", shape: "petal", size: 0.19, stretch: 1.55 }, rotation,
  scale: [[0, 1], [0.5, 1.12], [1, 1]], color: [[0, "#4fb53a"]],
});

// Paralysis clench: still, then one short twitch, then still again.
const twitch: FxNode["scale"] = [[0, 1], [0.7, 1], [0.73, 0.9], [0.76, 1.05], [0.79, 0.94], [0.83, 1], [1, 1]];
const clamp = (rotation: number): FxNode => ({
  life: 2.2, every: 2.2, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.7, width: 0.15, sweep: 1.05 },
  rotation, scale: twitch, color: [[0, "#7d55d6"], [0.69, "#7d55d6"], [0.73, "#b79cff"], [0.85, "#7d55d6"]],
});

export const ELEMENTO_FX: StateFx[] = [
  {
    id: "em_chamas", label: "Em chamas", group: "elemento", tone: "#f2620f", icon: "drop", loop: true, duration: 2,
    nodes: [
      {
        life: 1.1, every: 0.37, max: 3, layer: "back", spawn: { shape: "point", y: 0.14 }, draw: { as: "sprite", shape: "glow", size: [1.55, 1.7] },
        alpha: [[0, 0], [0.4, 0.6], [1, 0]], color: [[0, "#f2540c"]],
      },
      // Tongues rising around the sides of the portrait.
      {
        life: [0.75, 1], every: 0.032, max: 28, layer: "back", blend: "add", spawn: { shape: "circle", radius: [0.48, 0.62], y: 0.1, arc: [-0.45, Math.PI + 0.45] },
        motion: { velocity: { y: [-1, -0.6] }, turbulence: { amount: 0.25, scale: 5, speed: 6 } }, draw: { as: "sprite", shape: "drop", size: [0.34, 0.52], stretch: 1.8 },
        scale: [[0, 0.5], [0.25, 1], [1, 0.15]], alpha: [[0, 0], [0.15, 0.95], [0.7, 0.7], [1, 0]], color: fire,
      },
      // Low fire in front, only along the bottom edge.
      {
        life: [0.45, 0.7], every: 0.08, max: 8, blend: "add", spawn: { shape: "line", from: [-0.55, 0.68], to: [0.55, 0.68] },
        motion: { velocity: { y: [-0.55, -0.3] }, turbulence: { amount: 0.22, scale: 6, speed: 7 } }, draw: { as: "sprite", shape: "drop", size: [0.24, 0.36], stretch: 1.5 },
        scale: [[0, 0.6], [0.3, 1], [1, 0.1]], alpha: [[0, 0], [0.2, 0.95], [1, 0]], color: fire,
      },
      // Embers.
      {
        life: [0.8, 1.3], every: 0.2, max: 6, blend: "add", spawn: { shape: "line", from: [-0.65, 0.2], to: [0.65, 0.2] },
        motion: { velocity: { x: [-0.12, 0.12], y: [-0.95, -0.65] }, turbulence: { amount: 0.4, scale: 4, speed: 4 } }, draw: { as: "sprite", shape: "dot", size: [0.05, 0.09] },
        alpha: [[0, 0], [0.1, 1], [0.7, 1], [1, 0]], color: [[0, "#ffa21f"], [1, "#d6300c"]],
      },
    ],
  },
  {
    id: "congelado", label: "Congelado", group: "elemento", tone: "#4aa8e8", icon: "shard", loop: true, duration: 2.5,
    nodes: [
      // Cold mist pooling below.
      {
        life: 2.4, every: 0.6, max: 4, spawn: { shape: "line", from: [-0.4, 0.62], to: [0.4, 0.62] },
        motion: { velocity: { x: [-0.1, 0.1], y: [-0.06, 0] } }, draw: { as: "sprite", shape: "smoke", size: [0.6, 0.72] },
        alpha: [[0, 0], [0.4, 0.5], [1, 0]], color: [[0, "#a9d8f5"]],
      },
      closing(0.84, [0, Math.PI * 2 * 8 / 9], 9, 0.27, 2, "#a5dcfb"),
      closing(0.83, [Math.PI / 9, Math.PI / 9 + Math.PI * 2 * 8 / 9], 9, 0.17, 1.6, "#e4f6ff"),
      // Falling flakes.
      {
        life: 2.4, every: 0.55, max: 4, spawn: { shape: "circle", radius: [0.6, 0.72], arc: [Math.PI + 0.5, Math.PI * 2 - 0.5], ordered: true },
        draw: { as: "sprite", shape: "dot", size: 0 }, color: [[0, "#ffffff"]],
        children: [flakeArm(0), flakeArm(Math.PI / 3), flakeArm(-Math.PI / 3)],
      },
    ],
  },
  {
    id: "eletrizado", label: "Eletrizado", group: "elemento", tone: "#f4c20d", icon: "bolt", loop: true, duration: 2.4,
    nodes: [
      {
        life: 1.6, every: 0.8, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.8 },
        alpha: [[0, 0], [0.5, 0.45], [1, 0]], color: [[0, "#22c4e8"]],
      },
      // Small cyan arcs crawling along the rim, tangent to it.
      {
        life: [0.55, 0.8], every: 0.11, max: 7, spawn: { shape: "circle", radius: [0.56, 0.66] },
        motion: { orbit: [1.6, 2.6], turbulence: { amount: 0.5, scale: 9, speed: 14 } }, draw: { as: "sprite", shape: "bolt", size: [0.17, 0.23], stretch: 1.7 },
        faceMotion: true, alpha: [[0, 0], [0.25, 1], [0.7, 1], [1, 0]], color: [[0, "#19c3e6"]],
      },
      // Large bolts jumping from place to place: under three new ones per second, faded in (no strobe).
      {
        life: 1.15, every: 0.38, max: 4, spawn: { shape: "circle", radius: 0.72, arc: [-1.9, -1.9 + Math.PI * 1.5], ordered: true },
        draw: { as: "sprite", shape: "bolt", size: [0.36, 0.42], stretch: 1.3 }, rotation: [-0.4, 0.4],
        scale: [[0, 0.5], [0.14, 1.1], [0.25, 1], [1, 0.95]], alpha: [[0, 0], [0.14, 1], [0.7, 1], [1, 0]], color: [[0, "#ffe21f"], [1, "#f5b800"]],
      },
      // Sparks thrown outwards.
      {
        life: [0.35, 0.55], every: 0.36, max: 6, burst: 3, spawn: { shape: "circle", radius: 0.66 },
        motion: { radial: [0.35, 0.6], drag: 2 }, draw: { as: "sprite", shape: "spark", size: [0.1, 0.14], stretch: 2 }, faceMotion: true,
        alpha: [[0, 0], [0.2, 1], [1, 0]], color: [[0, "#ffcc00"]],
      },
    ],
  },
  {
    id: "enredado", label: "Enredado", group: "elemento", tone: "#3c8f2a", icon: "link", loop: true, duration: 3,
    nodes: [
      // Coil behind the portrait.
      { ...vine(0, 0.02, 0.68, 0, Math.PI * 2, 0.085, "#2f6b22"), layer: "back" },
      leaves(0, 0.02, 0.72, [-Math.PI / 2 - 0.35, Math.PI * 1.5 - 0.35 - Math.PI / 3], 6, 0.5),
      // Two vines crossing over the chest and one below.
      vine(0.75, -0.95, 1.5, 1.6, 0.92, 0.14, "#2c5c1e"),
      vine(0.75, -0.95, 1.5, 1.6, 0.92, 0.075, "#5cab3a"),
      vine(-0.75, -0.95, 1.5, Math.PI - 2.52, 0.92, 0.14, "#2c5c1e"),
      vine(-0.75, -0.95, 1.5, Math.PI - 2.52, 0.92, 0.075, "#6fbc46"),
      leaves(0.75, -0.95, 1.5, [1.75, 2.4], 3, -0.9),
      leaves(-0.75, -0.95, 1.5, [Math.PI - 2.4, Math.PI - 1.75], 3, 0.9),
    ],
  },
  {
    id: "paralisado", label: "Paralisado", group: "elemento", tone: "#7d55d6", icon: "bolt", loop: true, duration: 2.2,
    nodes: [
      // Four clamps locked around the body.
      clamp(-0.525), clamp(Math.PI / 2 - 0.525), clamp(Math.PI - 0.525), clamp(-Math.PI / 2 - 0.525),
      // Bolts stuck in the gaps, frozen except for the twitch.
      {
        life: 2.2, every: 2.2, max: 4, burst: 4, spawn: { shape: "circle", radius: 0.73, arc: [Math.PI / 4, Math.PI * 7 / 4], ordered: true },
        draw: { as: "sprite", shape: "bolt", size: 0.27, stretch: 1.25 }, scale: [[0, 1], [0.7, 1], [0.73, 1.3], [0.8, 0.9], [0.84, 1], [1, 1]],
        color: [[0, "#cdb9ff"], [0.69, "#cdb9ff"], [0.73, "#ffffff"], [0.85, "#cdb9ff"]],
      },
      // Inner lock ring.
      {
        life: 2.2, every: 2.2, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.57, width: 0.035 },
        scale: twitch, alpha: [[0, 0.75]], color: [[0, "#9a7be8"]],
      },
    ],
  },
  {
    id: "petrificado", label: "Petrificado", group: "elemento", tone: "#8a8378", icon: "shard", loop: true, duration: 2.5,
    nodes: [
      // Grey film turning the body to stone.
      {
        life: 4, every: 4, max: 1, spawn: { shape: "point", y: 0.18 }, draw: { as: "sprite", shape: "glow", size: 1.5 },
        alpha: [[0, 0.2], [0.3, 0.55], [0.9, 0.55], [1, 0.2]], color: [[0, "#85807a"]],
      },
      // Rock closing in: heavy at the bottom, two pieces reaching higher.
      closing(0.79, [-0.3, Math.PI + 0.3], 7, 0.4, 1.15, "#8d877d"),
      closing(0.76, [0.05, Math.PI - 0.05], 6, 0.27, 1.2, "#aaa397"),
      // One forked crack over the lower body.
      crack(0.1, -0.12, 0.55, 0.3), crack(0.06, 0.08, -0.6, 0.27), crack(0.12, 0.27, 0.45, 0.25), crack(-0.11, 0.17, 1.15, 0.22), crack(0.22, 0.1, -1.1, 0.18),
      // Dust and pebbles falling.
      {
        life: [0.8, 1.2], every: 0.22, max: 6, spawn: { shape: "line", from: [-0.65, 0.05], to: [0.65, 0.05] },
        motion: { velocity: { x: [-0.08, 0.08], y: [0, 0.2] }, acceleration: { y: 0.9 } }, draw: { as: "sprite", shape: "dot", size: [0.06, 0.11] },
        alpha: [[0, 0], [0.15, 1], [0.75, 1], [1, 0]], color: [[0, "#9b9488"]],
      },
    ],
  },
];
