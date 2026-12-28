import type { FxNode, StateFx } from "../types.ts";

// Three stars and their tails share spawn and orbit, so they stay together; 8 s = four full turns.
const circling = { life: 8, every: 8, max: 3, burst: 3, motion: { orbit: Math.PI } } as const;
const halo: FxNode["spawn"] = { shape: "circle", radius: 0.7, ordered: true };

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
];
