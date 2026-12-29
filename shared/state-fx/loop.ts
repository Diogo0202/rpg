/**
 * Plays state effects on canvases, without React. One requestAnimationFrame serves the whole page.
 * A canvas pauses offscreen or with the tab hidden, holds a still frame with reduced motion or
 * above the particle ceiling, and the loop stops when nothing needs it.
 */
import { prefersReducedMotion } from "../dice3d/support.ts";
import { STATE_FX } from "./catalog.ts";
import { drawFx, type DrawContext } from "./draw.ts";
import { MAX_PARTICLES, createFx, fxDone, stepFx, warmupFx, type FxInstance } from "./engine.ts";
import { drawSheet, sheetImage } from "./sheets.ts";
import type { FxNode, StateFx, StateFxId } from "./types.ts";

export const MAX_SCREEN_PARTICLES = 400;
const REPLAY_PAUSE = 1.5;

export type FxTarget = { back?: HTMLCanvasElement | null; front: HTMLCanvasElement };

type Entry = {
  fx: StateFx;
  seed: number;
  size: number;
  pixelRatio: number;
  side: number;
  back: DrawContext | null;
  front: DrawContext;
  instance: FxInstance;
  image: HTMLImageElement | null;
  /** Most particles the effect can ever have alive: what it reserves from the screen ceiling. */
  cost: number;
  visible: boolean;
  running: boolean;
  rest: number;
};

const entries = new Set<Entry>();
let frame = 0;
let last: number | null = null;
let unlisten: (() => void) | null = null;

const peak = (nodes: readonly FxNode[], parents = 1): number =>
  nodes.reduce((sum, node) => sum + node.max * parents + peak(node.children ?? [], node.max * parents), 0);

function context(canvas: HTMLCanvasElement | null | undefined): DrawContext | null {
  try {
    return canvas?.getContext("2d") ?? null;
  } catch {
    return null;
  }
}

function draw(entry: Entry) {
  const { back, front, instance, side } = entry;
  const options = { size: entry.size, pixelRatio: entry.pixelRatio };
  front.clearRect(0, 0, side, side);
  back?.clearRect(0, 0, side, side);
  if (entry.fx.sheet) {
    drawSheet(front, entry.fx.sheet, entry.image, entry.running ? instance.time : null, side, back !== null);
    return;
  }
  // Without a back canvas the back layer goes under the front one.
  drawFx(back ?? front, instance, "back", options);
  drawFx(front, instance, "front", options);
}

/** Decides who animates, in mount order, and starts or stops the shared frame. */
function sync() {
  const still = prefersReducedMotion() || (typeof document !== "undefined" && document.visibilityState === "hidden");
  let used = 0;
  let any = false;
  for (const entry of entries) {
    entry.running = !still && entry.visible && used + entry.cost <= MAX_SCREEN_PARTICLES;
    if (!entry.running) continue;
    used += entry.cost;
    any = true;
  }
  if (typeof requestAnimationFrame !== "function") return;
  if (any && !frame) {
    last = null;
    frame = requestAnimationFrame(tick);
  } else if (!any && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

function tick(now: number) {
  const dt = last === null ? 0 : Math.max(0, now - last) / 1000;
  last = now;
  frame = requestAnimationFrame(tick);
  for (const entry of entries) {
    if (!entry.running) continue;
    if (fxDone(entry.instance)) {
      entry.rest += Math.min(dt, 0.25);
      if (entry.rest < REPLAY_PAUSE) continue;
      entry.instance = createFx(entry.fx, entry.seed);
      entry.rest = 0;
    }
    stepFx(entry.instance, dt);
    draw(entry);
  }
}

function listen(): () => void {
  const media = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const motion = () => {
    if (prefersReducedMotion()) {
      for (const entry of entries) {
        entry.running = false;
        entry.instance = warmupFx(createFx(entry.fx, entry.seed));
        draw(entry);
      }
    }
    sync();
  };
  media?.addEventListener?.("change", motion);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", sync);
  return () => {
    media?.removeEventListener?.("change", motion);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", sync);
  };
}

/**
 * Sizes the canvases to size × devicePixelRatio (at most 2), draws a warmed up frame and animates it.
 * CSS size is the caller's. Returns the unmount; without a 2D canvas it does nothing.
 */
export function mountFx(target: FxTarget, id: StateFxId, { size, seed = 1 }: { size: number; seed?: number }): () => void {
  const fx = STATE_FX[id];
  const front = fx ? context(target.front) : null;
  if (!fx || !front || !(size > 0)) return () => {};
  const back = context(target.back);
  const ratio = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  const side = Math.max(1, Math.round(size * ratio));
  for (const canvas of back ? [target.front, target.back!] : [target.front]) canvas.width = canvas.height = side;
  const entry: Entry = {
    fx, seed, size, side, pixelRatio: side / size, back, front,
    instance: warmupFx(createFx(fx, seed)),
    cost: Math.min(MAX_PARTICLES, Math.max(1, peak(fx.nodes))),
    image: null,
    visible: typeof IntersectionObserver !== "function",
    running: false,
    rest: 0,
  };
  if (fx.sheet) entry.image = sheetImage(fx.sheet, () => { if (entries.has(entry)) draw(entry); });
  draw(entry);
  if (!entries.size) unlisten = listen();
  entries.add(entry);
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === "function") {
    observer = new IntersectionObserver((records) => {
      entry.visible = records[records.length - 1]?.isIntersecting ?? entry.visible;
      sync();
    });
    observer.observe(target.front);
  }
  sync();
  return () => {
    if (!entries.delete(entry)) return;
    observer?.disconnect();
    if (!entries.size) {
      unlisten?.();
      unlisten = null;
    }
    sync();
  };
}
