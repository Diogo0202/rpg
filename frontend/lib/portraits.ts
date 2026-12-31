/**
 * Character portraits: pure rules shared by the upload flow and the tests.
 * Objects live in the private `character-portraits` bucket at
 * {campaign_id}/{uploader_id}/{uuid}.webp (see the 20261023100000 migration).
 */
export const PORTRAIT_BUCKET = "character-portraits";
export const PORTRAIT_MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const PORTRAIT_MAX_STORED_BYTES = 2 * 1024 * 1024;
export const PORTRAIT_SIZE = 512;
/** Variantes ao lado da principal. A principal (512) é o que `portrait_path` guarda. */
export const PORTRAIT_VARIANT_SIZES = [128, 1024] as const;
export const PORTRAIT_SMALL_SIZE = 128;
export const PORTRAIT_MAX_ZOOM = 4;
export const PORTRAIT_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"];

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.webp$`);

/** Returns a message for files the browser should not even try to process. */
export function validatePortraitFile(file: { type: string; size: number }): string {
  if (!PORTRAIT_INPUT_TYPES.includes(file.type)) return "Envie uma foto em JPG, PNG ou WebP.";
  if (file.size <= 0) return "O arquivo da foto está vazio.";
  if (file.size > PORTRAIT_MAX_INPUT_BYTES) return "A foto original deve ter até 10 MB.";
  return "";
}

export function portraitObjectPath(campaignId: string, uploaderId: string, objectId: string): string {
  return `${campaignId}/${uploaderId}/${objectId}.webp`;
}

export function parsePortraitPath(path: string): { campaignId: string; uploaderId: string } | null {
  const match = PATH.exec(path);
  return match ? { campaignId: match[1], uploaderId: match[2] } : null;
}

/** Centre square crop of a width×height image, as source rectangle. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

/** Zoom e centro do recorte; o centro vai de 0 a 1 em relação à largura e à altura. */
export type PortraitFraming = { zoom: number; cx: number; cy: number };
export const DEFAULT_FRAMING: PortraitFraming = { zoom: 1, cx: 0.5, cy: 0.5 };

const bounded = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Retângulo quadrado de origem, sempre dentro da imagem. Zoom 1 e centro padrão dão `squareCrop`. */
export function cropRect(width: number, height: number, framing: PortraitFraming = DEFAULT_FRAMING): { sx: number; sy: number; size: number } {
  const zoom = bounded(framing.zoom, 1, PORTRAIT_MAX_ZOOM, 1);
  const size = Math.max(1, Math.floor(Math.min(width, height) / zoom));
  const start = (center: number, length: number) =>
    Math.min(length - size, Math.max(0, Math.floor(bounded(center, 0, 1, 0.5) * length - size / 2)));
  return { sx: start(framing.cx, width), sy: start(framing.cy, height), size };
}

/** Puxa o centro para onde o recorte de fato fica, para o arraste não acumular fora da imagem. */
export function clampFraming(width: number, height: number, framing: PortraitFraming): PortraitFraming {
  const zoom = bounded(framing.zoom, 1, PORTRAIT_MAX_ZOOM, 1);
  const half = Math.min(width, height) / zoom / 2;
  return {
    zoom,
    cx: bounded(framing.cx, half / width, 1 - half / width, 0.5),
    cy: bounded(framing.cy, half / height, 1 - half / height, 0.5),
  };
}

/** Arraste de `dx`, `dy` pixels sobre uma área de `view` pixels: a foto acompanha o dedo. */
export function panFraming(width: number, height: number, framing: PortraitFraming, dx: number, dy: number, view: number): PortraitFraming {
  const start = clampFraming(width, height, framing);
  const scale = Math.min(width, height) / start.zoom / view;
  return clampFraming(width, height, { zoom: start.zoom, cx: start.cx - (dx * scale) / width, cy: start.cy - (dy * scale) / height });
}

/** Tamanhos a gerar para um recorte: 512 sempre; as variantes, só sem ampliar o original. */
export function portraitSizes(cropSize: number): number[] {
  return [PORTRAIT_SIZE, ...PORTRAIT_VARIANT_SIZES.filter((size) => cropSize >= size)];
}

/** Nome do objeto de um tamanho: a principal é o próprio caminho; a variante ganha `-{tamanho}`. */
export function portraitVariantPath(path: string, size: number): string {
  return size === PORTRAIT_SIZE ? path : path.replace(/\.webp$/, `-${size}.webp`);
}

/** A principal e todas as variantes possíveis, para apagar de uma vez. */
export function portraitObjectPaths(path: string): string[] {
  return [path, ...PORTRAIT_VARIANT_SIZES.map((size) => portraitVariantPath(path, size))];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
