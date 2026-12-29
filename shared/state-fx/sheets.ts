/** States drawn as sprite sheets (scripts/condition-fx), played by the same loop as the particle ones. */
import { CONDITION_FX } from "../condition-fx/catalog.ts";
import type { ConditionFx } from "../condition-fx/types.ts";
import type { DrawContext } from "./draw.ts";
import type { FxGroup, SheetFxId, SpriteShape, StateFx } from "./types.ts";

const LOOK: Record<SheetFxId, readonly [group: FxGroup, tone: string, icon: SpriteShape]> = {
  asleep: ["mente", "#6f7fc4", "zzz"],
  bound: ["corpo", "#a07a45", "link"],
  "broken-armor": ["corpo", "#7d8794", "shard"],
  "broken-limb": ["corpo", "#b9a98a", "cross"],
  compelled: ["mente", "#b0559c", "arrow"],
  controlled: ["mente", "#8a4fb0", "link"],
  dazed: ["mente", "#c9a13a", "star"],
  deafened: ["mente", "#7a8699", "cross"],
  debilitated: ["corpo", "#8b6f5c", "arrow"],
  defenseless: ["corpo", "#b8574a", "shard"],
  disabled: ["corpo", "#8a7466", "cross"],
  dying: ["corpo", "#9c2f35", "skull"],
  encumbered: ["corpo", "#8a6a3f", "arrow"],
  entranced: ["mente", "#7b5fc0", "eye"],
  exhausted: ["corpo", "#6f7f95", "drop"],
  fatigued: ["corpo", "#7f93a8", "drop"],
  frightened: ["mente", "#6a5a9a", "eye"],
  hallucinating: ["mente", "#a64fa8", "eye"],
  hemorrhage: ["corpo", "#a3222b", "drop"],
  hindered: ["corpo", "#8c8060", "link"],
  immobile: ["corpo", "#6d7078", "link"],
  impaired: ["corpo", "#a07f5a", "cross"],
  incapacitated: ["corpo", "#7c3f46", "star"],
  infected: ["corpo", "#7c9440", "bubble"],
  "lost-eye": ["corpo", "#a3323a", "eye"],
  nauseous: ["corpo", "#7f9a3a", "bubble"],
  prone: ["corpo", "#8a7f6a", "smoke"],
  reeling: ["mente", "#c79a2e", "star"],
  restrained: ["corpo", "#80807a", "link"],
  staggered: ["corpo", "#b07040", "star"],
  suffocating: ["corpo", "#4f7fa8", "bubble"],
  surprised: ["mente", "#cc8a2a", "spark"],
  transformed: ["magia", "#6fa05a", "rune"],
  unaware: ["mente", "#8590a0", "eye"],
  vulnerable: ["corpo", "#c0604a", "shard"],
  weakened: ["corpo", "#8d7a80", "arrow"],
};

export const SHEET_FX: readonly StateFx[] = CONDITION_FX.map((sheet) => {
  const [group, tone, icon] = LOOK[sheet.id];
  return { id: sheet.id, label: sheet.label, group, tone, icon, loop: true, duration: sheet.frames / sheet.fps, nodes: [], sheet };
});

const images = new Map<string, HTMLImageElement>();

/** The sheet's image, shared by every canvas. `ready` runs once it can be drawn; without DOM it is null. */
export function sheetImage(sheet: ConditionFx, ready: () => void): HTMLImageElement | null {
  if (typeof Image !== "function") return null;
  let image = images.get(sheet.src);
  if (!image) {
    image = new Image();
    image.src = sheet.src;
    images.set(sheet.src, image);
    // A failed download is forgotten, so the next mount tries again.
    image.addEventListener("error", () => images.delete(sheet.src), { once: true });
  }
  if (!image.complete) image.addEventListener("load", ready, { once: true });
  return image;
}

/** Frame heights that fit the square: over a portrait the face must match its 54%, a badge uses the whole side. */
const PORTRAIT_FIT = 92;

/** Draws the frame of `time`, or the representative one when `time` is null. The canvas is `side` pixels square. */
export function drawSheet(context: DrawContext, sheet: ConditionFx, image: HTMLImageElement | null, time: number | null, side: number, portrait: boolean) {
  if (!image?.complete || !image.naturalWidth) return;
  const frame = time === null ? sheet.still : Math.floor(time * sheet.fps) % sheet.frames;
  const scale = side / (portrait ? PORTRAIT_FIT : sheet.frameH);
  context.imageSmoothingEnabled = scale < 1;
  context.drawImage(image, frame * sheet.frameW, 0, sheet.frameW, sheet.frameH,
    side / 2 - sheet.pivot[0] * scale, 0, sheet.frameW * scale, sheet.frameH * scale);
}
