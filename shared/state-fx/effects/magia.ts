import type { ColorCurve, StateFx } from "../types.ts";

const ward: ColorCurve = [[0, "#2b8fe0"]];

export const MAGIA_FX: StateFx[] = [
  {
    id: "protegido", label: "Protegido", group: "magia", tone: "#2b8fe0", icon: "shard", loop: true, duration: 3,
    nodes: [
      {
        life: 3, every: 1.5, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 2 },
        alpha: [[0, 0], [0.5, 0.4], [1, 0]], color: ward,
      },
      // The barrier itself: a steady circle.
      {
        life: 30, every: 30, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.84, width: 0.055 }, alpha: [[0, 0.85], [1, 0.85]], color: ward,
      },
      // Two bright arcs sliding over it.
      {
        life: 30, every: 30, max: 2, burst: 2, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.84, width: 0.13, sweep: 0.85 },
        rotation: [0, 0.3], spin: 1.7, blend: "add", color: [[0, "#55c4ff"]],
      },
      // Six facets holding the dome.
      {
        life: 12, every: 12, max: 6, burst: 6, spawn: { shape: "circle", radius: 0.84, ordered: true }, motion: { orbit: -Math.PI / 6 },
        draw: { as: "sprite", shape: "shard", size: 0.24 }, color: [[0, "#8fd4ff"]],
      },
      // Something hits the barrier now and then.
      {
        life: 0.7, every: 1.5, delay: 0.95, max: 1, spawn: { shape: "point" }, draw: { as: "ring", radius: 0.84, width: 0.07 },
        scale: [[0, 1], [1, 1.16]], alpha: [[0, 0.9], [1, 0]], color: [[0, "#6fd0ff"]],
      },
    ],
  },
];
