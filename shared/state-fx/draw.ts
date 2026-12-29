/** Canvas 2D renderer: every shape is procedural, tinted bitmaps are cached where the runtime allows. */
import { TRAIL_POINTS, fxParticles, type FxInstance, type FxParticle } from "./engine.ts";
import type { SpriteShape } from "./types.ts";

export type DrawContext = CanvasRenderingContext2D;
type Bitmap = HTMLCanvasElement | OffscreenCanvas;

const TAU = Math.PI * 2;
/** Room around the unit square so rims are not cut. */
const PAD = 1.15;
const bitmaps = new Map<string, Bitmap | null>();

const rgba = (color: string, alpha: number) =>
  `rgba(${parseInt(color.slice(1, 3), 16)},${parseInt(color.slice(3, 5), 16)},${parseInt(color.slice(5, 7), 16)},${alpha})`;
const shade = (color: string, to: 0 | 255, amount: number) =>
  "#" + [1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - amount) + to * amount).toString(16).padStart(2, "0")).join("");

function radial(ctx: DrawContext, color: string, x: number, y: number, radius: number, stops: readonly (readonly [number, number])[]) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, alpha] of stops) gradient.addColorStop(at, rgba(color, alpha));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

function polygon(ctx: DrawContext, points: readonly number[]) {
  ctx.moveTo(points[0], points[1]);
  for (let index = 2; index < points.length; index += 2) ctx.lineTo(points[index], points[index + 1]);
  ctx.closePath();
}

const STAR = Array.from({ length: 10 }, (_, index) => {
  const angle = -Math.PI / 2 + (index * Math.PI) / 5;
  const radius = index % 2 ? 0.46 : 1;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}).flat();

/** Paths of the solid shapes inside [-1, 1]; holes rely on the even-odd rule. */
const SOLID: Partial<Record<SpriteShape, (ctx: DrawContext) => void>> = {
  dot: (ctx) => ctx.arc(0, 0, 0.82, 0, TAU),
  spark: (ctx) => {
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(0.14, -0.14, 0.34, 0);
    ctx.quadraticCurveTo(0.14, 0.14, 0, 1);
    ctx.quadraticCurveTo(-0.14, 0.14, -0.34, 0);
    ctx.quadraticCurveTo(-0.14, -0.14, 0, -1);
  },
  drop: (ctx) => {
    ctx.moveTo(0, -1);
    ctx.bezierCurveTo(0.16, -0.55, 0.68, -0.1, 0.68, 0.32);
    ctx.arc(0, 0.32, 0.68, 0, Math.PI);
    ctx.bezierCurveTo(-0.68, -0.1, -0.16, -0.55, 0, -1);
  },
  star: (ctx) => polygon(ctx, STAR),
  shard: (ctx) => polygon(ctx, [0.05, -1, 0.46, -0.32, 0.3, 0.68, -0.08, 1, -0.44, 0.34, -0.34, -0.48]),
  bolt: (ctx) => polygon(ctx, [0.2, -1, -0.55, 0.14, -0.08, 0.14, -0.3, 1, 0.58, -0.22, 0.08, -0.22, 0.52, -1]),
  petal: (ctx) => {
    ctx.moveTo(0, -1);
    ctx.bezierCurveTo(0.85, -0.45, 0.65, 0.55, 0, 1);
    ctx.bezierCurveTo(-0.65, 0.55, -0.85, -0.45, 0, -1);
  },
  skull: (ctx) => {
    ctx.moveTo(-0.46, 0.5);
    ctx.bezierCurveTo(-1.18, 0.14, -0.95, -0.95, 0, -0.95);
    ctx.bezierCurveTo(0.95, -0.95, 1.18, 0.14, 0.46, 0.5);
    polygon(ctx, [0.46, 0.5, 0.42, 0.94, 0.22, 0.94, 0.17, 0.72, 0.1, 0.94, -0.1, 0.94, -0.17, 0.72, -0.22, 0.94, -0.42, 0.94, -0.46, 0.5]);
    for (const x of [-0.37, 0.37]) {
      ctx.moveTo(x + 0.25, 0);
      ctx.ellipse(x, 0, 0.25, 0.27, 0, 0, TAU);
    }
    polygon(ctx, [0, 0.24, 0.13, 0.48, -0.13, 0.48]);
  },
  eye: (ctx) => {
    ctx.moveTo(-1, 0);
    ctx.quadraticCurveTo(0, -1.08, 1, 0);
    ctx.quadraticCurveTo(0, 1.08, -1, 0);
    ctx.moveTo(0.44, 0);
    ctx.arc(0, 0, 0.44, 0, TAU);
    ctx.moveTo(0.22, 0);
    ctx.arc(0, 0, 0.22, 0, TAU);
  },
  link: (ctx) => {
    ctx.moveTo(-0.55, -0.45);
    ctx.arc(0, -0.45, 0.55, Math.PI, 0);
    ctx.lineTo(0.55, 0.45);
    ctx.arc(0, 0.45, 0.55, 0, Math.PI);
    ctx.closePath();
    ctx.moveTo(-0.23, -0.42);
    ctx.arc(0, -0.42, 0.23, Math.PI, 0);
    ctx.lineTo(0.23, 0.42);
    ctx.arc(0, 0.42, 0.23, 0, Math.PI);
    ctx.closePath();
  },
  feather: (ctx) => {
    ctx.moveTo(0.3, -1);
    ctx.bezierCurveTo(0.72, -0.6, 0.6, -0.15, 0.3, 0.02);
    ctx.lineTo(0.5, 0.06);
    ctx.bezierCurveTo(0.38, 0.42, 0.16, 0.6, -0.04, 0.66);
    ctx.lineTo(-0.14, 1);
    ctx.lineTo(-0.28, 0.96);
    ctx.lineTo(-0.18, 0.62);
    ctx.bezierCurveTo(-0.66, 0.1, -0.42, -0.66, 0.3, -1);
  },
  zzz: (ctx) => polygon(ctx, [-0.75, -0.85, 0.75, -0.85, 0.75, -0.52, -0.2, 0.52, 0.75, 0.52, 0.75, 0.85, -0.75, 0.85, -0.75, 0.52, 0.2, -0.52, -0.75, -0.52]),
  cross: (ctx) => polygon(ctx, [-0.32, -0.95, 0.32, -0.95, 0.32, -0.32, 0.95, -0.32, 0.95, 0.32, 0.32, 0.32, 0.32, 0.95, -0.32, 0.95, -0.32, 0.32, -0.95, 0.32, -0.95, -0.32, -0.32, -0.32]),
  arrow: (ctx) => polygon(ctx, [0, -1, 0.82, -0.08, 0.32, -0.08, 0.32, 0.95, -0.32, 0.95, -0.32, -0.08, -0.82, -0.08]),
};

/**
 * Paints one shape with radius 1 at the origin. Lit (additive) sprites stay flat; the others get
 * a dark rim, which keeps light colours readable on light themes.
 */
function paintShape(ctx: DrawContext, shape: SpriteShape, color: string, lit: boolean) {
  if (shape === "glow") return radial(ctx, color, 0, 0, 1, [[0, 0.95], [0.35, 0.6], [0.7, 0.18], [1, 0]]);
  if (shape === "smoke") {
    for (const [x, y, r] of [[-0.3, 0.12, 0.62], [0.28, 0.18, 0.58], [0.04, -0.24, 0.66], [0, 0.1, 0.8]]) radial(ctx, color, x, y, r, [[0, 0.55], [0.6, 0.32], [1, 0]]);
    return;
  }
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (shape === "bubble") {
    radial(ctx, color, 0, 0, 0.9, [[0, 0.08], [0.75, 0.2], [1, 0.45]]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.17;
    ctx.beginPath();
    ctx.arc(0, 0, 0.86, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = shade(color, 255, 0.75);
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, 0.55, Math.PI * 1.08, Math.PI * 1.46);
    ctx.stroke();
    return;
  }
  if (shape === "rune") {
    const glyph = () => {
      ctx.beginPath();
      ctx.moveTo(0.42, -0.62);
      ctx.lineTo(0, -0.95);
      ctx.lineTo(0, 0.95);
      polygon(ctx, [0, -0.45, 0.58, 0.08, 0, 0.6, -0.58, 0.08]);
      ctx.stroke();
    };
    if (!lit) {
      ctx.strokeStyle = shade(color, 0, 0.55);
      ctx.lineWidth = 0.4;
      glyph();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.22;
    glyph();
    return;
  }
  const path = SOLID[shape]!;
  ctx.beginPath();
  path(ctx);
  if (!lit) {
    ctx.strokeStyle = shade(color, 0, 0.55);
    ctx.lineWidth = 0.18;
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fill("evenodd");
  if (lit) return;
  if (shape === "drop" || shape === "dot") {
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.ellipse(-0.28, shape === "drop" ? 0.18 : -0.28, 0.13, 0.22, 0.6, 0, TAU);
    ctx.fill();
  } else if (shape === "shard") {
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    polygon(ctx, [0.05, -1, -0.34, -0.48, -0.44, 0.34, -0.08, 1]);
    ctx.fill();
  } else if (shape === "eye") {
    ctx.fillStyle = shade(color, 0, 0.7);
    ctx.beginPath();
    ctx.arc(0, 0, 0.22, 0, TAU);
    ctx.fill();
  } else if (shape === "feather") {
    ctx.strokeStyle = shade(color, 0, 0.4);
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(0.28, -0.85);
    ctx.quadraticCurveTo(-0.14, 0, -0.2, 0.95);
    ctx.stroke();
  }
}

function createBitmap(side: number): Bitmap | null {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(side, side);
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  return canvas;
}

function sprite(shape: SpriteShape, color: string, lit: boolean, pixels: number): Bitmap | null {
  const side = pixels <= 24 ? 32 : pixels <= 56 ? 64 : pixels <= 112 ? 128 : 256;
  const key = `${shape}|${color}|${lit ? 1 : 0}|${side}`;
  let bitmap = bitmaps.get(key);
  if (bitmap !== undefined) return bitmap;
  bitmap = createBitmap(side);
  const context = bitmap?.getContext("2d") as DrawContext | null | undefined;
  if (context) {
    context.translate(side / 2, side / 2);
    context.scale(side / 2 / PAD, side / 2 / PAD);
    paintShape(context, shape, color, lit);
  } else bitmap = null;
  if (bitmaps.size >= 600) bitmaps.clear();
  bitmaps.set(key, bitmap);
  return bitmap;
}

/** Static icon filling a size × size square at the current origin. */
export function drawIcon(ctx: DrawContext | null | undefined, shape: SpriteShape, color: string, size: number): void {
  if (!ctx) return;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 2 / PAD, size / 2 / PAD);
  paintShape(ctx, shape, color, false);
  ctx.restore();
}

/**
 * Draws one layer into the size × size CSS-pixel square at the origin. It applies pixelRatio
 * itself, so give it an unscaled context over a size*pixelRatio canvas; the caller clears it.
 */
export function drawFx(ctx: DrawContext | null | undefined, instance: FxInstance, layer: "back" | "front", { size, pixelRatio = 1 }: { size: number; pixelRatio?: number }): void {
  if (!ctx) return;
  const unit = size / 2;
  ctx.save();
  ctx.scale(pixelRatio, pixelRatio);
  ctx.translate(unit, unit);
  for (const particle of fxParticles(instance, layer)) {
    if (particle.alpha <= 0.01 || particle.size <= 0) continue;
    paint(ctx, particle, unit, pixelRatio, 1, particle.alpha);
    // Additive alone vanishes on light backgrounds: keep the normal pass as base and add a smaller hot core.
    if (particle.node.blend === "add") {
      ctx.globalCompositeOperation = "lighter";
      paint(ctx, particle, unit, pixelRatio, 0.6, particle.alpha * 0.5);
      ctx.globalCompositeOperation = "source-over";
    }
  }
  ctx.restore();
}

function paint(ctx: DrawContext, particle: FxParticle, unit: number, pixelRatio: number, core: number, alpha: number) {
  const { draw } = particle.node;
  ctx.globalAlpha = alpha;
  if (draw.as === "trail") return trail(ctx, particle, unit, core);
  if (draw.as === "ring") {
    ctx.strokeStyle = particle.color;
    ctx.lineWidth = Math.max(0.75, draw.width * unit * core);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(particle.x * unit, particle.y * unit, particle.size * unit, particle.rotation, particle.rotation + (draw.sweep ?? TAU));
    ctx.stroke();
    return;
  }
  const lit = particle.node.blend === "add";
  const radius = (particle.size * unit * core) / 2;
  const stretch = draw.stretch ?? 1;
  const bitmap = sprite(draw.shape, particle.color, lit, radius * 2 * pixelRatio * Math.max(1, stretch));
  ctx.save();
  ctx.translate(particle.x * unit, particle.y * unit);
  if (particle.rotation) ctx.rotate(particle.rotation);
  if (bitmap) ctx.drawImage(bitmap, -radius * PAD, -radius * PAD * stretch, radius * 2 * PAD, radius * 2 * PAD * stretch);
  else {
    ctx.scale(radius, radius * stretch);
    paintShape(ctx, draw.shape, particle.color, lit);
  }
  ctx.restore();
}

const sides = new Float32Array(TRAIL_POINTS * 4);

/** One filled ribbon that narrows to a point, so translucent tails have no beads at the joints. */
function trail(ctx: DrawContext, particle: FxParticle, unit: number, core: number) {
  const { trail: points, trailCount: count, node } = particle;
  if (node.draw.as !== "trail" || count < 2) return;
  let used = 1;
  let travelled = 0;
  while (used < count && travelled < node.draw.length) {
    travelled += Math.hypot(points[used * 2] - points[used * 2 - 2], points[used * 2 + 1] - points[used * 2 - 1]);
    used++;
  }
  for (let index = 0; index < used; index++) {
    const before = Math.max(0, index - 1) * 2;
    const after = Math.min(used - 1, index + 1) * 2;
    const dx = points[after] - points[before];
    const dy = points[after + 1] - points[before + 1];
    const half = (particle.size * core * (1 - index / used)) / 2 / (Math.hypot(dx, dy) || 1);
    sides[index * 4] = (points[index * 2] - dy * half) * unit;
    sides[index * 4 + 1] = (points[index * 2 + 1] + dx * half) * unit;
    sides[index * 4 + 2] = (points[index * 2] + dy * half) * unit;
    sides[index * 4 + 3] = (points[index * 2 + 1] - dx * half) * unit;
  }
  ctx.fillStyle = particle.color;
  ctx.beginPath();
  ctx.moveTo(sides[0], sides[1]);
  for (let index = 1; index < used; index++) ctx.lineTo(sides[index * 4], sides[index * 4 + 1]);
  for (let index = used - 1; index >= 0; index--) ctx.lineTo(sides[index * 4 + 2], sides[index * 4 + 3]);
  ctx.closePath();
  ctx.fill();
}
