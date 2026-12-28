import type { ColorCurve, Curve, FxNode, StateFx } from "../types.ts";

const TAU = Math.PI * 2;
const solid = (color: string): ColorCurve => [[0, color]];

// Cansado: sweat thrown off both temples.
const sweat = (side: -1 | 1, delay: number): FxNode => ({
  life: [0.8, 1], every: 0.55, delay, max: 3, spawn: { shape: "point", x: side * 0.42, y: -0.4 },
  motion: { velocity: { x: side < 0 ? [-0.55, -0.3] : [0.3, 0.55], y: [-0.6, -0.35] }, acceleration: { y: 1.5 } },
  draw: { as: "sprite", shape: "drop", size: [0.21, 0.27], stretch: 1.3 }, faceMotion: true,
  scale: [[0, 0.4], [0.2, 1], [1, 0.85]], alpha: [[0, 0], [0.1, 1], [0.75, 1], [1, 0]], color: solid("#4bb4e6"),
});

// Lento: heavy arcs that barely turn; the fainter copies lag behind like afterimages.
const drag = (rotation: number, lag: number, width: number, alpha: number, sweep: number): FxNode => ({
  life: 30, every: 30, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.8, width, sweep },
  rotation: rotation - lag, spin: 0.45, alpha: [[0, alpha], [1, alpha]], color: solid("#5f8a84"),
});

// Lento: hourglass made of two glass bulbs and two wooden caps.
const glass = (y: number, rotation: number): FxNode => ({
  life: 30, every: 30, max: 1, spawn: { shape: "point", x: 0.56, y }, draw: { as: "sprite", shape: "drop", size: 0.34, stretch: 0.95 },
  rotation, color: solid("#a9dcd2"),
});
const cap = (y: number): FxNode => ({
  life: 30, every: 30, max: 1, spawn: { shape: "point", x: 0.56, y }, draw: { as: "sprite", shape: "dot", size: 0.48, stretch: 0.2 },
  color: solid("#a9743a"),
});

// Morrendo: heart made of two drops; one cycle is a strong beat followed by a weak one.
const beat: Curve = [[0, 1], [0.07, 1.3], [0.18, 1], [0.27, 1.14], [0.4, 1], [1, 0.94]];
const lobe = (side: -1 | 1): FxNode => ({
  life: 1.6, every: 1.6, max: 1, spawn: { shape: "point", x: side * 0.1, y: 0.6 }, draw: { as: "sprite", shape: "drop", size: 0.34, stretch: 1.2 },
  rotation: Math.PI + side * 0.72, scale: beat, color: [[0, "#e0283f"], [0.4, "#b8182e"], [1, "#8c1024"]],
});
const pulse = (delay: number, width: number, alpha: number, reach: number): FxNode => ({
  life: 0.9, every: 1.6, delay, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.6, width },
  scale: [[0, 1], [0.4, reach * 0.92], [1, reach]], alpha: [[0, 0], [0.08, alpha], [0.55, alpha * 0.65], [1, 0]], color: [[0, "#e0283f"], [1, "#8c1024"]],
});

// Caído: dust thrown to one side of the impact.
const dust = (side: -1 | 1): FxNode => ({
  life: [1, 1.4], every: 1.7, max: 4, burst: 4, spawn: { shape: "line", from: [side * 0.08, 0.66], to: [side * 0.24, 0.66] },
  motion: { velocity: { x: side < 0 ? [-1.1, -0.35] : [0.35, 1.1], y: [-0.3, -0.04] }, drag: 2.2 },
  draw: { as: "sprite", shape: "smoke", size: [0.36, 0.5] }, scale: [[0, 0.45], [0.35, 1], [1, 1.1]],
  alpha: [[0, 0], [0.06, 1], [0.55, 0.85], [1, 0]], color: solid("#a98b63"),
});

export const CORPO_ESTADO_FX: StateFx[] = [
  {
    id: "cansado", label: "Cansado", group: "corpo", tone: "#4bb4e6", icon: "drop", loop: true, duration: 2.55,
    nodes: [
      // The big drop sliding down the temple.
      {
        life: 2.4, every: 2.4, max: 1, spawn: { shape: "point", x: 0.46, y: -0.42 }, motion: { velocity: { y: 0.12 } },
        draw: { as: "sprite", shape: "drop", size: 0.42, stretch: 1.3 }, scale: [[0, 0.5], [0.2, 1], [1, 1]],
        alpha: [[0, 0.2], [0.1, 1], [0.85, 1], [1, 0.2]], color: solid("#6cc9f0"),
      },
      sweat(-1, 0),
      sweat(1, 0.28),
      // Long breaths out, from the mouth and down to the side.
      {
        life: 1.6, every: 0.55, delay: 0.1, max: 3, spawn: { shape: "point", x: -0.12, y: 0.42 },
        motion: { velocity: { x: [-0.62, -0.5], y: [0.16, 0.26] }, drag: 0.8 }, draw: { as: "sprite", shape: "smoke", size: 0.54 },
        scale: [[0, 0.35], [1, 1]], alpha: [[0, 0], [0.12, 1], [0.6, 0.8], [1, 0]], color: solid("#8298ad"),
      },
    ],
  },
  {
    id: "lento", label: "Lento", group: "corpo", tone: "#5f8a84", icon: "link", loop: true, duration: 3,
    nodes: [
      drag(0, 0, 0.17, 1, 1.5),
      drag(0, 0.42, 0.13, 0.45, 0.8),
      drag(0, 0.78, 0.09, 0.22, 0.6),
      drag(Math.PI, 0, 0.17, 1, 1.5),
      drag(Math.PI, 0.42, 0.13, 0.45, 0.8),
      drag(Math.PI, 0.78, 0.09, 0.22, 0.6),
      glass(0.4, Math.PI),
      glass(0.7, 0),
      cap(0.23),
      cap(0.87),
      // Sand falling grain by grain.
      {
        life: 0.9, every: 0.45, max: 2, spawn: { shape: "point", x: 0.56, y: 0.53 }, motion: { velocity: { y: 0.24 } },
        draw: { as: "sprite", shape: "dot", size: 0.09 }, alpha: [[0, 0], [0.15, 1], [0.85, 1], [1, 0]], color: solid("#d99a2b"),
      },
    ],
  },
  {
    id: "caido", label: "Caído", group: "corpo", tone: "#96744a", icon: "star", loop: true, duration: 2,
    nodes: [
      // The floor.
      {
        life: 30, every: 30, max: 1, layer: "back", spawn: { shape: "point", y: 0.77 }, draw: { as: "sprite", shape: "dot", size: 1.9, stretch: 0.09 },
        blend: "add", alpha: [[0, 0.85], [1, 0.85]], color: solid("#8a6b47"),
      },
      // A figure lying on it: body and head.
      {
        life: 30, every: 30, max: 1, spawn: { shape: "point", x: 0.14, y: 0.63 }, draw: { as: "sprite", shape: "dot", size: 0.8, stretch: 0.27 }, color: solid("#c79a5e"),
      },
      {
        life: 30, every: 30, max: 1, spawn: { shape: "point", x: -0.42, y: 0.6 }, draw: { as: "sprite", shape: "dot", size: 0.26 }, color: solid("#dcb57c"),
      },
      // Dust that keeps settling between impacts.
      {
        life: 1.8, every: 0.45, max: 4, spawn: { shape: "line", from: [-0.55, 0.68], to: [0.55, 0.68] },
        motion: { velocity: { x: [-0.08, 0.08], y: [-0.14, -0.06] } }, draw: { as: "sprite", shape: "smoke", size: [0.32, 0.44] },
        scale: [[0, 0.6], [1, 1.15]], alpha: [[0, 0], [0.25, 0.85], [1, 0]], color: solid("#a98b63"),
      },
      dust(-1),
      dust(1),
      // Impact lines bursting from the floor.
      {
        life: 0.7, every: 1.7, max: 6, burst: 6, spawn: { shape: "circle", radius: 0.42, y: 0.74, arc: [Math.PI + 0.12, TAU - 0.12], ordered: true },
        motion: { radial: 0.9, drag: 4 }, draw: { as: "sprite", shape: "spark", size: 0.2, stretch: 2 }, faceMotion: true,
        scale: [[0, 0.6], [0.3, 1], [1, 0.6]], alpha: [[0, 1], [0.55, 1], [1, 0]], color: solid("#c99a55"),
      },
      // Little stars knocked out of the fall.
      {
        life: 1.55, every: 1.7, max: 4, burst: 4, spawn: { shape: "line", from: [-0.3, 0.56], to: [0.3, 0.56] },
        motion: { velocity: { x: [-0.55, 0.55], y: [-0.75, -0.45] }, acceleration: { y: 0.85 } }, draw: { as: "sprite", shape: "star", size: [0.17, 0.23] },
        spin: [-4, 4], alpha: [[0, 1], [0.7, 1], [1, 0]], color: solid("#f0b323"),
      },
    ],
  },
  {
    id: "morrendo", label: "Morrendo", group: "corpo", tone: "#b8182e", icon: "drop", loop: true, duration: 3.7,
    nodes: [
      // Darkness closing in around the portrait.
      {
        life: 3.2, every: 1.6, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.7, width: 0.34 },
        scale: [[0, 1.08], [1, 0.9]], alpha: [[0, 0], [0.5, 0.45], [1, 0]], color: solid("#2a060c"),
      },
      pulse(0, 0.09, 1, 1.5),
      pulse(0.38, 0.045, 0.6, 1.3),
      // Life thread slipping away upwards and going pale.
      {
        life: 1.9, every: 0.8, max: 3, spawn: { shape: "point", x: 0.12, y: 0.45 },
        motion: { velocity: { x: [0.24, 0.4], y: [-0.7, -0.6] }, turbulence: { amount: 0.7, scale: 6, speed: 3 } },
        draw: { as: "trail", length: 0.65, width: 0.07 }, alpha: [[0, 0.9], [0.5, 0.65], [1, 0]], color: [[0, "#e0283f"], [1, "#a98a90"]],
      },
      lobe(-1),
      lobe(1),
    ],
  },
  {
    id: "morto", label: "Morto", group: "corpo", tone: "#7d828c", icon: "skull", loop: true, duration: 4,
    nodes: [
      // Grey veil that drains the colour of the portrait.
      {
        life: 30, every: 30, max: 1, spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.6 },
        alpha: [[0, 0.62], [1, 0.62]], color: solid("#3d4048"),
      },
      // Still, heavy smoke.
      {
        life: 5, every: 1, max: 5, layer: "back", spawn: { shape: "line", from: [-0.55, 0.45], to: [0.55, 0.45] },
        motion: { velocity: { x: [-0.02, 0.02], y: [-0.16, -0.1] } }, draw: { as: "sprite", shape: "smoke", size: [0.65, 0.85] },
        scale: [[0, 0.7], [1, 1.1]], alpha: [[0, 0], [0.3, 0.75], [0.7, 0.6], [1, 0]], color: solid("#747983"),
      },
      {
        life: 30, every: 30, max: 1, spawn: { shape: "point", y: 0.5 }, draw: { as: "sprite", shape: "skull", size: 0.84 },
        color: solid("#e4e0d4"),
      },
      // A single feather drifting down.
      {
        life: 4.8, every: 4.8, max: 1, spawn: { shape: "point", x: 0.62, y: -0.68 },
        motion: { velocity: { y: 0.24 }, turbulence: { amount: 0.22, scale: 2, speed: 1.6 } },
        draw: { as: "sprite", shape: "feather", size: 0.36, stretch: 1.25 }, rotation: 0.7, spin: 0.12,
        alpha: [[0, 0], [0.12, 1], [0.85, 1], [1, 0]], color: solid("#c3c8d2"),
      },
    ],
  },
];
