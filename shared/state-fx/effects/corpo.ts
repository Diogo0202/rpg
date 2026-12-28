import type { StateFx } from "../types.ts";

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
];
