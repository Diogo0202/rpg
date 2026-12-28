import type { ColorCurve, StateFx } from "../types.ts";

const fire: ColorCurve = [[0, "#ffc52e"], [0.4, "#ff7a14"], [1, "#d12a0c"]];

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
];
