/**
 * Per-system drawing kits for the top-down map editor. Every material, prop
 * and icon is drawn with in-house SVG primitives: no third-party art and no
 * WebGL, so maps stay light on phones at the table.
 */

export type MapTheme = "medieval" | "modern";
export type FillPattern =
  | "none" | "planks" | "hatch" | "dots" | "bricks" | "tiles" | "waves" | "stripes"
  | "grass" | "park_grass" | "dirt" | "cobblestone" | "stone_floor" | "water"
  | "asphalt" | "road_lines" | "sidewalk" | "tile_floor" | "carpet" | "parquet";

export type FloorMaterial = {
  id: string;
  label: string;
  fill: string;
  detail: string;
  pattern: FillPattern;
  accent?: string;
  shadow?: string;
  highlight?: string;
  tileSize?: number;
};

export type WallStyle = "stone" | "wood" | "palisade" | "ruin" | "concrete" | "brick" | "glass" | "chain_fence" | "drywall";
export type WallMaterial = {
  id: string;
  label: string;
  color: string;
  edge: string;
  thickness: number;
  dash?: string;
  highlight?: string;
  detail?: string;
  style?: WallStyle;
};

export type DoorKind = "wooden" | "iron_gate" | "secret" | "door" | "rolling_shutter" | "glass_door" | "hidden";
export type DoorStyle = {
  id: string;
  label: string;
  color: string;
  secret?: boolean;
  accent?: string;
  frame?: string;
  kind?: DoorKind;
};

/** Props are composed of simple SVG shapes in a 100×100 box centred on the prop. */
export type PropShape =
  | { shape: "rect"; x: number; y: number; w: number; h: number; r?: number; fill: string; stroke?: string; strokeWidth?: number; opacity?: number; rotate?: number }
  | { shape: "circle"; cx: number; cy: number; r: number; fill: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { shape: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: string; stroke?: string; strokeWidth?: number; opacity?: number; rotate?: number }
  | { shape: "polygon"; points: string; fill: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { shape: "path"; d: string; fill: string; stroke?: string; strokeWidth?: number; opacity?: number; linecap?: "butt" | "round" | "square"; linejoin?: "miter" | "round" | "bevel" }
  | { shape: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; opacity?: number; linecap?: "butt" | "round" | "square" };

export type PropDefinition = { id: string; label: string; size: number; shapes: PropShape[] };
/** 24×24 single-path glyphs shown inside NPC and item pins. */
export type PinIcon = { id: string; label: string; path: string };

export type MapKit = {
  theme: MapTheme;
  label: string;
  background: string;
  /** Default floor for new houses; differs from the outdoor background. */
  houseFloor: string;
  floors: FloorMaterial[];
  walls: WallMaterial[];
  doors: DoorStyle[];
  props: PropDefinition[];
  npcIcons: PinIcon[];
  itemIcons: PinIcon[];
};

const PERSON = "M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-7 18c0-4 3.1-7 7-7s7 3 7 7z";
const SKULL = "M12 2c-4.4 0-8 3.1-8 7.5 0 2.4 1 4 2.5 5V18h3v-2h1v2h3v-2h1v2h3v-3.5c1.5-1 2.5-2.6 2.5-5C20 5.1 16.4 2 12 2zm-3.5 9a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zm7 0a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z";
const KEY = "M7.5 9a4.5 4.5 0 1 1 4.2 6H11v2H9v2H6v-3l3.3-3.3A4.5 4.5 0 0 1 7.5 9zm2.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z";
const CHEST = "M3 9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v1H3zm0 3h18v7H3zm8 1v3h2v-3z";

export const MEDIEVAL_KIT: MapKit = {
  theme: "medieval",
  label: "Medieval",
  background: "grass",
  houseFloor: "wood_planks",
  floors: [
    { id: "grass", label: "Grama", fill: "#3e5934", detail: "#4f7041", accent: "#6b8b51", shadow: "#2a3e23", highlight: "#c8b878", pattern: "grass", tileSize: 500 },
    { id: "dirt", label: "Terra batida", fill: "#694f34", detail: "#533d27", accent: "#7c6042", shadow: "#3e2d1c", highlight: "#9a8266", pattern: "dirt", tileSize: 500 },
    { id: "cobblestone", label: "Calçamento", fill: "#6f6960", detail: "#524d45", accent: "#817a6f", shadow: "#322e28", highlight: "#a69e92", pattern: "cobblestone", tileSize: 500 },
    { id: "wood_planks", label: "Tábuas", fill: "#7a5530", detail: "#573b20", accent: "#8e643a", shadow: "#342211", highlight: "#a97e50", pattern: "planks", tileSize: 500 },
    { id: "stone_floor", label: "Piso de pedra", fill: "#5f5e59", detail: "#474642", accent: "#71706a", shadow: "#2f2e2b", highlight: "#95938c", pattern: "stone_floor", tileSize: 500 },
    { id: "water", label: "Água", fill: "#2a5462", detail: "#3b7182", accent: "#214450", shadow: "#19353f", highlight: "#7fc1d0", pattern: "water", tileSize: 500 },
  ],
  walls: [
    { id: "stone", label: "Pedra", color: "#8c8880", edge: "#2e2c28", thickness: 70, highlight: "#b7b2a8", detail: "#56534d", style: "stone" },
    { id: "wood", label: "Madeira", color: "#6f4b29", edge: "#2d1c0d", thickness: 50, highlight: "#966b41", detail: "#482e17", style: "wood" },
    { id: "palisade", label: "Paliçada", color: "#7d5a34", edge: "#2d1c0d", thickness: 60, dash: "60 25", highlight: "#a87e4e", detail: "#4b3218", style: "palisade" },
    { id: "ruin", label: "Ruína", color: "#77736a", edge: "#302e2a", thickness: 60, dash: "140 70", highlight: "#a09b90", detail: "#4c4a44", style: "ruin" },
  ],
  doors: [
    { id: "wooden", label: "Porta de madeira", color: "#976838", accent: "#593b1c", frame: "#382512", kind: "wooden" },
    { id: "iron_gate", label: "Portão de ferro", color: "#5f6772", accent: "#98a2b0", frame: "#282c32", kind: "iron_gate" },
    { id: "secret", label: "Passagem secreta", color: "#88847c", accent: "#b8b3a8", frame: "#3e3c38", secret: true, kind: "secret" },
  ],
  props: [
    {
      id: "table",
      label: "Mesa",
      size: 260,
      shapes: [
        { shape: "rect", x: -42, y: -25, w: 90, h: 60, r: 7, fill: "#0e0c08", opacity: 0.36 },
        { shape: "rect", x: -45, y: -30, w: 90, h: 60, r: 6, fill: "#875d34", stroke: "#2f1e0e", strokeWidth: 2.6 },
        { shape: "rect", x: -42, y: -27, w: 84, h: 17, r: 3, fill: "#94683c" },
        { shape: "rect", x: -42, y: -8, w: 84, h: 16, r: 2, fill: "#7d542e" },
        { shape: "rect", x: -42, y: 10, w: 84, h: 17, r: 3, fill: "#8c6137" },
        { shape: "line", x1: -43, y1: -9, x2: 43, y2: -9, stroke: "#482f16", width: 1.8, opacity: 0.8 },
        { shape: "line", x1: -43, y1: 9, x2: 43, y2: 9, stroke: "#482f16", width: 1.8, opacity: 0.8 },
        { shape: "path", d: "M-34 -18 Q-12 -22 14 -17 T36 -20 M-32 0 Q-4 4 22 -1 M-36 19 Q-8 15 26 20", fill: "none", stroke: "#5c3d1f", opacity: 0.48, strokeWidth: 1.2 },
        { shape: "rect", x: -44, y: -29, w: 8, h: 8, r: 1, fill: "#4a4640", stroke: "#23201c", strokeWidth: 0.8 },
        { shape: "rect", x: 36, y: -29, w: 8, h: 8, r: 1, fill: "#4a4640", stroke: "#23201c", strokeWidth: 0.8 },
        { shape: "rect", x: -44, y: 21, w: 8, h: 8, r: 1, fill: "#4a4640", stroke: "#23201c", strokeWidth: 0.8 },
        { shape: "rect", x: 36, y: 21, w: 8, h: 8, r: 1, fill: "#4a4640", stroke: "#23201c", strokeWidth: 0.8 },
        { shape: "line", x1: -40, y1: -26, x2: 38, y2: -26, stroke: "#d4aa74", width: 1.6, opacity: 0.42, linecap: "round" },
      ],
    },
    {
      id: "barrel",
      label: "Barril",
      size: 160,
      shapes: [
        { shape: "ellipse", cx: 4, cy: 6, rx: 41, ry: 39, fill: "#0d0b08", opacity: 0.4 },
        { shape: "circle", cx: 0, cy: 0, r: 41, fill: "#5c3c1f", stroke: "#2b1b0c", strokeWidth: 2.5 },
        { shape: "circle", cx: 0, cy: 0, r: 37, fill: "#494d52", stroke: "#232528", strokeWidth: 1.6 },
        { shape: "circle", cx: 0, cy: 0, r: 31, fill: "#805832", stroke: "#3a2512", strokeWidth: 2 },
        { shape: "line", x1: -20, y1: -23, x2: -20, y2: 23, stroke: "#4a3017", width: 1.7, opacity: 0.78 },
        { shape: "line", x1: -7, y1: -30, x2: -7, y2: 30, stroke: "#4a3017", width: 1.7, opacity: 0.78 },
        { shape: "line", x1: 7, y1: -30, x2: 7, y2: 30, stroke: "#4a3017", width: 1.7, opacity: 0.78 },
        { shape: "line", x1: 20, y1: -23, x2: 20, y2: 23, stroke: "#4a3017", width: 1.7, opacity: 0.78 },
        { shape: "circle", cx: 0, cy: 0, r: 28, fill: "none", stroke: "#b78d5c", strokeWidth: 1.5, opacity: 0.32 },
        { shape: "path", d: "M-22 -24 A32 32 0 0 1 18 -27", fill: "none", stroke: "#a8b2be", strokeWidth: 2.2, opacity: 0.45, linecap: "round" },
        { shape: "circle", cx: 12, cy: -10, r: 4.5, fill: "#422a13", stroke: "#241608", strokeWidth: 1 },
        { shape: "circle", cx: -32, cy: -18, r: 1.5, fill: "#b0b8c2" },
        { shape: "circle", cx: 32, cy: 18, r: 1.5, fill: "#7c848e" },
      ],
    },
    {
      id: "chest",
      label: "Baú",
      size: 180,
      shapes: [
        { shape: "rect", x: -37, y: -21, w: 80, h: 52, r: 5, fill: "#0e0b08", opacity: 0.38 },
        { shape: "rect", x: -41, y: -27, w: 82, h: 54, r: 5, fill: "#7d5024", stroke: "#2b1909", strokeWidth: 2.6 },
        { shape: "rect", x: -38, y: -24, w: 76, h: 20, r: 3, fill: "#996532" },
        { shape: "rect", x: -38, y: -2, w: 76, h: 26, r: 2, fill: "#6f451d" },
        { shape: "rect", x: -30, y: -26, w: 8, h: 52, r: 1, fill: "#4e4c49", stroke: "#242220", strokeWidth: 1 },
        { shape: "rect", x: 22, y: -26, w: 8, h: 52, r: 1, fill: "#4e4c49", stroke: "#242220", strokeWidth: 1 },
        { shape: "line", x1: -40, y1: -3, x2: 40, y2: -3, stroke: "#c9a24a", width: 5.5 },
        { shape: "line", x1: -40, y1: -5, x2: 40, y2: -5, stroke: "#ebd082", width: 1.5, opacity: 0.6 },
        { shape: "rect", x: -8, y: -9, w: 16, h: 14, r: 2.5, fill: "#cfa648", stroke: "#402f10", strokeWidth: 1.4 },
        { shape: "circle", cx: 0, cy: -2, r: 2.3, fill: "#2c1e08" },
        { shape: "circle", cx: -26, cy: -18, r: 1.3, fill: "#b0ada6" },
        { shape: "circle", cx: 26, cy: -18, r: 1.3, fill: "#b0ada6" },
        { shape: "circle", cx: -26, cy: 17, r: 1.3, fill: "#918e87" },
        { shape: "circle", cx: 26, cy: 17, r: 1.3, fill: "#918e87" },
      ],
    },
    {
      id: "campfire",
      label: "Fogueira",
      size: 200,
      shapes: [
        { shape: "circle", cx: 0, cy: 0, r: 48, fill: "#f08c2b", opacity: 0.14 },
        { shape: "circle", cx: 0, cy: 0, r: 43, fill: "#38302a", stroke: "#201b17", strokeWidth: 1.6, opacity: 0.85 },
        { shape: "ellipse", cx: 0, cy: -34, rx: 10, ry: 7.5, fill: "#6e6962", stroke: "#282522", strokeWidth: 1.5, rotate: 8 },
        { shape: "ellipse", cx: 24, cy: -24, rx: 9.5, ry: 7, fill: "#5f5a54", stroke: "#282522", strokeWidth: 1.5, rotate: 42 },
        { shape: "ellipse", cx: 34, cy: 1, rx: 8.5, ry: 10, fill: "#69635b", stroke: "#282522", strokeWidth: 1.5, rotate: 10 },
        { shape: "ellipse", cx: 24, cy: 25, rx: 10, ry: 7, fill: "#56524c", stroke: "#282522", strokeWidth: 1.5, rotate: -35 },
        { shape: "ellipse", cx: 0, cy: 34, rx: 11, ry: 7.5, fill: "#4f4b46", stroke: "#282522", strokeWidth: 1.5, rotate: -6 },
        { shape: "ellipse", cx: -24, cy: 24, rx: 9.5, ry: 7.5, fill: "#59544e", stroke: "#282522", strokeWidth: 1.5, rotate: 38 },
        { shape: "ellipse", cx: -34, cy: 0, rx: 8.5, ry: 10.5, fill: "#6d675f", stroke: "#282522", strokeWidth: 1.5, rotate: -8 },
        { shape: "ellipse", cx: -23, cy: -25, rx: 10, ry: 7, fill: "#7a746b", stroke: "#282522", strokeWidth: 1.5, rotate: -40 },
        { shape: "line", x1: -22, y1: -14, x2: 22, y2: 14, stroke: "#3b2412", width: 9, linecap: "round" },
        { shape: "line", x1: -20, y1: 16, x2: 21, y2: -15, stroke: "#2b1a0c", width: 9, linecap: "round" },
        { shape: "line", x1: -3, y1: -24, x2: 3, y2: 24, stroke: "#472c17", width: 7, linecap: "round" },
        { shape: "path", d: "M0 -24 C10 -14 21 -6 19 8 C17 20 8 24 -2 22 C-14 21 -21 11 -17 -2 C-14 -12 -6 -16 0 -24 Z", fill: "#c94a1c", opacity: 0.92 },
        { shape: "path", d: "M2 -16 C10 -8 14 -1 12 8 C10 15 3 18 -4 16 C-11 14 -13 6 -10 -2 C-7 -9 -2 -11 2 -16 Z", fill: "#ee9128" },
        { shape: "path", d: "M-1 -9 C5 -4 7 2 5 8 C3 12 -3 13 -6 9 C-9 5 -7 -3 -1 -9 Z", fill: "#ffe27d" },
        { shape: "circle", cx: -12, cy: -8, r: 2.2, fill: "#ffae42", opacity: 0.8 },
        { shape: "circle", cx: 14, cy: 11, r: 1.8, fill: "#ff8c24", opacity: 0.75 },
      ],
    },
    {
      id: "tree",
      label: "Árvore",
      size: 420,
      shapes: [
        { shape: "path", d: "M10 -34 C28 -36 45 -22 47 -4 C51 12 42 32 24 41 C9 48 -11 47 -25 36 C-40 24 -44 3 -36 -14 C-28 -30 -9 -33 10 -34 Z", fill: "#0c1409", opacity: 0.34 },
        { shape: "path", d: "M0 -46 C17 -48 33 -37 39 -22 C48 -11 48 8 38 21 C32 36 16 45 0 43 C-16 47 -32 38 -39 23 C-49 9 -47 -10 -37 -24 C-31 -39 -16 -46 0 -46 Z", fill: "#21381d", stroke: "#142211", strokeWidth: 2 },
        { shape: "circle", cx: -18, cy: -16, r: 22, fill: "#2f4e29" },
        { shape: "circle", cx: 17, cy: -15, r: 21, fill: "#2b4725" },
        { shape: "circle", cx: 20, cy: 14, r: 20, fill: "#253e20" },
        { shape: "circle", cx: -17, cy: 16, r: 21, fill: "#284323" },
        { shape: "circle", cx: 0, cy: 1, r: 24, fill: "#36592e" },
        { shape: "circle", cx: -11, cy: -11, r: 16, fill: "#466f3b" },
        { shape: "circle", cx: 9, cy: -9, r: 13, fill: "#3f6535" },
        { shape: "circle", cx: -16, cy: -21, r: 9, fill: "#5a8649", opacity: 0.85 },
        { shape: "circle", cx: -5, cy: -12, r: 7, fill: "#679453", opacity: 0.72 },
        { shape: "circle", cx: 11, cy: -18, r: 6, fill: "#527d43", opacity: 0.65 },
        { shape: "circle", cx: 4, cy: 5, r: 6.5, fill: "#476e3b", opacity: 0.55 },
        { shape: "path", d: "M-26 -8 Q-19 -20 -8 -16 M4 -24 Q14 -20 18 -10 M-10 18 Q2 24 14 14", fill: "none", stroke: "#182b15", strokeWidth: 1.5, opacity: 0.45, linecap: "round" },
      ],
    },
    {
      id: "cart",
      label: "Carroça",
      size: 380,
      shapes: [
        { shape: "rect", x: -40, y: -21, w: 86, h: 52, r: 5, fill: "#0e0b08", opacity: 0.36 },
        { shape: "line", x1: 42, y1: -12, x2: 50, y2: -14, stroke: "#4a321a", width: 4.5, linecap: "round" },
        { shape: "line", x1: 42, y1: 12, x2: 50, y2: 14, stroke: "#4a321a", width: 4.5, linecap: "round" },
        { shape: "rect", x: -34, y: -33, w: 22, h: 9, r: 2.5, fill: "#3e2a16", stroke: "#1d130a", strokeWidth: 1.4 },
        { shape: "rect", x: 12, y: -33, w: 22, h: 9, r: 2.5, fill: "#3e2a16", stroke: "#1d130a", strokeWidth: 1.4 },
        { shape: "rect", x: -34, y: 24, w: 22, h: 9, r: 2.5, fill: "#3e2a16", stroke: "#1d130a", strokeWidth: 1.4 },
        { shape: "rect", x: 12, y: 24, w: 22, h: 9, r: 2.5, fill: "#3e2a16", stroke: "#1d130a", strokeWidth: 1.4 },
        { shape: "rect", x: -44, y: -25, w: 88, h: 50, r: 4, fill: "#7a5632", stroke: "#2d1d0e", strokeWidth: 2.5 },
        { shape: "rect", x: -38, y: -19, w: 76, h: 38, r: 2, fill: "#624325", stroke: "#3a2511", strokeWidth: 1.5 },
        { shape: "line", x1: -37, y1: -9, x2: 37, y2: -9, stroke: "#422c16", width: 1.5 },
        { shape: "line", x1: -37, y1: 0, x2: 37, y2: 0, stroke: "#422c16", width: 1.5 },
        { shape: "line", x1: -37, y1: 9, x2: 37, y2: 9, stroke: "#422c16", width: 1.5 },
        { shape: "line", x1: -41, y1: -22, x2: 41, y2: -22, stroke: "#b28758", width: 1.6, opacity: 0.45 },
        { shape: "rect", x: -44, y: -25, w: 6, h: 6, fill: "#4a4742" },
        { shape: "rect", x: 38, y: -25, w: 6, h: 6, fill: "#4a4742" },
        { shape: "rect", x: -44, y: 19, w: 6, h: 6, fill: "#4a4742" },
        { shape: "rect", x: 38, y: 19, w: 6, h: 6, fill: "#4a4742" },
      ],
    },
    {
      id: "bed",
      label: "Cama de palha",
      size: 260,
      shapes: [
        { shape: "rect", x: -27, y: -40, w: 60, h: 90, r: 7, fill: "#0e0b08", opacity: 0.35 },
        { shape: "rect", x: -31, y: -46, w: 62, h: 92, r: 6, fill: "#694524", stroke: "#2b1a0b", strokeWidth: 2.4 },
        { shape: "rect", x: -25, y: -40, w: 50, h: 80, r: 4, fill: "#c2a562", stroke: "#6c542c", strokeWidth: 1.5 },
        { shape: "path", d: "M-22 -30 L-12 -36 M-6 -28 L8 -35 M12 -25 L22 -32 M-18 -14 L-4 -18 M6 -12 L20 -17", fill: "none", stroke: "#9c7f43", strokeWidth: 1.3, opacity: 0.65, linecap: "round" },
        { shape: "rect", x: -20, y: -37, w: 40, h: 17, r: 6, fill: "#dfd3b2", stroke: "#7f6e49", strokeWidth: 1.4 },
        { shape: "path", d: "M-13 -29 Q0 -26 13 -29", fill: "none", stroke: "#b7a57c", strokeWidth: 1.2, opacity: 0.65, linecap: "round" },
        { shape: "rect", x: -26, y: -8, w: 52, h: 50, r: 5, fill: "#7a4933", stroke: "#3b2115", strokeWidth: 1.8 },
        { shape: "path", d: "M-25 1 Q0 -3 25 1", fill: "none", stroke: "#9b644a", strokeWidth: 4, opacity: 0.7 },
        { shape: "path", d: "M-24 14 Q-6 19 24 12 M-24 28 Q4 32 24 26", fill: "none", stroke: "#542f1f", strokeWidth: 1.5, opacity: 0.55 },
        { shape: "line", x1: -28, y1: -43, x2: 28, y2: -43, stroke: "#b38353", width: 2, opacity: 0.45 },
      ],
    },
  ],
  npcIcons: [
    { id: "villager", label: "Aldeão", path: PERSON },
    { id: "innkeeper", label: "Taverneiro", path: "M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-7 18c0-4 3.1-7 7-7s7 3 7 7zM9 15h6v2H9z" },
    { id: "guard", label: "Guarda", path: "M12 2l7 3v6c0 5-3 9-7 11-4-2-7-6-7-11V5z" },
    { id: "monster", label: "Criatura", path: SKULL },
  ],
  itemIcons: [
    { id: "sword", label: "Espada", path: "M19 2l3 3-11 11 2 2-2 2-2-2-3 3-2-2 3-3-2-2 2-2 2 2z" },
    { id: "potion", label: "Poção", path: "M9 2h6v2h-1v4l5 8a4 4 0 0 1-3.5 6h-7A4 4 0 0 1 5 16l5-8V4H9z" },
    { id: "scroll", label: "Pergaminho", path: "M6 3h11a3 3 0 0 1 0 6h-1v10a3 3 0 0 1-3 3H5a3 3 0 0 1 0-6h1zm2 2v11h5a3 3 0 0 1 1 1V5z" },
    { id: "coin", label: "Moedas", path: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" },
    { id: "key", label: "Chave", path: KEY },
    { id: "chest", label: "Tesouro", path: CHEST },
    { id: "trap", label: "Armadilha", path: SKULL },
  ],
};

export const MODERN_KIT: MapKit = {
  theme: "modern",
  label: "Cidade moderna",
  background: "asphalt",
  houseFloor: "tile_floor",
  floors: [
    { id: "asphalt", label: "Asfalto", fill: "#2e3035", detail: "#3b3e45", accent: "#25272b", shadow: "#1b1c20", highlight: "#585c66", pattern: "asphalt", tileSize: 500 },
    { id: "road_lines", label: "Faixa de rua", fill: "#2e3035", detail: "#d8be52", accent: "#25272b", shadow: "#1b1c20", highlight: "#585c66", pattern: "road_lines", tileSize: 500 },
    { id: "sidewalk", label: "Calçada", fill: "#7d7b75", detail: "#575550", accent: "#8c8982", shadow: "#3e3d39", highlight: "#a8a59d", pattern: "sidewalk", tileSize: 500 },
    { id: "tile_floor", label: "Piso frio", fill: "#b8b3a8", detail: "#89847b", accent: "#c7c2b7", shadow: "#6d6961", highlight: "#ded9cf", pattern: "tile_floor", tileSize: 500 },
    { id: "carpet", label: "Carpete", fill: "#69393d", detail: "#532c30", accent: "#7b464b", shadow: "#3b1d20", highlight: "#8f585d", pattern: "carpet", tileSize: 500 },
    { id: "parquet", label: "Taco de madeira", fill: "#8c6942", detail: "#5b4125", accent: "#a17c51", shadow: "#3f2c17", highlight: "#bc986c", pattern: "parquet", tileSize: 500 },
    { id: "park_grass", label: "Grama de praça", fill: "#3e6237", detail: "#4d7844", accent: "#35552f", shadow: "#274122", highlight: "#6e9960", pattern: "park_grass", tileSize: 500 },
  ],
  walls: [
    { id: "concrete", label: "Concreto", color: "#9a9a95", edge: "#353532", thickness: 60, highlight: "#c4c3bd", detail: "#666661", style: "concrete" },
    { id: "brick", label: "Tijolo", color: "#944d37", edge: "#3a1b12", thickness: 60, highlight: "#bc6f56", detail: "#5e2d1e", style: "brick" },
    { id: "glass", label: "Vidro", color: "#8fbfd2", edge: "#2e5563", thickness: 30, highlight: "#d8f1fa", detail: "#598da0", style: "glass" },
    { id: "chain_fence", label: "Alambrado", color: "#9098a0", edge: "#40464d", thickness: 20, dash: "30 20", highlight: "#c6ced6", detail: "#5c646c", style: "chain_fence" },
    { id: "drywall", label: "Divisória", color: "#d5d1c8", edge: "#625e56", thickness: 35, highlight: "#f0ede6", detail: "#9e998e", style: "drywall" },
  ],
  doors: [
    { id: "door", label: "Porta comum", color: "#8a6842", accent: "#563d23", frame: "#2e2012", kind: "door" },
    { id: "rolling_shutter", label: "Porta de enrolar", color: "#7f878f", accent: "#4c535a", frame: "#282d32", kind: "rolling_shutter" },
    { id: "glass_door", label: "Porta de vidro", color: "#93c4d6", accent: "#dff5fc", frame: "#335866", kind: "glass_door" },
    { id: "hidden", label: "Passagem oculta", color: "#9a9a95", accent: "#c4c3bd", frame: "#42423e", secret: true, kind: "hidden" },
  ],
  props: [
    {
      id: "car",
      label: "Carro",
      size: 460,
      shapes: [
        { shape: "rect", x: -19, y: -41, w: 45, h: 92, r: 12, fill: "#0a0c10", opacity: 0.42 },
        { shape: "rect", x: -26, y: -23, w: 6, h: 9, r: 2, fill: "#384b61", stroke: "#18212b", strokeWidth: 1.2 },
        { shape: "rect", x: 20, y: -23, w: 6, h: 9, r: 2, fill: "#384b61", stroke: "#18212b", strokeWidth: 1.2 },
        { shape: "rect", x: -22, y: -46, w: 44, h: 92, r: 11, fill: "#4e6682", stroke: "#19222d", strokeWidth: 2.4 },
        { shape: "rect", x: -18, y: -43, w: 36, h: 20, r: 6, fill: "#5f7a98" },
        { shape: "path", d: "M-17 -23 L17 -23 L14 -8 L-14 -8 Z", fill: "#203344", stroke: "#101b24", strokeWidth: 1.4 },
        { shape: "path", d: "M-14 -21 L-4 -21 L-8 -10 L-12 -10 Z", fill: "#8dc6dc", opacity: 0.55 },
        { shape: "rect", x: -15, y: -8, w: 30, h: 28, r: 5, fill: "#6986a6", stroke: "#32475e", strokeWidth: 1.2 },
        { shape: "path", d: "M-14 20 L14 20 L17 31 L-17 31 Z", fill: "#203344", stroke: "#101b24", strokeWidth: 1.3 },
        { shape: "rect", x: -17, y: 31, w: 34, h: 11, r: 4, fill: "#445a73" },
        { shape: "line", x1: -11, y1: -41, x2: -11, y2: -26, stroke: "#89a5c4", width: 1.5, opacity: 0.45, linecap: "round" },
        { shape: "line", x1: 11, y1: -41, x2: 11, y2: -26, stroke: "#2b3d52", width: 1.5, opacity: 0.55, linecap: "round" },
        { shape: "rect", x: -16, y: -46, w: 9, h: 3.5, r: 1.5, fill: "#f7e7a8" },
        { shape: "rect", x: 7, y: -46, w: 9, h: 3.5, r: 1.5, fill: "#f7e7a8" },
        { shape: "rect", x: -16, y: 42.5, w: 9, h: 3.2, r: 1.2, fill: "#c93b3b" },
        { shape: "rect", x: 7, y: 42.5, w: 9, h: 3.2, r: 1.2, fill: "#c93b3b" },
      ],
    },
    {
      id: "dumpster",
      label: "Caçamba",
      size: 300,
      shapes: [
        { shape: "rect", x: -41, y: -20, w: 90, h: 50, r: 5, fill: "#0a0d0a", opacity: 0.42 },
        { shape: "rect", x: -45, y: -25, w: 90, h: 50, r: 4, fill: "#38633e", stroke: "#182c1b", strokeWidth: 2.5 },
        { shape: "rect", x: -40, y: -20, w: 38, h: 40, r: 2, fill: "#282b2e", stroke: "#141618", strokeWidth: 1.6 },
        { shape: "rect", x: 2, y: -20, w: 38, h: 40, r: 2, fill: "#2f3336", stroke: "#141618", strokeWidth: 1.6 },
        { shape: "line", x1: -32, y1: -18, x2: -32, y2: 18, stroke: "#42464b", width: 2.2 },
        { shape: "line", x1: -21, y1: -18, x2: -21, y2: 18, stroke: "#42464b", width: 2.2 },
        { shape: "line", x1: -10, y1: -18, x2: -10, y2: 18, stroke: "#42464b", width: 2.2 },
        { shape: "line", x1: 10, y1: -18, x2: 10, y2: 18, stroke: "#484d52", width: 2.2 },
        { shape: "line", x1: 21, y1: -18, x2: 21, y2: 18, stroke: "#484d52", width: 2.2 },
        { shape: "line", x1: 32, y1: -18, x2: 32, y2: 18, stroke: "#484d52", width: 2.2 },
        { shape: "rect", x: -44, y: -23, w: 88, h: 4, r: 1, fill: "#4b8053", opacity: 0.7 },
        { shape: "rect", x: -4, y: 18, w: 8, h: 5, r: 1, fill: "#6e747a" },
      ],
    },
    {
      id: "streetlight",
      label: "Poste",
      size: 140,
      shapes: [
        { shape: "circle", cx: 0, cy: 0, r: 48, fill: "#f7d66b", opacity: 0.14 },
        { shape: "circle", cx: 0, cy: 0, r: 32, fill: "#fae28e", opacity: 0.18 },
        { shape: "circle", cx: 3, cy: 4, r: 15, fill: "#0a0c0e", opacity: 0.4 },
        { shape: "circle", cx: 0, cy: 0, r: 17, fill: "#4b5056", stroke: "#222528", strokeWidth: 2 },
        { shape: "circle", cx: 0, cy: 0, r: 11, fill: "#686f78", stroke: "#2e3236", strokeWidth: 1.2 },
        { shape: "circle", cx: 0, cy: 0, r: 6.5, fill: "#fff2be" },
        { shape: "circle", cx: -2, cy: -2, r: 2.5, fill: "#ffffff", opacity: 0.9 },
      ],
    },
    {
      id: "bench",
      label: "Banco",
      size: 240,
      shapes: [
        { shape: "rect", x: -41, y: -9, w: 88, h: 28, r: 4, fill: "#0c0a08", opacity: 0.35 },
        { shape: "rect", x: -46, y: -15, w: 7, h: 30, r: 2, fill: "#2c3035", stroke: "#141618", strokeWidth: 1.2 },
        { shape: "rect", x: 39, y: -15, w: 7, h: 30, r: 2, fill: "#2c3035", stroke: "#141618", strokeWidth: 1.2 },
        { shape: "rect", x: -41, y: -13, w: 82, h: 7, r: 1.5, fill: "#8e6843", stroke: "#3a2614", strokeWidth: 1.2 },
        { shape: "rect", x: -41, y: -3.5, w: 82, h: 7, r: 1.5, fill: "#7d5a38", stroke: "#3a2614", strokeWidth: 1.2 },
        { shape: "rect", x: -41, y: 6, w: 82, h: 7, r: 1.5, fill: "#6e4d2e", stroke: "#3a2614", strokeWidth: 1.2 },
        { shape: "line", x1: -39, y1: -11, x2: 39, y2: -11, stroke: "#c49b6c", width: 1.2, opacity: 0.45 },
      ],
    },
    {
      id: "counter",
      label: "Balcão",
      size: 360,
      shapes: [
        { shape: "rect", x: -44, y: -11, w: 96, h: 32, r: 4, fill: "#0d0b0a", opacity: 0.38 },
        { shape: "rect", x: -48, y: -16, w: 96, h: 32, r: 3, fill: "#5f5852", stroke: "#26221f", strokeWidth: 2.3 },
        { shape: "rect", x: -45, y: -13, w: 90, h: 20, r: 2, fill: "#857d75" },
        { shape: "rect", x: -45, y: 7, w: 90, h: 6, r: 1, fill: "#4a433d" },
        { shape: "line", x1: -43, y1: -10, x2: 43, y2: -10, stroke: "#beb6ae", width: 1.6, opacity: 0.42 },
        { shape: "line", x1: -16, y1: -12, x2: -16, y2: 6, stroke: "#69625b", width: 1.1, opacity: 0.45 },
        { shape: "line", x1: 18, y1: -12, x2: 18, y2: 6, stroke: "#69625b", width: 1.1, opacity: 0.45 },
      ],
    },
    {
      id: "tree",
      label: "Árvore",
      size: 380,
      shapes: [
        { shape: "path", d: "M9 -32 C27 -34 42 -21 44 -4 C47 11 39 30 22 39 C8 45 -10 44 -23 34 C-37 22 -41 2 -34 -13 C-26 -29 -8 -31 9 -32 Z", fill: "#0b1409", opacity: 0.3 },
        { shape: "path", d: "M0 -44 C17 -45 31 -35 37 -20 C46 -10 46 8 36 20 C30 34 15 43 0 41 C-15 45 -30 36 -37 21 C-46 8 -44 -9 -35 -23 C-29 -37 -15 -44 0 -44 Z", fill: "#284623", stroke: "#182b15", strokeWidth: 2 },
        { shape: "circle", cx: -15, cy: -14, r: 20, fill: "#355d2f" },
        { shape: "circle", cx: 16, cy: -12, r: 19, fill: "#31542a" },
        { shape: "circle", cx: 17, cy: 13, r: 19, fill: "#2b4b25" },
        { shape: "circle", cx: -15, cy: 15, r: 19, fill: "#2e5028" },
        { shape: "circle", cx: 1, cy: 0, r: 22, fill: "#3f6c36" },
        { shape: "circle", cx: -9, cy: -10, r: 15, fill: "#4f8143" },
        { shape: "circle", cx: -14, cy: -18, r: 8, fill: "#679c57", opacity: 0.85 },
        { shape: "circle", cx: 10, cy: -14, r: 6.5, fill: "#5a8e4c", opacity: 0.7 },
        { shape: "path", d: "M-23 -6 Q-16 -18 -5 -14 M6 -22 Q15 -18 18 -8", fill: "none", stroke: "#1b3317", strokeWidth: 1.4, opacity: 0.4, linecap: "round" },
      ],
    },
    {
      id: "sofa",
      label: "Sofá",
      size: 280,
      shapes: [
        { shape: "rect", x: -41, y: -17, w: 90, h: 44, r: 9, fill: "#0c0c12", opacity: 0.36 },
        { shape: "rect", x: -45, y: -22, w: 90, h: 44, r: 8, fill: "#3b3f57", stroke: "#1c1e2e", strokeWidth: 2.3 },
        { shape: "rect", x: -45, y: -20, w: 12, h: 42, r: 5, fill: "#4e5370", stroke: "#202234", strokeWidth: 1.4 },
        { shape: "rect", x: 33, y: -20, w: 12, h: 42, r: 5, fill: "#4e5370", stroke: "#202234", strokeWidth: 1.4 },
        { shape: "rect", x: -33, y: -21, w: 66, h: 14, r: 5, fill: "#34374d", stroke: "#1d1f2e", strokeWidth: 1.3 },
        { shape: "rect", x: -32, y: -6, w: 21, h: 25, r: 4, fill: "#545a79", stroke: "#282b3e", strokeWidth: 1.2 },
        { shape: "rect", x: -10.5, y: -6, w: 21, h: 25, r: 4, fill: "#5a6081", stroke: "#282b3e", strokeWidth: 1.2 },
        { shape: "rect", x: 11, y: -6, w: 21, h: 25, r: 4, fill: "#545a79", stroke: "#282b3e", strokeWidth: 1.2 },
        { shape: "line", x1: -29, y1: -3, x2: -14, y2: -3, stroke: "#8189b0", width: 1.4, opacity: 0.48, linecap: "round" },
        { shape: "line", x1: -7.5, y1: -3, x2: 7.5, y2: -3, stroke: "#8189b0", width: 1.4, opacity: 0.48, linecap: "round" },
        { shape: "line", x1: 14, y1: -3, x2: 29, y2: -3, stroke: "#8189b0", width: 1.4, opacity: 0.48, linecap: "round" },
      ],
    },
  ],
  npcIcons: [
    { id: "civilian", label: "Civil", path: PERSON },
    { id: "police", label: "Polícia", path: "M12 2l8 3-1 4H5L4 5zm-7 8h14v2a7 7 0 0 1-14 0zm-1 11c0-3 3.6-5 8-5s8 2 8 5z" },
    { id: "thug", label: "Capanga", path: "M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-7 18c0-4 3.1-7 7-7s7 3 7 7zM8 6h8v2H8z" },
    { id: "monster", label: "Criatura", path: SKULL },
  ],
  itemIcons: [
    { id: "phone", label: "Celular", path: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h8V5z" },
    { id: "gun", label: "Arma", path: "M2 7h18v4h-6l-2 2h-2l-1 6H5l1-6H2z" },
    { id: "key", label: "Chave", path: KEY },
    { id: "briefcase", label: "Maleta", path: "M9 3h6a2 2 0 0 1 2 2v1h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3V5a2 2 0 0 1 2-2zm0 3h6V5H9z" },
    { id: "cash", label: "Dinheiro", path: "M2 6h20v12H2zm10 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" },
    { id: "trap", label: "Perigo", path: SKULL },
  ],
};

/** O Um Anel, Shadow of the Demon Lord and Shadowlords use the medieval kit; Vampire V5, Hunter and unknown systems use the city. */
export function themeForSystem(systemKey: string | null | undefined): MapTheme {
  return systemKey === "one-ring" || systemKey === "shadow-demon-lord" || systemKey === "shadowlords" ? "medieval" : "modern";
}

export function kitForSystem(systemKey: string | null | undefined): MapKit {
  return themeForSystem(systemKey) === "medieval" ? MEDIEVAL_KIT : MODERN_KIT;
}

export function findFloor(kit: MapKit, id: string | undefined): FloorMaterial {
  return kit.floors.find((item) => item.id === id) ?? kit.floors[0];
}

export function findWall(kit: MapKit, id: string | undefined): WallMaterial {
  return kit.walls.find((item) => item.id === id) ?? kit.walls[0];
}

export function findDoor(kit: MapKit, id: string | undefined): DoorStyle {
  return kit.doors.find((item) => item.id === id) ?? kit.doors[0];
}

export function findProp(kit: MapKit, id: string | undefined): PropDefinition | undefined {
  return kit.props.find((item) => item.id === id);
}

export function findPinIcon(kit: MapKit, id: string | undefined): PinIcon | undefined {
  return [...kit.npcIcons, ...kit.itemIcons].find((item) => item.id === id);
}
