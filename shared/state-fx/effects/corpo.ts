import type { FxNode, StateFx } from "../types.ts";

export const CORPO_FX: StateFx[] = [
  {
    id: "sangrando", label: "Sangrando", group: "corpo", tone: "#c81e32", icon: "drop", loop: true, duration: 2.6,
    nodes: [
      // Faint red breathing behind the portrait.
      {
        life: 1.8, every: 0.9, max: 2, layer: "back", spawn: { shape: "point", y: 0.1 }, draw: { as: "sprite", shape: "glow", size: 1.75 },
        alpha: [[0, 0], [0.5, 0.45], [1, 0]], color: [[0, "#b0142a"]],
      },
      // Fresh cut every few seconds.
      {
        life: 1.3, every: 2.6, delay: 0.1, max: 1, spawn: { shape: "point", x: -0.1, y: -0.02 }, draw: { as: "sprite", shape: "spark", size: 0.3, stretch: 3 },
        rotation: 1.05, scale: [[0, 0.3], [0.12, 1], [1, 0.9]], alpha: [[0, 0], [0.08, 1], [0.6, 0.9], [1, 0]], color: [[0, "#ff5263"], [0.2, "#c81e32"], [1, "#8c0d1e"]],
      },
      // Drops that swell on the wound and then fall.
      {
        life: 1, every: 0.24, max: 5, spawn: { shape: "line", from: [-0.46, -0.08], to: [0.46, 0.22] },
        motion: { velocity: { y: [0.02, 0.1] }, acceleration: { y: 1.25 } }, draw: { as: "sprite", shape: "drop", size: [0.2, 0.3], stretch: 1.25 },
        scale: [[0, 0.25], [0.3, 1], [1, 0.95]], alpha: [[0, 0], [0.12, 1], [0.85, 1], [1, 0]], color: [[0, "#d9243a"], [1, "#a80f24"]],
      },
      // Splashes at the floor.
      {
        life: [0.4, 0.55], every: 0.55, delay: 0.7, max: 8, burst: 4, spawn: { shape: "line", from: [-0.3, 0.86], to: [0.3, 0.86] },
        motion: { velocity: { x: [-0.55, 0.55], y: [-0.75, -0.3] }, acceleration: { y: 2.6 } }, draw: { as: "sprite", shape: "dot", size: [0.07, 0.12] },
        alpha: [[0, 1], [0.7, 1], [1, 0]], color: [[0, "#c81e32"]],
      },
    ],
  },
  {
    id: "envenenado", label: "Envenenado", group: "corpo", tone: "#4fae1f", icon: "bubble", loop: true, duration: 2.8,
    nodes: [
      {
        life: 2, every: 1, max: 2, layer: "back", spawn: { shape: "point", y: 0.12 }, draw: { as: "sprite", shape: "glow", size: 1.75 },
        alpha: [[0, 0], [0.5, 0.7], [1, 0]], color: [[0, "#4fae1f"]],
      },
      // Bubbles boil up both sides of the portrait and swell before popping.
      {
        life: [1.4, 1.8], every: 0.2, max: 9, spawn: { shape: "line", from: [-0.68, 0.6], to: [0.68, 0.6] },
        motion: { velocity: { y: [-0.75, -0.5] }, turbulence: { amount: 0.18, scale: 7, speed: 2 } },
        draw: { as: "sprite", shape: "bubble", size: [0.18, 0.36] },
        scale: [[0, 0.35], [0.8, 1], [0.92, 1.3], [1, 1.5]], alpha: [[0, 0], [0.12, 1], [0.85, 1], [1, 0]], color: [[0, "#5fbf22"], [1, "#8ad62a"]],
      },
      // A fat drop of venom gathers under the chin and falls.
      {
        life: 1.3, every: 1.4, delay: 0.1, max: 1, spawn: { shape: "point", x: 0.02, y: 0.36 },
        motion: { acceleration: { y: 0.6 } }, draw: { as: "sprite", shape: "drop", size: 0.34, stretch: 1.3 },
        scale: [[0, 0.3], [0.5, 1], [1, 1]], alpha: [[0, 0], [0.1, 1], [0.85, 1], [1, 0]], color: [[0, "#56b81c"], [1, "#3c8c12"]],
      },
    ],
  },
  {
    id: "doente", label: "Doente", group: "corpo", tone: "#a8950f", icon: "smoke", loop: true, duration: 3,
    nodes: [
      // Stale miasma hanging around the body.
      {
        life: [2.2, 2.8], every: 0.34, max: 8, layer: "back", spawn: { shape: "circle", radius: [0.42, 0.6], y: 0.12, arc: [-0.6, 3.74] },
        motion: { velocity: { y: [-0.14, -0.04] }, orbit: [0.15, 0.4] }, draw: { as: "sprite", shape: "smoke", size: [0.55, 0.75] },
        scale: [[0, 0.5], [1, 1.1]], alpha: [[0, 0], [0.3, 0.95], [0.7, 0.8], [1, 0]], color: [[0, "#b9a514"], [1, "#857a12"]], spin: [-0.5, 0.5],
      },
      // Three wavy fever lines rising off the head.
      ...([[-0.44, 0], [0, 0.35], [0.44, 0.7]] as const).map(([x, delay]) => ({
        life: 1.15, every: 0.7, delay, max: 2, spawn: { shape: "point", x, y: -0.26 },
        motion: { velocity: { y: -0.55 }, turbulence: { amount: 0.55, scale: 16, speed: 1.2 } },
        draw: { as: "trail", length: 0.5, width: 0.07 },
        alpha: [[0, 0], [0.2, 1], [0.75, 0.9], [1, 0]], color: [[0, "#a9b01a"], [1, "#8a8f1c"]],
      }) satisfies FxNode),
      // Cold sweat running down the temples.
      {
        life: 1.4, every: 0.9, max: 2, spawn: { shape: "line", from: [0.36, -0.2], to: [0.5, -0.1] },
        motion: { velocity: { y: 0.08 }, acceleration: { y: 0.45 } }, draw: { as: "sprite", shape: "drop", size: 0.2, stretch: 1.2 },
        scale: [[0, 0.3], [0.3, 1], [1, 1]], alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]], color: [[0, "#9fd4e8"]],
      },
    ],
  },
  {
    id: "ferido", label: "Ferido", group: "corpo", tone: "#b4452a", icon: "shard", loop: true, duration: 1.6,
    nodes: [
      // Three claw marks ripped one after the other.
      ...([[-0.27, -0.2, 0.1], [0, 0, 0.24], [0.27, 0.2, 0.38]] as const).map(([x, y, delay]) => ({
        life: 2.3, every: 2.4, delay, max: 1, spawn: { shape: "point", x, y }, draw: { as: "sprite", shape: "spark", size: 0.27, stretch: 5.4 },
        rotation: 0.64, scale: [[0, 0.2], [0.07, 1.12], [0.14, 1], [1, 0.96]], alpha: [[0, 0], [0.03, 1], [0.88, 1], [1, 0]],
        color: [[0, "#ffe0c8"], [0.1, "#d6402c"], [1, "#8a1c14"]],
      }) satisfies FxNode),
      // Splinters thrown off the rim when the claws land.
      {
        life: [0.9, 1.3], every: 2.4, delay: 0.42, max: 7, burst: 7, spawn: { shape: "circle", radius: 0.58, ordered: true },
        motion: { radial: 0.34, drag: 2.2 }, draw: { as: "sprite", shape: "shard", size: [0.12, 0.17], stretch: 1.4 }, faceMotion: true,
        alpha: [[0, 1], [0.7, 1], [1, 0]], color: [[0, "#e8794a"], [1, "#8a3a22"]],
      },
      {
        life: 0.9, every: 0.8, delay: 0.5, max: 2, spawn: { shape: "line", from: [-0.3, 0.3], to: [0.3, 0.4] },
        motion: { acceleration: { y: 1.1 } }, draw: { as: "sprite", shape: "drop", size: 0.16, stretch: 1.2 },
        alpha: [[0, 0], [0.2, 1], [0.8, 1], [1, 0]], color: [[0, "#b8241c"]],
      },
    ],
  },
  {
    id: "debilitado", label: "Debilitado", group: "corpo", tone: "#8676a8", icon: "drop", loop: true, duration: 2.6,
    nodes: [
      // Grey pall that sinks.
      {
        life: 2.4, every: 0.8, max: 3, layer: "back", spawn: { shape: "point", y: -0.1 }, motion: { velocity: { y: 0.14 } },
        draw: { as: "sprite", shape: "glow", size: 1.5 }, alpha: [[0, 0], [0.45, 0.6], [1, 0]], color: [[0, "#776a92"]],
      },
      // Heavy arrows sliding down both flanks.
      ...([[-0.7, 0.1], [0.7, 0.75]] as const).map(([x, delay]) => ({
        life: 1.9, every: 1.3, delay, max: 2, spawn: { shape: "point", x, y: -0.4 },
        motion: { velocity: { y: 0.42 } }, draw: { as: "sprite", shape: "arrow", size: 0.46, stretch: 1.15 },
        rotation: Math.PI, scale: [[0, 0.8], [0.2, 1], [1, 0.75]], alpha: [[0, 0], [0.15, 1], [0.7, 0.85], [1, 0]],
        color: [[0, "#9c86c8"], [1, "#77728a"]],
      }) satisfies FxNode),
      // Strength draining out of the bottom.
      {
        life: [0.8, 1.2], every: 0.16, max: 8, spawn: { shape: "line", from: [-0.38, 0.38], to: [0.38, 0.38] },
        motion: { velocity: { y: [0.1, 0.25] }, acceleration: { y: 0.5 } }, draw: { as: "trail", length: 0.24, width: 0.08 },
        alpha: [[0, 0], [0.2, 0.95], [1, 0]], color: [[0, "#a08cc4"], [1, "#6e6880"]],
      },
    ],
  },
  {
    id: "curado", label: "Curado", group: "corpo", tone: "#14b47a", icon: "cross", loop: false, duration: 2.2,
    nodes: [
      {
        life: 2, every: 9, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 2 },
        alpha: [[0, 0], [0.15, 1], [0.6, 0.6], [1, 0]], color: [[0, "#5ff0b0"], [1, "#14b47a"]],
      },
      // One ring of light opening outwards.
      {
        life: 1.3, every: 9, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.94, width: 0.09 },
        scale: [[0, 0.25], [0.5, 0.85], [1, 1]], alpha: [[0, 0], [0.1, 1], [0.7, 0.8], [1, 0]], color: [[0, "#eafff5"], [0.3, "#3fd99a"], [1, "#14b47a"]],
      },
      // Crosses float up.
      {
        life: [1.2, 1.5], every: 0.22, max: 9, burst: 3, spawn: { shape: "line", from: [-0.66, 0.55], to: [0.66, 0.55] },
        motion: { velocity: { y: [-0.95, -0.65] }, drag: 0.4 }, draw: { as: "sprite", shape: "cross", size: [0.2, 0.34] },
        scale: [[0, 0.3], [0.2, 1.15], [0.35, 1], [1, 0.8]], alpha: [[0, 0], [0.1, 1], [0.75, 1], [1, 0]], color: [[0, "#2fd08c"], [1, "#14a86c"]],
      },
      {
        life: [0.45, 0.7], every: 0.1, max: 9, spawn: { shape: "circle", radius: [0.5, 0.82] }, draw: { as: "sprite", shape: "spark", size: [0.16, 0.3] },
        scale: [[0, 0.2], [0.4, 1], [1, 0.1]], alpha: [[0, 0], [0.2, 1], [1, 0]], color: [[0, "#fff6b0"], [1, "#e8b923"]],
      },
    ],
  },
];
