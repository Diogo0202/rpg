/** Pure particle engine for state effects: no DOM, deterministic for a seed and a sequence of dt. */
import { seededRandom } from "../dice3d/random.ts";
import type { ColorCurve, Curve, FxNode, Range, StateFx } from "./types.ts";

export const MAX_PARTICLES = 60;
export const MAX_DT = 0.05;
const TAU = Math.PI * 2;
const COLOR_STEPS = 32;
export const TRAIL_POINTS = 16;

export type FxParticle = {
  node: FxNode;
  x: number;
  y: number;
  age: number;
  life: number;
  /** Ready to draw: sprite width, ring radius or trail width, in space units. */
  size: number;
  rotation: number;
  alpha: number;
  color: string;
  /** Trail history as x,y pairs, newest first; `trailCount` pairs are valid. */
  trail: Float32Array;
  trailCount: number;
  vx: number;
  vy: number;
  size0: number;
  rotation0: number;
  spin: number;
  orbit: number;
  phase: number;
  order: number;
  alive: boolean;
  generation: number;
  emitter: Emitter | null;
  emitterGeneration: number;
  parent: FxParticle | null;
  children: Emitter[];
};

type Compiled = { node: FxNode; order: number; children: Compiled[] };
type Emitter = { source: Compiled; next: number; live: number; spawned: number };
export type FxInstance = {
  fx: StateFx;
  time: number;
  random: () => number;
  emitters: Emitter[];
  live: FxParticle[];
  free: FxParticle[];
  nodeCount: number;
  back: FxParticle[];
  front: FxParticle[];
};

export function curveAt(curve: Curve | undefined, at: number, fallback = 1): number {
  if (!curve?.length) return fallback;
  if (at <= curve[0][0]) return curve[0][1];
  for (let index = 1; index < curve.length; index++) {
    const [end, value] = curve[index];
    if (at <= end) {
      const [start, from] = curve[index - 1];
      return end > start ? from + (value - from) * ((at - start) / (end - start)) : value;
    }
  }
  return curve[curve.length - 1][1];
}

const tables = new WeakMap<ColorCurve, string[]>();
const channel = (color: string, index: number) => parseInt(color.slice(1 + index * 2, 3 + index * 2), 16);

/** Colour along the life, quantised so no string is built per frame and tinted bitmaps stay few. */
export function colorAt(curve: ColorCurve, at: number): string {
  let table = tables.get(curve);
  if (!table) {
    table = Array.from({ length: COLOR_STEPS + 1 }, (_, step) => {
      const position = step / COLOR_STEPS;
      let next = curve.findIndex(([key]) => key >= position);
      if (next === 0) return curve[0][1];
      if (next < 0) return curve[curve.length - 1][1];
      const [start, from] = curve[next - 1];
      const [end, to] = curve[next];
      const mix = end > start ? (position - start) / (end - start) : 1;
      return "#" + [0, 1, 2].map((index) => Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * mix).toString(16).padStart(2, "0")).join("");
    });
    tables.set(curve, table);
  }
  return table[Math.round(Math.min(1, Math.max(0, at)) * COLOR_STEPS)];
}

const pick = (range: Range | undefined, random: () => number, fallback = 0) =>
  range === undefined ? fallback : typeof range === "number" ? range : range[0] + (range[1] - range[0]) * random();

export function createFx(fx: StateFx, seed: number): FxInstance {
  let order = 0;
  const compile = (node: FxNode): Compiled => ({ node, order: order++, children: (node.children ?? []).map(compile) });
  const roots = fx.nodes.map(compile);
  const free = Array.from({ length: MAX_PARTICLES }, (): FxParticle => ({
    node: fx.nodes[0], x: 0, y: 0, age: 0, life: 1, size: 0, rotation: 0, alpha: 0, color: "#000000", trail: new Float32Array(TRAIL_POINTS * 2), trailCount: 0,
    vx: 0, vy: 0, size0: 0, rotation0: 0, spin: 0, orbit: 0, phase: 0, order: 0, alive: false, generation: 0, emitter: null, emitterGeneration: 0, parent: null, children: [],
  }));
  return { fx, time: 0, random: seededRandom(seed), emitters: roots.map(emitterFor), live: [], free, nodeCount: order, back: [], front: [] };
}

function emitterFor(source: Compiled): Emitter {
  return { source, next: source.node.delay ?? 0, live: 0, spawned: 0 };
}

export function stepFx(instance: FxInstance, dt: number): void {
  // dt = 0 only emits what is due, so a fresh instance can be populated without moving.
  const step = Number.isFinite(dt) ? Math.min(MAX_DT, Math.max(0, dt)) : 0;
  instance.time += step;
  const { live, fx } = instance;
  let kept = 0;
  for (let index = 0; index < live.length; index++) {
    const particle = live[index];
    particle.age += step;
    if (particle.age >= particle.life - 1e-9) {
      particle.alive = false;
      // The parent slot may have been reused since this child was born.
      if (particle.emitter && (!particle.parent || particle.parent.generation === particle.emitterGeneration)) particle.emitter.live--;
      instance.free.push(particle);
      continue;
    }
    move(instance, particle, step);
    live[kept++] = particle;
  }
  live.length = kept;
  if (!fx.loop && instance.time >= fx.duration) return;
  for (const emitter of instance.emitters) emit(instance, emitter, null, instance.time, step);
  for (let index = 0; index < kept; index++) {
    const parent = live[index];
    for (const emitter of parent.children) emit(instance, emitter, parent, parent.age, step);
  }
}

/** `clock` is the effect time for roots and the parent age for children. */
function emit(instance: FxInstance, emitter: Emitter, parent: FxParticle | null, clock: number, dt: number) {
  const { node } = emitter.source;
  while (clock >= emitter.next - 1e-9 && emitter.live < node.max && instance.free.length) {
    const count = Math.min(node.burst ?? 1, node.max - emitter.live, instance.free.length);
    for (let index = 0; index < count; index++) spawn(instance, emitter, parent);
    // A full emitter waits for a free slot instead of losing a whole period.
    const every = Math.max(0.01, pick(node.every, instance.random, 1));
    emitter.next = (clock - emitter.next > dt + 1e-6 ? clock : emitter.next) + every;
  }
}

function spawn(instance: FxInstance, emitter: Emitter, parent: FxParticle | null) {
  const { node, order, children } = emitter.source;
  const { random } = instance;
  const particle = instance.free.pop()!;
  const place = node.spawn;
  let x: number, y: number, centerX: number, centerY: number;
  if (place.shape === "line") {
    const along = random();
    x = place.from[0] + (place.to[0] - place.from[0]) * along;
    y = place.from[1] + (place.to[1] - place.from[1]) * along;
    centerX = (place.from[0] + place.to[0]) / 2;
    centerY = (place.from[1] + place.to[1]) / 2;
  } else {
    centerX = x = place.x ?? 0;
    centerY = y = place.y ?? 0;
    if (place.shape === "circle") {
      const [from, to] = place.arc ?? [0, TAU];
      const full = Math.abs(to - from) >= TAU - 1e-6;
      const share = place.ordered ? (emitter.spawned % node.max) / Math.max(1, full ? node.max : node.max - 1) : random();
      const angle = from + (to - from) * share;
      const radius = pick(place.radius, random);
      x += Math.cos(angle) * radius;
      y += Math.sin(angle) * radius;
    }
  }
  const motion = node.motion;
  let vx = pick(motion?.velocity?.x, random);
  let vy = pick(motion?.velocity?.y, random);
  if (motion?.radial !== undefined) {
    const distance = Math.hypot(x - centerX, y - centerY);
    const angle = distance > 1e-6 ? Math.atan2(y - centerY, x - centerX) : random() * TAU;
    const speed = pick(motion.radial, random);
    vx += Math.cos(angle) * speed;
    vy += Math.sin(angle) * speed;
  }
  particle.node = node;
  particle.order = order;
  particle.x = x + (parent?.x ?? 0);
  particle.y = y + (parent?.y ?? 0);
  particle.vx = vx;
  particle.vy = vy;
  particle.age = 0;
  particle.life = Math.max(0.01, pick(node.life, random, 1));
  particle.size0 = node.draw.as === "sprite" ? pick(node.draw.size, random) : node.draw.as === "ring" ? pick(node.draw.radius, random) : node.draw.width;
  particle.rotation0 = pick(node.rotation, random);
  particle.spin = pick(node.spin, random);
  particle.orbit = pick(motion?.orbit, random);
  particle.phase = random() * TAU;
  particle.alive = true;
  particle.generation++;
  particle.emitter = emitter;
  particle.parent = parent;
  particle.emitterGeneration = parent?.generation ?? 0;
  particle.children = children.map(emitterFor);
  particle.trail[0] = particle.x;
  particle.trail[1] = particle.y;
  particle.trailCount = 1;
  look(particle, vx - particle.orbit * particle.y, vy + particle.orbit * particle.x);
  emitter.live++;
  emitter.spawned++;
  instance.live.push(particle);
}

function move(instance: FxInstance, particle: FxParticle, dt: number) {
  if (dt === 0) return;
  const { node } = particle;
  const motion = node.motion;
  const beforeX = particle.x;
  const beforeY = particle.y;
  if (motion) {
    particle.vx += (motion.acceleration?.x ?? 0) * dt;
    particle.vy += (motion.acceleration?.y ?? 0) * dt;
    if (motion.drag) {
      const keep = Math.exp(-motion.drag * dt);
      particle.vx *= keep;
      particle.vy *= keep;
    }
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (motion.turbulence) {
      const { amount, scale, speed } = motion.turbulence;
      const at = instance.time * speed + particle.phase;
      particle.x += Math.sin(particle.y * scale + at) * amount * dt;
      particle.y += Math.sin(particle.x * scale + at * 1.3 + 1.7) * amount * dt;
    }
    if (particle.orbit) {
      const cos = Math.cos(particle.orbit * dt);
      const sin = Math.sin(particle.orbit * dt);
      const { x, y, vx, vy } = particle;
      particle.x = x * cos - y * sin;
      particle.y = x * sin + y * cos;
      particle.vx = vx * cos - vy * sin;
      particle.vy = vx * sin + vy * cos;
    }
  }
  if (node.draw.as === "trail") record(particle, node.draw.length / (TRAIL_POINTS - 1));
  look(particle, particle.x - beforeX, particle.y - beforeY);
}

/** Keeps points spaced along the path: the head follows the particle, the rest is history. */
function record(particle: FxParticle, spacing: number) {
  const { trail } = particle;
  if (particle.trailCount < 2 || Math.hypot(particle.x - trail[2], particle.y - trail[3]) >= spacing) {
    trail.copyWithin(2, 0, TRAIL_POINTS * 2 - 2);
    particle.trailCount = Math.min(TRAIL_POINTS, particle.trailCount + 1);
  }
  trail[0] = particle.x;
  trail[1] = particle.y;
}

function look(particle: FxParticle, dx: number, dy: number) {
  const { node } = particle;
  const at = particle.age / particle.life;
  particle.size = particle.size0 * curveAt(node.scale, at);
  particle.alpha = Math.min(1, Math.max(0, curveAt(node.alpha, at)));
  particle.color = colorAt(node.color, at);
  let rotation = particle.rotation0 + particle.spin * particle.age;
  if (node.faceMotion && (dx || dy)) {
    const front = node.draw.as === "sprite" && node.draw.shape === "drop" ? -Math.PI / 2 : Math.PI / 2;
    rotation += Math.atan2(dy, dx) + front;
  }
  particle.rotation = rotation;
}

/** Live particles of one layer, in node order. The array is reused on the next call. */
export function fxParticles(instance: FxInstance, layer: "back" | "front"): readonly FxParticle[] {
  const out = instance[layer];
  out.length = 0;
  for (let order = 0; order < instance.nodeCount; order++) {
    for (const particle of instance.live) {
      if (particle.order === order && (particle.node.layer ?? "front") === layer) out.push(particle);
    }
  }
  return out;
}

/**
 * Advances a fresh instance so a loop starts populated. The default time is also the still frame
 * for reduced motion: one `duration` for loops, the peak of a one-shot.
 */
export function warmupFx(instance: FxInstance, seconds = instance.fx.duration * (instance.fx.loop ? 1 : 0.45)): FxInstance {
  stepFx(instance, 0);
  for (let remaining = seconds; remaining > 1e-9; remaining -= 1 / 30) stepFx(instance, Math.min(1 / 30, remaining));
  return instance;
}

/** True once a one-shot effect has nothing left to show. */
export function fxDone(instance: FxInstance): boolean {
  return !instance.fx.loop && instance.time >= instance.fx.duration && instance.live.length === 0;
}
