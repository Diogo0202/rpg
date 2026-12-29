import { pointInPolygon, type Point } from "./map-geometry.ts";

/**
 * Terrain3D-inspired terrain engine for RPG-Atlas top-down maps and 3D preview.
 * Mirrors TokisanGames/Terrain3D concepts: 32-bit packed control map
 * (base/overlay texture ids, blend weight, UV angle, UV scale, hole, navigable,
 * autoshader), heightmap sculpting brushes, wetness map, slope/elevation
 * autoshader, deterministic foliage instancing, contour isolines and bilinear
 * index-map shading.
 */

export const TERRAIN_MAX_TEXTURES = 32;
export const TERRAIN_DEFAULT_COLS = 48;
export const TERRAIN_DEFAULT_ROWS = 36;
export const TERRAIN_MIN_DIM = 8;
export const TERRAIN_MAX_DIM = 128;
export const TERRAIN_MAX_FOLIAGE = 350;

export type TerrainControl = {
  /** Base texture slot index (0..31). */
  baseId: number;
  /** Overlay texture slot index (0..31). */
  overlayId: number;
  /** Blend factor toward overlay (0..255). */
  blend: number;
  /** UV rotation step (0..15, mapped to 0..337.5 deg) for texture detiling. */
  angle: number;
  /** UV scale step (0..7) for macro/micro variation. */
  scale: number;
  /** True cuts a hole (rift, pit, cavern entrance, trench drop). */
  hole: boolean;
  /** True marks passable ground for movement/navigation. */
  navigable: boolean;
  /** True lets the autoshader select base/overlay from height, slope & wetness. */
  autoshader: boolean;
};

export type TerrainBrushMode =
  | "raise"
  | "lower"
  | "smooth"
  | "flatten"
  | "paint"
  | "spray"
  | "wetness"
  | "hole"
  | "fill_hole"
  | "autoshader";

export type TerrainTextureSlot = {
  id: number;
  slug: string;
  label: string;
  color: string;
  detail: string;
  /** Relative micro-height bias used in Terrain3D-style height blending (0..1). */
  heightBias: number;
  /** Visual grain/roughness intensity (0..1). */
  roughness: number;
  /** Preferred visual pattern hint for software shading. */
  pattern: "noise" | "rock" | "grass" | "water" | "brick" | "sand" | "mud" | "ash";
};

export type TerrainFoliageItem = {
  id: string;
  kind: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  shade: number;
};

export type TerrainGenerationRecipe = {
  noiseMode: "fbm" | "ridged" | "terraced" | "urban_flat" | "cratered" | "valley";
  frequency: number;
  octaves: number;
  warp: number;
  seaLevel: number;
  relief: number;
  wetness: number;
  slopeRockThreshold: number;
  highAltitudeThreshold: number;
  baseSlot: number;
  lowSlot: number;
  midSlot: number;
  slopeSlot: number;
  highSlot: number;
  wetSlot: number;
  pathSlot: number;
  holeChance: number;
  foliageKinds: string[];
};

export type MapTerrain = {
  version: 1;
  cols: number;
  rows: number;
  seed: string;
  system_key: string | null;
  biome: string;
  variation_key?: string;
  variation_value?: string;
  intensity: number;
  water_level: number;
  relief: number;
  wetness_level: number;
  foliage_density: number;
  show_contours: boolean;
  heights_b64: string;
  controls_b64: string;
  wetness_b64: string;
  foliage: TerrainFoliageItem[];
};

export type TerrainBuffers = {
  cols: number;
  rows: number;
  heights: Float32Array;
  controls: Uint32Array;
  wetness: Uint8Array;
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SLUG = /^[a-z0-9_-]{1,48}$/;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clamp(value, min, max));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0 || 1e-6;
  const t = clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Terrain3D 32-bit control map encoding/decoding (doc/docs/controlmap_format.md)
// ---------------------------------------------------------------------------

export function encodeControl(control: TerrainControl): number {
  return (
    ((clampInt(control.baseId, 0, 31) & 0x1f) << 27) |
    ((clampInt(control.overlayId, 0, 31) & 0x1f) << 22) |
    ((clampInt(control.blend, 0, 255) & 0xff) << 14) |
    ((clampInt(control.angle, 0, 15) & 0x0f) << 10) |
    ((clampInt(control.scale, 0, 7) & 0x07) << 7) |
    ((control.hole ? 1 : 0) << 2) |
    ((control.navigable ? 1 : 0) << 1) |
    (control.autoshader ? 1 : 0)
  ) >>> 0;
}

export function decodeControl(packed: number): TerrainControl {
  const value = packed >>> 0;
  return {
    baseId: (value >>> 27) & 0x1f,
    overlayId: (value >>> 22) & 0x1f,
    blend: (value >>> 14) & 0xff,
    angle: (value >>> 10) & 0x0f,
    scale: (value >>> 7) & 0x07,
    hole: ((value >>> 2) & 0x01) === 1,
    navigable: ((value >>> 1) & 0x01) === 1,
    autoshader: (value & 0x01) === 1,
  };
}

// ---------------------------------------------------------------------------
// Portable Base64 binary codecs (Node + Browser, zero dependencies)
// ---------------------------------------------------------------------------

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    output += B64_CHARS[(triple >>> 18) & 63];
    output += B64_CHARS[(triple >>> 12) & 63];
    output += i + 1 < bytes.length ? B64_CHARS[(triple >>> 6) & 63] : "=";
    output += i + 2 < bytes.length ? B64_CHARS[triple & 63] : "=";
  }
  return output;
}

function base64ToBytes(encoded: string): Uint8Array | null {
  if (typeof encoded !== "string" || encoded.length === 0) return null;
  if (typeof Buffer !== "undefined") {
    try {
      const buf = Buffer.from(encoded, "base64");
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    } catch {
      return null;
    }
  }
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function encodeHeights(heights: Float32Array): string {
  const bytes = new Uint8Array(heights.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < heights.length; i += 1) {
    view.setUint16(i * 2, clampInt(heights[i] * 65535, 0, 65535), true);
  }
  return bytesToBase64(bytes);
}

export function decodeHeights(encoded: string, count: number): Float32Array | null {
  const bytes = base64ToBytes(encoded);
  if (!bytes || bytes.length !== count * 2) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i += 1) heights[i] = view.getUint16(i * 2, true) / 65535;
  return heights;
}

export function encodeControls(controls: Uint32Array): string {
  const bytes = new Uint8Array(controls.length * 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < controls.length; i += 1) {
    view.setUint32(i * 4, controls[i] >>> 0, true);
  }
  return bytesToBase64(bytes);
}

export function decodeControls(encoded: string, count: number): Uint32Array | null {
  const bytes = base64ToBytes(encoded);
  if (!bytes || bytes.length !== count * 4) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const controls = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) controls[i] = view.getUint32(i * 4, true);
  return controls;
}

export function encodeWetness(wetness: Uint8Array): string {
  return bytesToBase64(wetness);
}

export function decodeWetness(encoded: string, count: number): Uint8Array | null {
  const bytes = base64ToBytes(encoded);
  if (!bytes || bytes.length !== count) return null;
  return new Uint8Array(bytes);
}

export function decodeTerrainBuffers(terrain: MapTerrain): TerrainBuffers | null {
  const count = terrain.cols * terrain.rows;
  const heights = decodeHeights(terrain.heights_b64, count);
  const controls = decodeControls(terrain.controls_b64, count);
  const wetness = decodeWetness(terrain.wetness_b64, count);
  if (!heights || !controls || !wetness) return null;
  return { cols: terrain.cols, rows: terrain.rows, heights, controls, wetness };
}

export function packTerrainBuffers(base: MapTerrain, buffers: TerrainBuffers): MapTerrain {
  return {
    ...base,
    cols: buffers.cols,
    rows: buffers.rows,
    heights_b64: encodeHeights(buffers.heights),
    controls_b64: encodeControls(buffers.controls),
    wetness_b64: encodeWetness(buffers.wetness),
  };
}

// ---------------------------------------------------------------------------
// Deterministic seeded noise (FNV-1a + mulberry32 + fBM / ridged / warped)
// ---------------------------------------------------------------------------

export function hashSeed(seed: string | number): number {
  const text = String(seed ?? "0");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createRng(seed: string | number): () => number {
  let state = hashSeed(seed) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2d(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2d(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy, seed);
  const b = hash2d(ix + 1, iy, seed);
  const c = hash2d(ix, iy + 1, seed);
  const d = hash2d(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2d(x: number, y: number, seed: number, octaves = 4, lacunarity = 2.04, gain = 0.5): number {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    total += valueNoise2d(x * frequency, y * frequency, seed + i * 97) * amplitude;
    norm += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return norm > 0 ? total / norm : 0;
}

function ridged2d(x: number, y: number, seed: number, octaves = 4): number {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    const n = valueNoise2d(x * frequency, y * frequency, seed + i * 131);
    const ridge = 1 - Math.abs(n * 2 - 1);
    total += ridge * ridge * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.1;
  }
  return norm > 0 ? total / norm : 0;
}

// ---------------------------------------------------------------------------
// Height, slope & normal queries
// ---------------------------------------------------------------------------

export function sampleHeightBilinear(heights: Float32Array, cols: number, rows: number, gx: number, gy: number): number {
  const x = clamp(gx, 0, cols - 1);
  const y = clamp(gy, 0, rows - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(cols - 1, x0 + 1);
  const y1 = Math.min(rows - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const h00 = heights[y0 * cols + x0];
  const h10 = heights[y0 * cols + x1];
  const h01 = heights[y1 * cols + x0];
  const h11 = heights[y1 * cols + x1];
  return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), ty);
}

export function terrainNormalAt(heights: Float32Array, cols: number, rows: number, gx: number, gy: number, reliefScale = 5): [number, number, number] {
  const left = sampleHeightBilinear(heights, cols, rows, gx - 1, gy);
  const right = sampleHeightBilinear(heights, cols, rows, gx + 1, gy);
  const up = sampleHeightBilinear(heights, cols, rows, gx, gy - 1);
  const down = sampleHeightBilinear(heights, cols, rows, gx, gy + 1);
  const dx = (left - right) * reliefScale;
  const dy = (up - down) * reliefScale;
  const len = Math.hypot(dx, dy, 1) || 1;
  return [dx / len, dy / len, 1 / len];
}

export function terrainSlopeAt(heights: Float32Array, cols: number, rows: number, gx: number, gy: number, reliefScale = 5): number {
  const [, , nz] = terrainNormalAt(heights, cols, rows, gx, gy, reliefScale);
  return clamp(1 - nz, 0, 1);
}

// ---------------------------------------------------------------------------
// Procedural Terrain Generation + Autoshader
// ---------------------------------------------------------------------------

export function computeAutoshaderControl(
  height: number,
  slope: number,
  wet: number,
  recipe: TerrainGenerationRecipe,
  seed: number,
  gx: number,
  gy: number,
  hole = false,
): TerrainControl {
  const detileNoise = hash2d(gx, gy, seed + 511);
  const angle = clampInt(Math.floor(detileNoise * 16), 0, 15);
  const scale = clampInt(Math.floor(hash2d(gx, gy, seed + 907) * 5) + 1, 0, 7);

  let baseId = recipe.baseSlot;
  let overlayId = recipe.midSlot;
  let blend = 0;

  if (height <= recipe.seaLevel) {
    baseId = recipe.lowSlot;
    overlayId = recipe.wetSlot;
    blend = clampInt(smoothstep(recipe.seaLevel - 0.14, recipe.seaLevel, height) * 200, 0, 255);
  } else if (slope >= recipe.slopeRockThreshold) {
    baseId = recipe.baseSlot;
    overlayId = recipe.slopeSlot;
    blend = clampInt(smoothstep(recipe.slopeRockThreshold, Math.min(1, recipe.slopeRockThreshold + 0.22), slope) * 255, 0, 255);
  } else if (height >= recipe.highAltitudeThreshold) {
    baseId = recipe.midSlot;
    overlayId = recipe.highSlot;
    blend = clampInt(smoothstep(recipe.highAltitudeThreshold, Math.min(1, recipe.highAltitudeThreshold + 0.16), height) * 255, 0, 255);
  } else {
    const patch = fbm2d(gx * 0.16, gy * 0.16, seed + 303, 3);
    baseId = recipe.baseSlot;
    overlayId = wet > 0.62 ? recipe.wetSlot : patch > 0.54 ? recipe.midSlot : recipe.pathSlot;
    blend = clampInt(smoothstep(0.42, 0.78, Math.max(patch, wet)) * 185, 0, 255);
  }

  // Strongly damp areas lean into wet texture overlay.
  if (wet > 0.72 && height > recipe.seaLevel && slope < recipe.slopeRockThreshold + 0.15) {
    overlayId = recipe.wetSlot;
    blend = clampInt(Math.max(blend, (wet - 0.55) * 420), 0, 255);
  }

  const navigable = !hole && height > recipe.seaLevel + 0.02 && slope < 0.68;
  return { baseId, overlayId, blend, angle, scale, hole, navigable, autoshader: true };
}

export function generateProceduralTerrain(params: {
  cols?: number;
  rows?: number;
  seed: string | number;
  systemKey: string | null;
  biome: string;
  recipe: TerrainGenerationRecipe;
  variationKey?: string;
  variationValue?: string;
  intensity?: number;
  waterLevel?: number;
  relief?: number;
  wetnessLevel?: number;
  foliageDensity?: number;
  showContours?: boolean;
  mapWidth?: number;
  mapHeight?: number;
}): MapTerrain {
  const cols = clampInt(params.cols ?? TERRAIN_DEFAULT_COLS, TERRAIN_MIN_DIM, TERRAIN_MAX_DIM);
  const rows = clampInt(params.rows ?? TERRAIN_DEFAULT_ROWS, TERRAIN_MIN_DIM, TERRAIN_MAX_DIM);
  const seedText = String(params.seed ?? "0").slice(0, 128) || "0";
  const seedNum = hashSeed(seedText);
  const waterLevel = clamp(params.waterLevel ?? params.recipe.seaLevel, 0, 0.85);
  const relief = clamp(params.relief ?? params.recipe.relief, 0.05, 1);
  const wetnessLevel = clamp(params.wetnessLevel ?? params.recipe.wetness, 0, 1);
  const foliageDensity = clamp(params.foliageDensity ?? 0.45, 0, 1);
  const intensity = clamp(params.intensity ?? 0.35, 0, 1);
  const activeRecipe: TerrainGenerationRecipe = { ...params.recipe, seaLevel: waterLevel, relief, wetness: wetnessLevel };

  const count = cols * rows;
  const heights = new Float32Array(count);
  const controls = new Uint32Array(count);
  const wetness = new Uint8Array(count);
  const holes = new Uint8Array(count);

  const craterRng = createRng(`${seedText}:craters`);
  const craters: Array<{ x: number; y: number; r: number; d: number }> = [];
  if (activeRecipe.noiseMode === "cratered" || activeRecipe.holeChance > 0.01) {
    const numCraters = clampInt(4 + Math.round((activeRecipe.noiseMode === "cratered" ? 10 : 4) * (0.4 + intensity)), 2, 22);
    for (let i = 0; i < numCraters; i += 1) {
      craters.push({ x: craterRng() * cols, y: craterRng() * rows, r: 2 + craterRng() * 5.2, d: 0.14 + craterRng() * 0.28 });
    }
  }

  for (let y = 0; y < rows; y += 1) {
    const ny = y / Math.max(1, rows - 1);
    for (let x = 0; x < cols; x += 1) {
      const nx = x / Math.max(1, cols - 1);
      const u = nx * activeRecipe.frequency * (cols / rows);
      const v = ny * activeRecipe.frequency;
      const wx = activeRecipe.warp > 0 ? (fbm2d(u + 4.1, v + 1.7, seedNum + 17, 2) - 0.5) * activeRecipe.warp : 0;
      const wy = activeRecipe.warp > 0 ? (fbm2d(u + 8.3, v + 5.9, seedNum + 31, 2) - 0.5) * activeRecipe.warp : 0;

      let h = fbm2d(u + wx, v + wy, seedNum, activeRecipe.octaves);
      if (activeRecipe.noiseMode === "ridged") {
        h = lerp(h, ridged2d(u + wx, v + wy, seedNum + 71, activeRecipe.octaves), 0.72);
      } else if (activeRecipe.noiseMode === "terraced") {
        const steps = 6;
        const t = h * steps;
        h = (Math.floor(t) + smoothstep(0.2, 0.85, t - Math.floor(t))) / steps;
      } else if (activeRecipe.noiseMode === "urban_flat") {
        const curb = smoothstep(0.35, 0.65, fbm2d(u * 1.4, v * 1.4, seedNum + 41, 2));
        h = 0.42 + (h - 0.5) * 0.22 + (curb - 0.5) * 0.08;
      } else if (activeRecipe.noiseMode === "valley") {
        const river = Math.abs(ny - (0.5 + Math.sin(nx * Math.PI * 2 + (seedNum % 7)) * 0.16));
        const basin = smoothstep(0.05, 0.38, river);
        h = h * 0.65 + basin * 0.38;
      }

      // Apply craters/trenches/rifts.
      if (craters.length > 0) {
        for (const crater of craters) {
          const dist = Math.hypot(x - crater.x, y - crater.y) / crater.r;
          if (dist < 1.25) {
            if (dist < 0.78) h -= crater.d * (1 - (dist / 0.78) ** 2);
            else h += crater.d * 0.25 * (1 - Math.abs(dist - 0.96) / 0.29);
          }
        }
      }

      // Relief scaling centered around mid-elevation.
      h = clamp(0.48 + (h - 0.5) * (0.28 + relief * 0.95), 0, 1);
      const index = y * cols + x;
      heights[index] = h;

      // Moisture combines noise, proximity to water level and global wetness.
      const moistureNoise = fbm2d(u * 1.3 + 11.2, v * 1.3 + 3.4, seedNum + 211, 3);
      const shoreBoost = h <= waterLevel + 0.09 ? smoothstep(waterLevel + 0.09, waterLevel - 0.02, h) * 0.6 : 0;
      const wet = clamp(wetnessLevel * 0.78 + (moistureNoise - 0.45) * 0.55 + shoreBoost, 0, 1);
      wetness[index] = clampInt(wet * 255, 0, 255);

      // Carve occasional holes (rifts, sinkholes, trenches) when configured.
      if (activeRecipe.holeChance > 0 && h < waterLevel * 0.75 + 0.14) {
        const holeNoise = valueNoise2d(u * 2.7, v * 2.7, seedNum + 881);
        if (holeNoise < activeRecipe.holeChance * (0.6 + intensity * 0.8)) holes[index] = 1;
      }
    }
  }

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const index = y * cols + x;
      const slope = terrainSlopeAt(heights, cols, rows, x, y, 2.5 + relief * 7);
      const control = computeAutoshaderControl(heights[index], slope, wetness[index] / 255, activeRecipe, seedNum, x, y, holes[index] === 1);
      controls[index] = encodeControl(control);
    }
  }

  const baseTerrain: MapTerrain = {
    version: 1,
    cols,
    rows,
    seed: seedText,
    system_key: params.systemKey,
    biome: params.biome,
    ...(params.variationKey ? { variation_key: params.variationKey } : {}),
    ...(params.variationValue ? { variation_value: params.variationValue } : {}),
    intensity: Number(intensity.toFixed(3)),
    water_level: Number(waterLevel.toFixed(3)),
    relief: Number(relief.toFixed(3)),
    wetness_level: Number(wetnessLevel.toFixed(3)),
    foliage_density: Number(foliageDensity.toFixed(3)),
    show_contours: params.showContours !== false,
    heights_b64: encodeHeights(heights),
    controls_b64: encodeControls(controls),
    wetness_b64: encodeWetness(wetness),
    foliage: [],
  };

  const foliage = scatterFoliage(
    baseTerrain,
    activeRecipe.foliageKinds,
    foliageDensity,
    params.mapWidth ?? 10_000,
    params.mapHeight ?? 7_500,
    [],
  );
  return { ...baseTerrain, foliage };
}

// ---------------------------------------------------------------------------
// Terrain3DInstancer-inspired deterministic foliage & prop scatter
// ---------------------------------------------------------------------------

export function scatterFoliage(
  terrain: MapTerrain,
  kinds: string[],
  density: number,
  mapWidth: number,
  mapHeight: number,
  excludePolygons: Point[][] = [],
): TerrainFoliageItem[] {
  const cleanDensity = clamp(density, 0, 1);
  if (cleanDensity <= 0 || kinds.length === 0) return [];
  const buffers = decodeTerrainBuffers(terrain);
  if (!buffers) return [];
  const rng = createRng(`${terrain.seed}:foliage:${terrain.biome}`);
  const target = clampInt(cleanDensity * TERRAIN_MAX_FOLIAGE * 0.75, 0, TERRAIN_MAX_FOLIAGE);
  const items: TerrainFoliageItem[] = [];
  const attempts = Math.max(target * 4, 60);

  for (let i = 0; i < attempts && items.length < target; i += 1) {
    const x = Math.round(rng() * mapWidth);
    const y = Math.round(rng() * mapHeight);
    const gx = (x / Math.max(1, mapWidth)) * (buffers.cols - 1);
    const gy = (y / Math.max(1, mapHeight)) * (buffers.rows - 1);
    const cellIndex = clampInt(gy, 0, buffers.rows - 1) * buffers.cols + clampInt(gx, 0, buffers.cols - 1);
    const control = decodeControl(buffers.controls[cellIndex]);
    if (control.hole) continue;
    const h = sampleHeightBilinear(buffers.heights, buffers.cols, buffers.rows, gx, gy);
    if (h <= terrain.water_level + 0.025) continue;
    const slope = terrainSlopeAt(buffers.heights, buffers.cols, buffers.rows, gx, gy, 2.5 + terrain.relief * 7);
    if (slope > 0.52) continue;
    if (excludePolygons.some((poly) => poly.length >= 3 && pointInPolygon([x, y], poly))) continue;

    // Slight clustering using noise keeps groves natural.
    const grove = valueNoise2d((x / mapWidth) * 6, (y / mapHeight) * 6, hashSeed(terrain.seed) + 601);
    if (grove < 0.28 && rng() > 0.35) continue;

    const kind = kinds[Math.floor(rng() * kinds.length)];
    items.push({
      id: `fol-${i}`,
      kind: SLUG.test(kind) ? kind : "tree",
      x,
      y,
      scale: Number((0.6 + rng() * 0.75).toFixed(2)),
      rotation: Math.round(rng() * 360) % 360,
      shade: Number((0.75 + rng() * 0.4).toFixed(2)),
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Sculpting & Painting Brushes (immutable, undoable)
// ---------------------------------------------------------------------------

export function applyTerrainBrush(
  terrain: MapTerrain,
  mapPoint: Point,
  mapWidth: number,
  mapHeight: number,
  options: {
    mode: TerrainBrushMode;
    radius: number;
    strength: number;
    textureId?: number;
    angle?: number;
    scale?: number;
    targetHeight?: number;
    recipe?: TerrainGenerationRecipe;
  },
): MapTerrain {
  const buffers = decodeTerrainBuffers(terrain);
  if (!buffers) return terrain;
  const { cols, rows, heights, controls, wetness } = buffers;
  const cx = (mapPoint[0] / Math.max(1, mapWidth)) * (cols - 1);
  const cy = (mapPoint[1] / Math.max(1, mapHeight)) * (rows - 1);
  const rx = Math.max(1, (options.radius / Math.max(1, mapWidth)) * (cols - 1));
  const ry = Math.max(1, (options.radius / Math.max(1, mapHeight)) * (rows - 1));
  const strength = clamp(options.strength, 0.05, 1);
  const flattenTarget = options.targetHeight ?? sampleHeightBilinear(heights, cols, rows, cx, cy);
  const nextHeights = new Float32Array(heights);
  const seedNum = hashSeed(terrain.seed);

  const xMin = Math.max(0, Math.floor(cx - rx));
  const xMax = Math.min(cols - 1, Math.ceil(cx + rx));
  const yMin = Math.max(0, Math.floor(cy - ry));
  const yMax = Math.min(rows - 1, Math.ceil(cy + ry));
  const texId = clampInt(options.textureId ?? 0, 0, TERRAIN_MAX_TEXTURES - 1);

  for (let y = yMin; y <= yMax; y += 1) {
    for (let x = xMin; x <= xMax; x += 1) {
      const dist = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (dist > 1) continue;
      const falloff = (1 - dist * dist) ** 1.5;
      const weight = falloff * strength;
      const index = y * cols + x;

      switch (options.mode) {
        case "raise":
          nextHeights[index] = clamp(heights[index] + 0.1 * weight, 0, 1);
          break;
        case "lower":
          nextHeights[index] = clamp(heights[index] - 0.1 * weight, 0, 1);
          break;
        case "flatten":
          nextHeights[index] = lerp(heights[index], clamp(flattenTarget, 0, 1), clamp(weight * 1.15, 0, 1));
          break;
        case "smooth": {
          let sum = 0;
          let count = 0;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const nx = clampInt(x + dx, 0, cols - 1);
              const ny = clampInt(y + dy, 0, rows - 1);
              sum += heights[ny * cols + nx];
              count += 1;
            }
          }
          nextHeights[index] = lerp(heights[index], sum / count, clamp(weight, 0, 1));
          break;
        }
        case "wetness":
          wetness[index] = clampInt(wetness[index] + 95 * weight, 0, 255);
          break;
        case "paint": {
          const current = decodeControl(controls[index]);
          controls[index] = encodeControl({
            ...current,
            baseId: texId,
            overlayId: texId,
            blend: 0,
            angle: options.angle ?? current.angle,
            scale: options.scale ?? current.scale,
            autoshader: false,
          });
          break;
        }
        case "spray": {
          const current = decodeControl(controls[index]);
          const nextBlend = current.overlayId === texId
            ? clampInt(current.blend + 110 * weight, 0, 255)
            : clampInt(80 * weight + 24, 0, 255);
          controls[index] = encodeControl({
            ...current,
            overlayId: texId,
            blend: nextBlend,
            angle: options.angle ?? current.angle,
            scale: options.scale ?? current.scale,
            autoshader: false,
          });
          break;
        }
        case "hole": {
          const current = decodeControl(controls[index]);
          if (falloff > 0.2) controls[index] = encodeControl({ ...current, hole: true, navigable: false });
          break;
        }
        case "fill_hole": {
          const current = decodeControl(controls[index]);
          controls[index] = encodeControl({ ...current, hole: false, navigable: nextHeights[index] > terrain.water_level + 0.02 });
          break;
        }
        case "autoshader": {
          const current = decodeControl(controls[index]);
          if (options.recipe) {
            const slope = terrainSlopeAt(nextHeights, cols, rows, x, y, 2.5 + terrain.relief * 7);
            controls[index] = encodeControl(computeAutoshaderControl(nextHeights[index], slope, wetness[index] / 255, options.recipe, seedNum, x, y, current.hole));
          } else {
            controls[index] = encodeControl({ ...current, autoshader: true });
          }
          break;
        }
      }
    }
  }

  // Re-evaluate autoshader cells inside sculpted area so slope/height shading follows edits live.
  if (options.recipe && (options.mode === "raise" || options.mode === "lower" || options.mode === "smooth" || options.mode === "flatten")) {
    for (let y = Math.max(0, yMin - 1); y <= Math.min(rows - 1, yMax + 1); y += 1) {
      for (let x = Math.max(0, xMin - 1); x <= Math.min(cols - 1, xMax + 1); x += 1) {
        const index = y * cols + x;
        const current = decodeControl(controls[index]);
        if (!current.autoshader) continue;
        const slope = terrainSlopeAt(nextHeights, cols, rows, x, y, 2.5 + terrain.relief * 7);
        controls[index] = encodeControl(computeAutoshaderControl(nextHeights[index], slope, wetness[index] / 255, options.recipe, seedNum, x, y, current.hole));
      }
    }
  }

  return packTerrainBuffers(terrain, { cols, rows, heights: nextHeights, controls, wetness });
}

/** Levels terrain underneath a polygon (houses/rooms/roads) and optionally clears foliage inside it. */
export function flattenTerrainUnderPolygon(
  terrain: MapTerrain,
  polygon: Point[],
  mapWidth: number,
  mapHeight: number,
  recipe?: TerrainGenerationRecipe,
  floorTextureId?: number,
): MapTerrain {
  if (polygon.length < 3) return terrain;
  const buffers = decodeTerrainBuffers(terrain);
  if (!buffers) return terrain;
  const { cols, rows, heights, controls, wetness } = buffers;

  let sum = 0;
  let insideCount = 0;
  const inside = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    const py = (y / Math.max(1, rows - 1)) * mapHeight;
    for (let x = 0; x < cols; x += 1) {
      const px = (x / Math.max(1, cols - 1)) * mapWidth;
      if (pointInPolygon([px, py], polygon)) {
        const index = y * cols + x;
        inside[index] = 1;
        sum += heights[index];
        insideCount += 1;
      }
    }
  }
  if (insideCount === 0) return terrain;
  const padHeight = Math.max(terrain.water_level + 0.04, sum / insideCount);
  const seedNum = hashSeed(terrain.seed);

  for (let i = 0; i < inside.length; i += 1) {
    if (!inside[i]) continue;
    heights[i] = padHeight;
    const current = decodeControl(controls[i]);
    if (floorTextureId !== undefined) {
      controls[i] = encodeControl({ ...current, baseId: floorTextureId, overlayId: floorTextureId, blend: 0, hole: false, navigable: true, autoshader: false });
    } else {
      controls[i] = encodeControl({ ...current, hole: false, navigable: true });
    }
  }

  if (recipe) {
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const index = y * cols + x;
        const current = decodeControl(controls[index]);
        if (!current.autoshader) continue;
        const slope = terrainSlopeAt(heights, cols, rows, x, y, 2.5 + terrain.relief * 7);
        controls[index] = encodeControl(computeAutoshaderControl(heights[index], slope, wetness[index] / 255, recipe, seedNum, x, y, current.hole));
      }
    }
  }

  const nextFoliage = terrain.foliage.filter((item) => !pointInPolygon([item.x, item.y], polygon));
  return packTerrainBuffers({ ...terrain, foliage: nextFoliage }, { cols, rows, heights, controls, wetness });
}

// ---------------------------------------------------------------------------
// Contour isoline extractor (marching squares)
// ---------------------------------------------------------------------------

export function buildContourSegments(
  terrain: MapTerrain,
  mapWidth: number,
  mapHeight: number,
  levels = [0.22, 0.36, 0.5, 0.64, 0.78, 0.9],
): Array<{ level: number; a: Point; b: Point }> {
  const buffers = decodeTerrainBuffers(terrain);
  if (!buffers) return [];
  const { cols, rows, heights } = buffers;
  const segments: Array<{ level: number; a: Point; b: Point }> = [];
  const sx = mapWidth / Math.max(1, cols - 1);
  const sy = mapHeight / Math.max(1, rows - 1);

  const edgePoint = (edge: number, x: number, y: number, h0: number, h1: number, h2: number, h3: number, level: number): Point => {
    const ratio = (a: number, b: number) => Math.abs(b - a) < 1e-6 ? 0.5 : clamp((level - a) / (b - a), 0, 1);
    switch (edge) {
      case 0: return [(x + ratio(h0, h1)) * sx, y * sy];
      case 1: return [(x + 1) * sx, (y + ratio(h1, h2)) * sy];
      case 2: return [(x + ratio(h3, h2)) * sx, (y + 1) * sy];
      default: return [x * sx, (y + ratio(h0, h3)) * sy];
    }
  };

  // Pairs of edges connected per marching-squares case (1..14).
  const TABLE: Record<number, Array<[number, number]>> = {
    1: [[3, 2]], 2: [[1, 2]], 3: [[3, 1]], 4: [[0, 1]],
    5: [[0, 3], [1, 2]], 6: [[0, 2]], 7: [[0, 3]], 8: [[0, 3]],
    9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[0, 1]], 12: [[3, 1]],
    13: [[1, 2]], 14: [[3, 2]],
  };

  for (const level of levels) {
    for (let y = 0; y < rows - 1; y += 1) {
      for (let x = 0; x < cols - 1; x += 1) {
        const h0 = heights[y * cols + x];
        const h1 = heights[y * cols + x + 1];
        const h2 = heights[(y + 1) * cols + x + 1];
        const h3 = heights[(y + 1) * cols + x];
        const mask = (h0 >= level ? 8 : 0) | (h1 >= level ? 4 : 0) | (h2 >= level ? 2 : 0) | (h3 >= level ? 1 : 0);
        const pairs = TABLE[mask];
        if (!pairs) continue;
        for (const [e1, e2] of pairs) {
          segments.push({
            level,
            a: edgePoint(e1, x, y, h0, h1, h2, h3, level),
            b: edgePoint(e2, x, y, h0, h1, h2, h3, level),
          });
        }
      }
    }
  }
  return segments;
}

// ---------------------------------------------------------------------------
// Software shader (Terrain3D bilinear index-map + height blend + wetness + hillshade)
// ---------------------------------------------------------------------------

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [80, 92, 74];
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function sampleTextureColor(
  slot: TerrainTextureSlot,
  px: number,
  py: number,
  angleStep: number,
  scaleStep: number,
): [number, number, number] {
  const base = parseHexRgb(slot.color);
  const detail = parseHexRgb(slot.detail);
  const angle = (angleStep / 16) * Math.PI * 2;
  const scale = 0.08 + scaleStep * 0.028;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const u = (px * cos - py * sin) * scale;
  const v = (px * sin + py * cos) * scale;

  let grain = 0.5;
  switch (slot.pattern) {
    case "rock":
      grain = Math.abs(Math.sin(u * 2.1 + Math.cos(v * 1.9)) * Math.cos(v * 1.7));
      break;
    case "water":
      grain = 0.5 + 0.5 * Math.sin(u * 1.6 + Math.sin(v * 0.9) * 1.8);
      break;
    case "brick":
      grain = ((Math.floor(u * 1.2) + Math.floor(v * 1.2)) % 2 === 0 ? 0.65 : 0.35);
      break;
    case "mud":
      grain = 0.5 + 0.5 * Math.sin(u * 0.9 + v * 1.1) * Math.cos(u * 1.4 - v * 0.8);
      break;
    case "ash":
    case "sand":
      grain = 0.5 + 0.5 * Math.sin(u * 3.1 + v * 0.6) * Math.cos(v * 2.7);
      break;
    default:
      grain = 0.5 + 0.5 * Math.sin(u * 1.7) * Math.cos(v * 1.5);
  }
  const mix = clamp(grain * slot.roughness * 0.72, 0, 1);
  return [lerp(base[0], detail[0], mix), lerp(base[1], detail[1], mix), lerp(base[2], detail[2], mix)];
}

/**
 * Renders the terrain into an RGBA buffer using manual bilinear control-map
 * sampling, height-weighted blending, UV angle/scale detiling, wetness
 * darkening, water depth tinting, hole masking and Lambert hillshading.
 */
export function renderTerrainRgba(
  terrain: MapTerrain,
  textures: TerrainTextureSlot[],
  pixelWidth: number,
  pixelHeight: number,
  options: { ambientTint?: [number, number, number]; lightDir?: [number, number, number] } = {},
): Uint8ClampedArray<ArrayBuffer> | null {
  const buffers = decodeTerrainBuffers(terrain);
  if (!buffers || pixelWidth < 4 || pixelHeight < 4) return null;
  const { cols, rows, heights, controls, wetness } = buffers;
  const byId = new Map(textures.map((slot) => [slot.id, slot]));
  const fallback: TerrainTextureSlot = textures[0] ?? {
    id: 0, slug: "grass", label: "Grama", color: "#3f5a36", detail: "#4f6d43", heightBias: 0.5, roughness: 0.6, pattern: "grass",
  };
  const light = options.lightDir ?? [-0.55, -0.45, 0.7];
  const lLen = Math.hypot(light[0], light[1], light[2]) || 1;
  const lx = light[0] / lLen;
  const ly = light[1] / lLen;
  const lz = light[2] / lLen;
  const tint = options.ambientTint ?? [1, 1, 1];

  const out = new Uint8ClampedArray(pixelWidth * pixelHeight * 4);
  const reliefScale = 2.6 + terrain.relief * 7.2;

  for (let py = 0; py < pixelHeight; py += 1) {
    const gy = (py / Math.max(1, pixelHeight - 1)) * (rows - 1);
    const y0 = Math.floor(gy);
    const y1 = Math.min(rows - 1, y0 + 1);
    const fy = gy - y0;

    for (let px = 0; px < pixelWidth; px += 1) {
      const gx = (px / Math.max(1, pixelWidth - 1)) * (cols - 1);
      const x0 = Math.floor(gx);
      const x1 = Math.min(cols - 1, x0 + 1);
      const fx = gx - x0;

      // Nearest cell decides discrete flags (hole); 4 surrounding cells drive bilinear blend.
      const nx = fx < 0.5 ? x0 : x1;
      const ny = fy < 0.5 ? y0 : y1;
      const centerCtrl = decodeControl(controls[ny * cols + nx]);
      const offset = (py * pixelWidth + px) * 4;
      if (centerCtrl.hole) {
        out[offset] = 10;
        out[offset + 1] = 11;
        out[offset + 2] = 14;
        out[offset + 3] = 255;
        continue;
      }

      const c00 = decodeControl(controls[y0 * cols + x0]);
      const c10 = decodeControl(controls[y0 * cols + x1]);
      const c01 = decodeControl(controls[y1 * cols + x0]);
      const c11 = decodeControl(controls[y1 * cols + x1]);
      const weights = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
      const samples = [c00, c10, c01, c11];

      let r = 0;
      let g = 0;
      let b = 0;
      for (let s = 0; s < 4; s += 1) {
        const w = weights[s];
        if (w <= 0) continue;
        const ctrl = samples[s];
        const baseSlot = byId.get(ctrl.baseId) ?? fallback;
        const overlaySlot = byId.get(ctrl.overlayId) ?? baseSlot;
        const cBase = sampleTextureColor(baseSlot, px, py, ctrl.angle, ctrl.scale);
        const cOver = sampleTextureColor(overlaySlot, px, py, (ctrl.angle + 5) & 15, ctrl.scale);
        // Height-aware blend inspired by Terrain3D shader_design.md.
        const rawBlend = ctrl.blend / 255;
        const heightBias = (overlaySlot.heightBias - baseSlot.heightBias) * 0.25;
        const hBlend = smoothstep(0.08, 0.92, clamp(rawBlend + heightBias * Math.sin(rawBlend * Math.PI), 0, 1));
        r += lerp(cBase[0], cOver[0], hBlend) * w;
        g += lerp(cBase[1], cOver[1], hBlend) * w;
        b += lerp(cBase[2], cOver[2], hBlend) * w;
      }

      const h = sampleHeightBilinear(heights, cols, rows, gx, gy);
      const wet = lerp(
        lerp(wetness[y0 * cols + x0], wetness[y0 * cols + x1], fx),
        lerp(wetness[y1 * cols + x0], wetness[y1 * cols + x1], fx),
        fy,
      ) / 255;

      // Hillshade from central-difference normals.
      const [normX, normY, normZ] = terrainNormalAt(heights, cols, rows, gx, gy, reliefScale);
      const lambert = clamp(normX * lx + normY * ly + normZ * lz, 0.28, 1.18);
      const elevAo = 0.8 + h * 0.28;
      let shade = lambert * elevAo;

      // Wetness darkening (Terrain3D color/wetness effect).
      const wetDarken = 1 - wet * 0.24;
      r *= shade * wetDarken * tint[0];
      g *= shade * wetDarken * tint[1];
      b *= shade * wetDarken * tint[2];

      // Subtle water surface bathymetry + specular highlight below water level.
      if (h <= terrain.water_level) {
        const depth = clamp((terrain.water_level - h) / Math.max(0.05, terrain.water_level), 0, 1);
        const shallow: [number, number, number] = [48, 92, 106];
        const deep: [number, number, number] = [18, 42, 56];
        const waterR = lerp(shallow[0], deep[0], depth) * tint[0];
        const waterG = lerp(shallow[1], deep[1], depth) * tint[1];
        const waterB = lerp(shallow[2], deep[2], depth) * tint[2];
        const waterAlpha = clamp(0.45 + depth * 0.48, 0.45, 0.92);
        r = lerp(r, waterR, waterAlpha);
        g = lerp(g, waterG, waterAlpha);
        b = lerp(b, waterB, waterAlpha);
        if (depth < 0.08) {
          r = lerp(r, 185, 0.18);
          g = lerp(g, 208, 0.18);
          b = lerp(b, 214, 0.18);
        }
      }

      out[offset] = clampInt(r, 0, 255);
      out[offset + 1] = clampInt(g, 0, 255);
      out[offset + 2] = clampInt(b, 0, 255);
      out[offset + 3] = 255;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Validation & parsing (mirrored cleanly on MapDocumentV2)
// ---------------------------------------------------------------------------

export function parseMapTerrain(value: unknown): MapTerrain | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (raw.version !== 1) return null;
  const cols = raw.cols;
  const rows = raw.rows;
  if (typeof cols !== "number" || !Number.isInteger(cols) || cols < TERRAIN_MIN_DIM || cols > TERRAIN_MAX_DIM) return null;
  if (typeof rows !== "number" || !Number.isInteger(rows) || rows < TERRAIN_MIN_DIM || rows > TERRAIN_MAX_DIM) return null;
  if (typeof raw.seed !== "string" || raw.seed.length > 128) return null;
  if (typeof raw.biome !== "string" || !SLUG.test(raw.biome)) return null;
  if (typeof raw.heights_b64 !== "string" || typeof raw.controls_b64 !== "string" || typeof raw.wetness_b64 !== "string") return null;

  const count = cols * rows;
  if (!decodeHeights(raw.heights_b64, count) || !decodeControls(raw.controls_b64, count) || !decodeWetness(raw.wetness_b64, count)) return null;

  const foliageRaw = Array.isArray(raw.foliage) ? raw.foliage : [];
  if (foliageRaw.length > TERRAIN_MAX_FOLIAGE) return null;
  const foliage: TerrainFoliageItem[] = [];
  for (const item of foliageRaw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const entry = item as Record<string, unknown>;
    if (typeof entry.id !== "string" || !ID.test(entry.id)) return null;
    if (typeof entry.kind !== "string" || !SLUG.test(entry.kind)) return null;
    if (typeof entry.x !== "number" || !Number.isFinite(entry.x) || entry.x < 0 || entry.x > 10_000) return null;
    if (typeof entry.y !== "number" || !Number.isFinite(entry.y) || entry.y < 0 || entry.y > 10_000) return null;
    const scale = typeof entry.scale === "number" && Number.isFinite(entry.scale) ? clamp(entry.scale, 0.25, 3) : 1;
    const rotation = typeof entry.rotation === "number" && Number.isFinite(entry.rotation) ? ((entry.rotation % 360) + 360) % 360 : 0;
    const shade = typeof entry.shade === "number" && Number.isFinite(entry.shade) ? clamp(entry.shade, 0.4, 1.4) : 1;
    foliage.push({ id: entry.id, kind: entry.kind, x: entry.x, y: entry.y, scale, rotation, shade });
  }

  return {
    version: 1,
    cols,
    rows,
    seed: raw.seed,
    system_key: typeof raw.system_key === "string" ? raw.system_key : null,
    biome: raw.biome,
    ...(typeof raw.variation_key === "string" && raw.variation_key.length <= 48 ? { variation_key: raw.variation_key } : {}),
    ...(typeof raw.variation_value === "string" && raw.variation_value.length <= 80 ? { variation_value: raw.variation_value } : {}),
    intensity: typeof raw.intensity === "number" && Number.isFinite(raw.intensity) ? clamp(raw.intensity, 0, 1) : 0.35,
    water_level: typeof raw.water_level === "number" && Number.isFinite(raw.water_level) ? clamp(raw.water_level, 0, 0.85) : 0.28,
    relief: typeof raw.relief === "number" && Number.isFinite(raw.relief) ? clamp(raw.relief, 0.05, 1) : 0.5,
    wetness_level: typeof raw.wetness_level === "number" && Number.isFinite(raw.wetness_level) ? clamp(raw.wetness_level, 0, 1) : 0.35,
    foliage_density: typeof raw.foliage_density === "number" && Number.isFinite(raw.foliage_density) ? clamp(raw.foliage_density, 0, 1) : 0.4,
    show_contours: raw.show_contours !== false,
    heights_b64: raw.heights_b64,
    controls_b64: raw.controls_b64,
    wetness_b64: raw.wetness_b64,
    foliage,
  };
}

export function validateMapTerrain(terrain: MapTerrain): string {
  const parsed = parseMapTerrain(terrain);
  if (!parsed) return "Os dados de terreno do mapa estão fora do formato aceito.";
  return "";
}
