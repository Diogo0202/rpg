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
  {
    id: "amaldicoado", label: "Amaldiçoado", group: "magia", tone: "#8a2bc4", icon: "rune", loop: true, duration: 4,
    nodes: [
      // Dark halo with black smoke leaking out of it.
      {
        life: 4, every: 2, max: 2, layer: "back", spawn: { shape: "point" }, draw: { as: "sprite", shape: "glow", size: 1.95 },
        alpha: [[0, 0], [0.5, 0.85], [1, 0]], color: [[0, "#5b1591"]],
      },
      {
        life: [1.6, 2.2], every: 0.2, max: 10, layer: "back", spawn: { shape: "circle", radius: 0.55, arc: [-0.3, Math.PI + 0.3] },
        motion: { velocity: { y: [-0.45, -0.25] }, turbulence: { amount: 0.25, scale: 4, speed: 2 } }, draw: { as: "sprite", shape: "smoke", size: [0.36, 0.56] },
        scale: [[0, 0.6], [1, 1.3]], alpha: [[0, 0], [0.25, 0.9], [1, 0]], color: [[0, "#17081f"]],
      },
      // Runes circling slowly.
      {
        life: 60, every: 60, max: 5, burst: 5, spawn: { shape: "circle", radius: 0.74, ordered: true }, motion: { orbit: 0.45 },
        draw: { as: "sprite", shape: "rune", size: 0.4 }, color: [[0, "#b04cf0"]],
      },
      // The skull that shows now and then.
      {
        life: 1.3, every: 2.6, delay: 0.9, max: 1, spawn: { shape: "point", y: -0.6 }, draw: { as: "sprite", shape: "skull", size: 0.6 },
        scale: [[0, 0.6], [0.2, 1.1], [0.35, 1], [1, 1.05]], alpha: [[0, 0], [0.15, 1], [0.65, 0.95], [1, 0]], color: [[0, "#d9a8ff"]],
      },
    ],
  },
  {
    id: "abencoado", label: "Abençoado", group: "magia", tone: "#e6b93c", icon: "feather", loop: true, duration: 4,
    nodes: [
      // Light falling from above.
      {
        life: 2.4, every: 0.3, max: 8, layer: "back", spawn: { shape: "circle", radius: 0.7, arc: [Math.PI * 0.9, Math.PI * 2.1], ordered: true },
        motion: { radial: 0.04 }, faceMotion: true, draw: { as: "sprite", shape: "spark", size: 0.3, stretch: 2 },
        alpha: [[0, 0], [0.5, 0.9], [1, 0]], color: [[0, "#efb514"]],
      },
      // The halo above the head.
      {
        life: 40, every: 40, max: 1, spawn: { shape: "point", y: -0.68 }, draw: { as: "sprite", shape: "link", size: 0.54, stretch: 1.9 },
        rotation: Math.PI / 2, color: [[0, "#ffd23a"]],
      },
      // Feathers swaying down on both sides.
      {
        life: 3.6, every: 0.9, max: 4, spawn: { shape: "line", from: [-0.7, -0.45], to: [-0.6, -0.45] },
        motion: { velocity: { y: [0.27, 0.34] }, turbulence: { amount: 0.12, scale: 3, speed: 2 } }, draw: { as: "sprite", shape: "feather", size: 0.32 },
        rotation: [-0.9, -0.5], spin: [0.1, 0.25], alpha: [[0, 0], [0.12, 1], [0.8, 1], [1, 0]], color: [[0, "#fff3cf"]],
      },
      {
        life: 3.6, every: 0.9, delay: 0.45, max: 4, spawn: { shape: "line", from: [0.6, -0.45], to: [0.7, -0.45] },
        motion: { velocity: { y: [0.27, 0.34] }, turbulence: { amount: 0.12, scale: 3, speed: 2 } }, draw: { as: "sprite", shape: "feather", size: 0.32 },
        rotation: [0.5, 0.9], spin: [-0.25, -0.1], alpha: [[0, 0], [0.12, 1], [0.8, 1], [1, 0]], color: [[0, "#fff3cf"]],
      },
    ],
  },
  {
    id: "invisivel", label: "Invisível", group: "magia", tone: "#35aebc", icon: "dot", loop: true, duration: 3,
    nodes: [
      // Dashed outline: whole on the left and below, shimmering.
      {
        life: 2.2, every: 0.13, max: 17, spawn: { shape: "circle", radius: 0.66, arc: [0.35, Math.PI * 1.55], ordered: true }, motion: { orbit: 0.001 },
        faceMotion: true, draw: { as: "sprite", shape: "dot", size: 0.1, stretch: 2.3 },
        alpha: [[0, 0.35], [0.25, 1], [0.5, 0.55], [0.75, 1], [1, 0.35]], color: [[0, "#5fd3dc"], [0.5, "#b5f3f5"], [1, "#5fd3dc"]],
      },
      // The rest of it breaks into dots and drifts away.
      {
        life: [0.9, 1.4], every: 0.09, max: 14, spawn: { shape: "circle", radius: 0.66, arc: [-Math.PI * 0.45, 0.35] },
        motion: { radial: [0.08, 0.24], velocity: { y: [-0.12, 0] } }, draw: { as: "sprite", shape: "dot", size: [0.07, 0.13] },
        scale: [[0, 1], [1, 0.25]], alpha: [[0, 1], [0.6, 0.8], [1, 0]], color: [[0, "#6fdbe3"]],
      },
      // Bent light sweeping across.
      {
        life: 1.5, every: 1, max: 2, spawn: { shape: "point", x: -0.95 }, motion: { velocity: { x: 0.8 } },
        draw: { as: "ring", radius: 0.7, width: 0.045, sweep: 1.5 }, rotation: -0.75, alpha: [[0, 0], [0.3, 0.75], [0.7, 0.75], [1, 0]], color: [[0, "#8fe6ee"]],
      },
    ],
  },
  {
    id: "fortalecido", label: "Fortalecido", group: "magia", tone: "#ee8c00", icon: "arrow", loop: true, duration: 3,
    nodes: [
      // Columns of energy shooting up around the portrait.
      {
        life: 0.8, every: 0.09, max: 9, layer: "back", spawn: { shape: "line", from: [-0.6, 0.5], to: [0.6, 0.5] },
        motion: { velocity: { y: [-1.6, -1.2] } }, draw: { as: "trail", length: 0.6, width: 0.1 },
        alpha: [[0, 0], [0.25, 0.9], [1, 0]], color: [[0, "#ffb000"], [1, "#f07800"]],
      },
      // The ring that pumps outwards.
      {
        life: 0.75, every: 0.75, delay: 0.45, max: 1, layer: "back", spawn: { shape: "point" }, draw: { as: "ring", radius: 0.58, width: 0.12 },
        scale: [[0, 1], [0.5, 1.45], [1, 1.62]], alpha: [[0, 1], [0.5, 0.75], [1, 0]], color: [[0, "#f59a00"]],
      },
      // Big arrows, one on each side.
      {
        life: 1.5, every: 0.75, max: 2, spawn: { shape: "point", x: -0.7, y: 0.45 }, motion: { velocity: { y: -0.6 } },
        draw: { as: "sprite", shape: "arrow", size: 0.54 }, scale: [[0, 0.6], [0.2, 1], [1, 1]], alpha: [[0, 0], [0.15, 1], [0.7, 1], [1, 0]], color: [[0, "#ffa51a"]],
      },
      {
        life: 1.5, every: 0.75, delay: 0.375, max: 2, spawn: { shape: "point", x: 0.7, y: 0.45 }, motion: { velocity: { y: -0.6 } },
        draw: { as: "sprite", shape: "arrow", size: 0.54 }, scale: [[0, 0.6], [0.2, 1], [1, 1]], alpha: [[0, 0], [0.15, 1], [0.7, 1], [1, 0]], color: [[0, "#ffa51a"]],
      },
    ],
  },
];
