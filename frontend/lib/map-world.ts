import { DEMON_HOUSES } from "../../shared/rules/demon-fallen-creation-data.ts";
import { HUNTER_DRIVES } from "../../shared/rules/hunter-creation-data.ts";
import { ONE_RING_CULTURES } from "../../shared/rules/one-ring-rules.ts";
import { SOTDL_FAITHS } from "../../shared/rules/sotdl-creation-data.ts";
import { V3_SECTS } from "../../shared/rules/v3-creation-data.ts";
import { V5_RESONANCES } from "../../shared/rules/v5-sanguine.ts";
import {
  createEmptyDocument,
  houseStructures,
  newMapId,
  type MapDocumentV2,
  type MapStructure,
} from "./map-document.ts";
import { MAP_SIZE, rectanglePoints, type Point } from "./map-geometry.ts";
import { kitForSystem } from "./map-kits.ts";
import {
  createRng,
  flattenTerrainUnderPolygon,
  generateProceduralTerrain,
  scatterFoliage,
  TERRAIN_DEFAULT_COLS,
  TERRAIN_DEFAULT_ROWS,
  type MapTerrain,
  type TerrainGenerationRecipe,
  type TerrainTextureSlot,
} from "./map-terrain.ts";

/**
 * Perfis de mundo e variação por sistema RPG armazenado em shared/rules/system-starters.ts.
 * Liga cada sistema a texturas indexadas (0..31), biomas, variações de regra reais
 * e leiautes iniciais compatíveis com o kit SVG existente e a validação do Supabase.
 */

export type SystemKey =
  | "one-ring"
  | "shadow-demon-lord"
  | "vampire-v5"
  | "vampire-v3"
  | "hunter"
  | "demon-the-fallen";

export const WORLD_SYSTEM_OPTIONS: Array<{ id: SystemKey; label: string }> = [
  { id: "one-ring", label: "O Um Anel (medieval)" },
  { id: "shadow-demon-lord", label: "Shadow of the Demon Lord (medieval)" },
  { id: "vampire-v5", label: "Vampiro V5 (cidade moderna)" },
  { id: "vampire-v3", label: "Vampiro V3 (cidade moderna)" },
  { id: "hunter", label: "Caçador (cidade moderna)" },
  { id: "demon-the-fallen", label: "Demônio: A Queda (cidade moderna)" },
];

export type WorldVariationAxis = {
  key: string;
  label: string;
  intensityLabel: string;
  options: string[];
  defaultOption: string;
  defaultIntensity: number;
};

export type WorldBiome = {
  id: string;
  label: string;
  summary: string;
  backgroundFloor: string;
  ambientTint: [number, number, number];
  recipe: TerrainGenerationRecipe;
  starterRooms: "none" | "settlement" | "ruins" | "trenches" | "district" | "sanctuary";
};

export type SystemWorldProfile = {
  systemKey: SystemKey;
  label: string;
  textures: TerrainTextureSlot[];
  biomes: WorldBiome[];
  variation: WorldVariationAxis;
};

export type WorldGenerationOptions = {
  systemKey: string | null;
  biomeId?: string;
  seed: string | number;
  cols?: number;
  rows?: number;
  waterLevel?: number;
  relief?: number;
  wetnessLevel?: number;
  foliageDensity?: number;
  variationValue?: string;
  intensity?: number;
  showContours?: boolean;
  includeStarterStructures?: boolean;
};

const MEDIEVAL_TEXTURES: TerrainTextureSlot[] = [
  { id: 0, slug: "grass", label: "Grama", color: "#3f5a36", detail: "#537345", heightBias: 0.45, roughness: 0.65, pattern: "grass" },
  { id: 1, slug: "dirt", label: "Terra batida", color: "#6b5236", detail: "#554029", heightBias: 0.42, roughness: 0.7, pattern: "noise" },
  { id: 2, slug: "rock", label: "Rocha", color: "#6d6a64", detail: "#47443f", heightBias: 0.85, roughness: 0.88, pattern: "rock" },
  { id: 3, slug: "snow", label: "Neve", color: "#c9cfd4", detail: "#9ea9b2", heightBias: 0.9, roughness: 0.5, pattern: "sand" },
  { id: 4, slug: "mud", label: "Lama", color: "#4a3b2c", detail: "#33281d", heightBias: 0.25, roughness: 0.8, pattern: "mud" },
  { id: 5, slug: "water_bed", label: "Leito d'água", color: "#2c5461", detail: "#3b6e7f", heightBias: 0.1, roughness: 0.4, pattern: "water" },
  { id: 6, slug: "cobblestone", label: "Calçamento", color: "#736e66", detail: "#4f4b45", heightBias: 0.65, roughness: 0.72, pattern: "brick" },
  { id: 7, slug: "ash", label: "Cinza", color: "#4e4c4a", detail: "#2f2d2c", heightBias: 0.35, roughness: 0.82, pattern: "ash" },
  { id: 8, slug: "moss", label: "Musgo úmido", color: "#344c33", detail: "#253924", heightBias: 0.4, roughness: 0.75, pattern: "grass" },
];

const MODERN_TEXTURES: TerrainTextureSlot[] = [
  { id: 0, slug: "asphalt", label: "Asfalto", color: "#2f3237", detail: "#42464d", heightBias: 0.55, roughness: 0.72, pattern: "noise" },
  { id: 1, slug: "sidewalk", label: "Concreto", color: "#777671", detail: "#5c5b57", heightBias: 0.65, roughness: 0.65, pattern: "brick" },
  { id: 2, slug: "park_grass", label: "Grama urbana", color: "#3d5939", detail: "#4e6d47", heightBias: 0.42, roughness: 0.6, pattern: "grass" },
  { id: 3, slug: "wet_concrete", label: "Piso encharcado", color: "#444a4f", detail: "#2b3035", heightBias: 0.3, roughness: 0.8, pattern: "mud" },
  { id: 4, slug: "rubble", label: "Entulho", color: "#5e5752", detail: "#3b3632", heightBias: 0.85, roughness: 0.9, pattern: "rock" },
  { id: 5, slug: "canal", label: "Canal escuro", color: "#253c46", detail: "#34525e", heightBias: 0.1, roughness: 0.42, pattern: "water" },
  { id: 6, slug: "brick_yard", label: "Tijolo gasto", color: "#704238", detail: "#492922", heightBias: 0.68, roughness: 0.78, pattern: "brick" },
  { id: 7, slug: "char", label: "Fuligem / cinza", color: "#343030", detail: "#1f1c1c", heightBias: 0.38, roughness: 0.84, pattern: "ash" },
  { id: 8, slug: "marble", label: "Mármore", color: "#9c9992", detail: "#76726a", heightBias: 0.72, roughness: 0.4, pattern: "brick" },
];

const ONE_RING_PROFILE: SystemWorldProfile = {
  systemKey: "one-ring",
  label: "O Um Anel",
  textures: MEDIEVAL_TEXTURES,
  variation: {
    key: "sombra",
    label: "Cultura da região",
    intensityLabel: "Pressão da Sombra",
    options: Object.keys(ONE_RING_CULTURES),
    defaultOption: "Hobbits do Condado",
    defaultIntensity: 0.25,
  },
  biomes: [
    {
      id: "condado_verde",
      label: "Condado e colinas",
      summary: "Colinas suaves, estradas de terra e pequenos riachos.",
      backgroundFloor: "grass",
      ambientTint: [1.03, 1.02, 0.96],
      starterRooms: "settlement",
      recipe: {
        noiseMode: "fbm", frequency: 2.6, octaves: 4, warp: 0.6, seaLevel: 0.24, relief: 0.36, wetness: 0.3,
        slopeRockThreshold: 0.34, highAltitudeThreshold: 0.82, baseSlot: 0, lowSlot: 5, midSlot: 8,
        slopeSlot: 2, highSlot: 1, wetSlot: 4, pathSlot: 1, holeChance: 0, foliageKinds: ["tree", "bush", "rock"],
      },
    },
    {
      id: "floresta_antiga",
      label: "Floresta antiga",
      summary: "Mata fechada, vale fluvial e musgo espesso.",
      backgroundFloor: "grass",
      ambientTint: [0.92, 0.98, 0.91],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "valley", frequency: 3.1, octaves: 4, warp: 0.9, seaLevel: 0.3, relief: 0.48, wetness: 0.56,
        slopeRockThreshold: 0.3, highAltitudeThreshold: 0.78, baseSlot: 8, lowSlot: 5, midSlot: 0,
        slopeSlot: 2, highSlot: 2, wetSlot: 4, pathSlot: 1, holeChance: 0, foliageKinds: ["pine", "tree", "bush", "rock"],
      },
    },
    {
      id: "montanhas_sombrias",
      label: "Montanhas escarpadas",
      summary: "Cristas de rocha, passos estreitos e picos nevados.",
      backgroundFloor: "stone_floor",
      ambientTint: [0.95, 0.98, 1.05],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "ridged", frequency: 3.4, octaves: 5, warp: 0.5, seaLevel: 0.16, relief: 0.88, wetness: 0.28,
        slopeRockThreshold: 0.22, highAltitudeThreshold: 0.68, baseSlot: 2, lowSlot: 5, midSlot: 1,
        slopeSlot: 2, highSlot: 3, wetSlot: 4, pathSlot: 6, holeChance: 0.04, foliageKinds: ["pine", "rock"],
      },
    },
    {
      id: "pantano_morto",
      label: "Pântanos e terras alagadas",
      summary: "Águas rasas, lama constante e vegetação retorcida.",
      backgroundFloor: "dirt",
      ambientTint: [0.89, 0.95, 0.88],
      starterRooms: "none",
      recipe: {
        noiseMode: "fbm", frequency: 3.2, octaves: 4, warp: 1.2, seaLevel: 0.46, relief: 0.28, wetness: 0.84,
        slopeRockThreshold: 0.36, highAltitudeThreshold: 0.86, baseSlot: 4, lowSlot: 5, midSlot: 8,
        slopeSlot: 2, highSlot: 7, wetSlot: 4, pathSlot: 1, holeChance: 0.03, foliageKinds: ["dead_tree", "bush", "rock"],
      },
    },
    {
      id: "ruinas_arnor",
      label: "Ruínas de Arnor",
      summary: "Terraços de pedra antiga expostos ao vento.",
      backgroundFloor: "cobblestone",
      ambientTint: [0.96, 0.95, 0.93],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "terraced", frequency: 2.9, octaves: 4, warp: 0.45, seaLevel: 0.22, relief: 0.58, wetness: 0.38,
        slopeRockThreshold: 0.28, highAltitudeThreshold: 0.76, baseSlot: 0, lowSlot: 5, midSlot: 6,
        slopeSlot: 2, highSlot: 2, wetSlot: 4, pathSlot: 6, holeChance: 0.02, foliageKinds: ["tree", "rock", "ruin_pillar"],
      },
    },
  ],
};

const SOTDL_PROFILE: SystemWorldProfile = {
  systemKey: "shadow-demon-lord",
  label: "Shadow of the Demon Lord",
  textures: MEDIEVAL_TEXTURES,
  variation: {
    key: "corrupcao",
    label: "Fé predominante",
    intensityLabel: "Corrupção e Insanidade",
    options: [...SOTDL_FAITHS],
    defaultOption: SOTDL_FAITHS[0] ?? "Cristão",
    defaultIntensity: 0.45,
  },
  biomes: [
    {
      id: "trincheiras_lama",
      label: "Trincheiras e lamaçal",
      summary: "Crateras úmidas, lama pesada e pontos de abrigo.",
      backgroundFloor: "dirt",
      ambientTint: [0.96, 0.9, 0.82],
      starterRooms: "trenches",
      recipe: {
        noiseMode: "cratered", frequency: 3.3, octaves: 4, warp: 0.7, seaLevel: 0.3, relief: 0.54, wetness: 0.76,
        slopeRockThreshold: 0.25, highAltitudeThreshold: 0.8, baseSlot: 4, lowSlot: 5, midSlot: 1,
        slopeSlot: 2, highSlot: 7, wetSlot: 4, pathSlot: 6, holeChance: 0.09, foliageKinds: ["dead_tree", "rock", "crate"],
      },
    },
    {
      id: "terra_de_ninguem",
      label: "Terra de ninguém",
      summary: "Solo revolvido, cinzas e valas alagadas.",
      backgroundFloor: "dirt",
      ambientTint: [0.88, 0.84, 0.8],
      starterRooms: "trenches",
      recipe: {
        noiseMode: "cratered", frequency: 3.6, octaves: 5, warp: 0.85, seaLevel: 0.34, relief: 0.62, wetness: 0.62,
        slopeRockThreshold: 0.24, highAltitudeThreshold: 0.75, baseSlot: 7, lowSlot: 5, midSlot: 4,
        slopeSlot: 2, highSlot: 7, wetSlot: 4, pathSlot: 1, holeChance: 0.14, foliageKinds: ["dead_tree", "rock"],
      },
    },
    {
      id: "fronteira_cinza",
      label: "Fronteira de cinzas",
      summary: "Fendas abertas, rocha escura e vegetação morta.",
      backgroundFloor: "stone_floor",
      ambientTint: [0.84, 0.8, 0.84],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "ridged", frequency: 3.5, octaves: 5, warp: 0.8, seaLevel: 0.18, relief: 0.78, wetness: 0.32,
        slopeRockThreshold: 0.2, highAltitudeThreshold: 0.7, baseSlot: 7, lowSlot: 5, midSlot: 2,
        slopeSlot: 2, highSlot: 7, wetSlot: 4, pathSlot: 1, holeChance: 0.16, foliageKinds: ["dead_tree", "rock", "ruin_pillar"],
      },
    },
    {
      id: "vilarejo_sitiado",
      label: "Vilarejo sitiado",
      summary: "Piso batido e paliçadas sobre platô nivelado.",
      backgroundFloor: "cobblestone",
      ambientTint: [0.95, 0.92, 0.88],
      starterRooms: "settlement",
      recipe: {
        noiseMode: "terraced", frequency: 2.7, octaves: 4, warp: 0.4, seaLevel: 0.2, relief: 0.42, wetness: 0.48,
        slopeRockThreshold: 0.28, highAltitudeThreshold: 0.82, baseSlot: 1, lowSlot: 5, midSlot: 6,
        slopeSlot: 2, highSlot: 7, wetSlot: 4, pathSlot: 6, holeChance: 0.04, foliageKinds: ["dead_tree", "crate", "rock"],
      },
    },
    {
      id: "catacumba_profana",
      label: "Catacumbas e abismo",
      summary: "Rochas partidas com abismos recortados no solo.",
      backgroundFloor: "stone_floor",
      ambientTint: [0.82, 0.76, 0.78],
      starterRooms: "sanctuary",
      recipe: {
        noiseMode: "ridged", frequency: 3.8, octaves: 4, warp: 0.65, seaLevel: 0.22, relief: 0.7, wetness: 0.52,
        slopeRockThreshold: 0.22, highAltitudeThreshold: 0.74, baseSlot: 2, lowSlot: 5, midSlot: 7,
        slopeSlot: 2, highSlot: 7, wetSlot: 4, pathSlot: 6, holeChance: 0.22, foliageKinds: ["ruin_pillar", "rock"],
      },
    },
  ],
};

const V5_PROFILE: SystemWorldProfile = {
  systemKey: "vampire-v5",
  label: "Vampiro V5",
  textures: MODERN_TEXTURES,
  variation: {
    key: "ressonancia",
    label: "Ressonância dominante",
    intensityLabel: "Fome e tensão urbana",
    options: [...V5_RESONANCES],
    defaultOption: "Melancólica",
    defaultIntensity: 0.38,
  },
  biomes: [
    {
      id: "centro_noturno",
      label: "Centro noturno",
      summary: "Vias asfaltadas, calçadas amplas e praça central.",
      backgroundFloor: "asphalt",
      ambientTint: [0.9, 0.91, 1.02],
      starterRooms: "district",
      recipe: {
        noiseMode: "urban_flat", frequency: 2.5, octaves: 3, warp: 0.2, seaLevel: 0.14, relief: 0.22, wetness: 0.42,
        slopeRockThreshold: 0.34, highAltitudeThreshold: 0.85, baseSlot: 0, lowSlot: 5, midSlot: 1,
        slopeSlot: 4, highSlot: 1, wetSlot: 3, pathSlot: 1, holeChance: 0, foliageKinds: ["tree", "lamp", "bush"],
      },
    },
    {
      id: "elisio",
      label: "Elísio",
      summary: "Mármore polido, jardins murados e relevo controlado.",
      backgroundFloor: "tile_floor",
      ambientTint: [1.0, 0.96, 0.96],
      starterRooms: "sanctuary",
      recipe: {
        noiseMode: "terraced", frequency: 2.3, octaves: 3, warp: 0.15, seaLevel: 0.18, relief: 0.3, wetness: 0.26,
        slopeRockThreshold: 0.35, highAltitudeThreshold: 0.82, baseSlot: 8, lowSlot: 5, midSlot: 2,
        slopeSlot: 1, highSlot: 8, wetSlot: 3, pathSlot: 1, holeChance: 0, foliageKinds: ["tree", "bush", "lamp"],
      },
    },
    {
      id: "esgotos_nosferatu",
      label: "Subterrâneo e esgotos",
      summary: "Canais alagados, concreto úmido e vãos escuros.",
      backgroundFloor: "asphalt",
      ambientTint: [0.78, 0.88, 0.86],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "valley", frequency: 3.3, octaves: 4, warp: 0.7, seaLevel: 0.42, relief: 0.46, wetness: 0.88,
        slopeRockThreshold: 0.26, highAltitudeThreshold: 0.84, baseSlot: 3, lowSlot: 5, midSlot: 4,
        slopeSlot: 4, highSlot: 6, wetSlot: 3, pathSlot: 1, holeChance: 0.12, foliageKinds: ["rock", "crate"],
      },
    },
    {
      id: "beco_ressonancia",
      label: "Zona de caça",
      summary: "Becos de tijolo, asfalto molhado e cantos sombreados.",
      backgroundFloor: "sidewalk",
      ambientTint: [0.95, 0.84, 0.88],
      starterRooms: "district",
      recipe: {
        noiseMode: "urban_flat", frequency: 3.0, octaves: 3, warp: 0.35, seaLevel: 0.16, relief: 0.26, wetness: 0.6,
        slopeRockThreshold: 0.3, highAltitudeThreshold: 0.86, baseSlot: 0, lowSlot: 5, midSlot: 6,
        slopeSlot: 4, highSlot: 7, wetSlot: 3, pathSlot: 1, holeChance: 0.02, foliageKinds: ["lamp", "crate", "tree"],
      },
    },
    {
      id: "cais_neblina",
      label: "Cais e porto",
      summary: "Canais profundos, galpões planos e piso encharcado.",
      backgroundFloor: "asphalt",
      ambientTint: [0.84, 0.92, 0.98],
      starterRooms: "district",
      recipe: {
        noiseMode: "valley", frequency: 2.8, octaves: 4, warp: 0.5, seaLevel: 0.4, relief: 0.34, wetness: 0.78,
        slopeRockThreshold: 0.32, highAltitudeThreshold: 0.85, baseSlot: 1, lowSlot: 5, midSlot: 0,
        slopeSlot: 4, highSlot: 3, wetSlot: 3, pathSlot: 0, holeChance: 0.02, foliageKinds: ["crate", "lamp"],
      },
    },
  ],
};

const V3_PROFILE: SystemWorldProfile = {
  systemKey: "vampire-v3",
  label: "Vampiro V3",
  textures: MODERN_TEXTURES,
  variation: {
    key: "seita",
    label: "Seita no domínio",
    intensityLabel: "Tensão da Máscara",
    options: [...V3_SECTS],
    defaultOption: V3_SECTS[0] ?? "Camarilla",
    defaultIntensity: 0.4,
  },
  biomes: [
    {
      id: "cidade_gotica",
      label: "Distrito gótico",
      summary: "Alamedas antigas, tijolo escuro e praças escalonadas.",
      backgroundFloor: "sidewalk",
      ambientTint: [0.92, 0.88, 0.94],
      starterRooms: "district",
      recipe: {
        noiseMode: "terraced", frequency: 2.6, octaves: 3, warp: 0.3, seaLevel: 0.16, relief: 0.32, wetness: 0.48,
        slopeRockThreshold: 0.3, highAltitudeThreshold: 0.82, baseSlot: 6, lowSlot: 5, midSlot: 1,
        slopeSlot: 4, highSlot: 8, wetSlot: 3, pathSlot: 0, holeChance: 0, foliageKinds: ["lamp", "tree", "ruin_pillar"],
      },
    },
    {
      id: "catacumbas_antigas",
      label: "Catacumbas antigas",
      summary: "Subsolo úmido com vãos e pedra irregular.",
      backgroundFloor: "tile_floor",
      ambientTint: [0.85, 0.8, 0.82],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "ridged", frequency: 3.4, octaves: 4, warp: 0.65, seaLevel: 0.25, relief: 0.56, wetness: 0.66,
        slopeRockThreshold: 0.24, highAltitudeThreshold: 0.78, baseSlot: 4, lowSlot: 5, midSlot: 6,
        slopeSlot: 4, highSlot: 7, wetSlot: 3, pathSlot: 1, holeChance: 0.12, foliageKinds: ["ruin_pillar", "rock"],
      },
    },
    {
      id: "mansao_refugio",
      label: "Refúgio senhorial",
      summary: "Jardins murados, pátio elevado e caminhos largos.",
      backgroundFloor: "park_grass",
      ambientTint: [0.96, 0.94, 0.9],
      starterRooms: "sanctuary",
      recipe: {
        noiseMode: "terraced", frequency: 2.4, octaves: 3, warp: 0.25, seaLevel: 0.2, relief: 0.36, wetness: 0.34,
        slopeRockThreshold: 0.34, highAltitudeThreshold: 0.82, baseSlot: 2, lowSlot: 5, midSlot: 8,
        slopeSlot: 4, highSlot: 8, wetSlot: 3, pathSlot: 1, holeChance: 0, foliageKinds: ["tree", "bush", "lamp"],
      },
    },
    {
      id: "docas_nevoa",
      label: "Docas sob neblina",
      summary: "Canais escuros, galpões e concreto alagado.",
      backgroundFloor: "asphalt",
      ambientTint: [0.82, 0.88, 0.94],
      starterRooms: "district",
      recipe: {
        noiseMode: "valley", frequency: 2.9, octaves: 4, warp: 0.55, seaLevel: 0.38, relief: 0.34, wetness: 0.78,
        slopeRockThreshold: 0.3, highAltitudeThreshold: 0.84, baseSlot: 3, lowSlot: 5, midSlot: 0,
        slopeSlot: 4, highSlot: 1, wetSlot: 3, pathSlot: 1, holeChance: 0.03, foliageKinds: ["crate", "lamp"],
      },
    },
    {
      id: "ruinas_sabba",
      label: "Ermos de conflito",
      summary: "Crateras, fuligem e estruturas em ruína.",
      backgroundFloor: "asphalt",
      ambientTint: [0.96, 0.82, 0.78],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "cratered", frequency: 3.3, octaves: 4, warp: 0.7, seaLevel: 0.22, relief: 0.54, wetness: 0.44,
        slopeRockThreshold: 0.26, highAltitudeThreshold: 0.76, baseSlot: 7, lowSlot: 5, midSlot: 4,
        slopeSlot: 4, highSlot: 7, wetSlot: 3, pathSlot: 6, holeChance: 0.1, foliageKinds: ["dead_tree", "rock", "crate"],
      },
    },
  ],
};

const HUNTER_PROFILE: SystemWorldProfile = {
  systemKey: "hunter",
  label: "Caçador: A Revanche",
  textures: MODERN_TEXTURES,
  variation: {
    key: "desespero",
    label: "Ímpeto da célula",
    intensityLabel: "Perigo e Desespero",
    options: [...HUNTER_DRIVES],
    defaultOption: HUNTER_DRIVES[0] ?? "Curiosidade",
    defaultIntensity: 0.35,
  },
  biomes: [
    {
      id: "rodovia_noite",
      label: "Rodovia noturna",
      summary: "Estrada plana cercada por mata densa e acostamento.",
      backgroundFloor: "asphalt",
      ambientTint: [0.94, 0.96, 1.0],
      starterRooms: "district",
      recipe: {
        noiseMode: "valley", frequency: 2.8, octaves: 4, warp: 0.45, seaLevel: 0.18, relief: 0.4, wetness: 0.4,
        slopeRockThreshold: 0.3, highAltitudeThreshold: 0.8, baseSlot: 2, lowSlot: 5, midSlot: 0,
        slopeSlot: 4, highSlot: 4, wetSlot: 3, pathSlot: 0, holeChance: 0, foliageKinds: ["pine", "tree", "lamp"],
      },
    },
    {
      id: "galpao_investigacao",
      label: "Área industrial",
      summary: "Pátio de concreto, drenagem e barreiras de contenção.",
      backgroundFloor: "sidewalk",
      ambientTint: [0.94, 0.95, 0.92],
      starterRooms: "district",
      recipe: {
        noiseMode: "urban_flat", frequency: 2.5, octaves: 3, warp: 0.25, seaLevel: 0.16, relief: 0.24, wetness: 0.5,
        slopeRockThreshold: 0.32, highAltitudeThreshold: 0.86, baseSlot: 1, lowSlot: 5, midSlot: 0,
        slopeSlot: 4, highSlot: 4, wetSlot: 3, pathSlot: 0, holeChance: 0.02, foliageKinds: ["crate", "lamp"],
      },
    },
    {
      id: "suburbio_alerta",
      label: "Subúrbio em alerta",
      summary: "Quarteirões residenciais, praça e rotas laterais.",
      backgroundFloor: "park_grass",
      ambientTint: [0.98, 0.98, 0.95],
      starterRooms: "settlement",
      recipe: {
        noiseMode: "urban_flat", frequency: 2.4, octaves: 3, warp: 0.3, seaLevel: 0.2, relief: 0.28, wetness: 0.34,
        slopeRockThreshold: 0.34, highAltitudeThreshold: 0.84, baseSlot: 2, lowSlot: 5, midSlot: 1,
        slopeSlot: 4, highSlot: 1, wetSlot: 3, pathSlot: 0, holeChance: 0, foliageKinds: ["tree", "bush", "lamp"],
      },
    },
    {
      id: "esconderijo_celula",
      label: "Abrigo da célula",
      summary: "Terreno elevado com acesso restrito e cobertura natural.",
      backgroundFloor: "park_grass",
      ambientTint: [0.92, 0.94, 0.92],
      starterRooms: "sanctuary",
      recipe: {
        noiseMode: "fbm", frequency: 3.0, octaves: 4, warp: 0.6, seaLevel: 0.26, relief: 0.5, wetness: 0.44,
        slopeRockThreshold: 0.28, highAltitudeThreshold: 0.78, baseSlot: 2, lowSlot: 5, midSlot: 4,
        slopeSlot: 4, highSlot: 4, wetSlot: 3, pathSlot: 1, holeChance: 0.02, foliageKinds: ["pine", "tree", "crate"],
      },
    },
    {
      id: "zona_quarentena",
      label: "Zona isolada",
      summary: "Solo danificado, buracos de obra e fuligem recente.",
      backgroundFloor: "asphalt",
      ambientTint: [0.94, 0.88, 0.82],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "cratered", frequency: 3.2, octaves: 4, warp: 0.65, seaLevel: 0.24, relief: 0.48, wetness: 0.58,
        slopeRockThreshold: 0.26, highAltitudeThreshold: 0.78, baseSlot: 4, lowSlot: 5, midSlot: 7,
        slopeSlot: 4, highSlot: 7, wetSlot: 3, pathSlot: 0, holeChance: 0.08, foliageKinds: ["crate", "rock", "dead_tree"],
      },
    },
  ],
};

const DEMON_PROFILE: SystemWorldProfile = {
  systemKey: "demon-the-fallen",
  label: "Demônio: A Queda",
  textures: MODERN_TEXTURES,
  variation: {
    key: "tormento",
    label: "Casa dominante",
    intensityLabel: "Tormento no local",
    options: [...DEMON_HOUSES],
    defaultOption: DEMON_HOUSES[0] ?? "Diabos",
    defaultIntensity: 0.5,
  },
  biomes: [
    {
      id: "catedral_decadente",
      label: "Catedral decadente",
      summary: "Mármore rachado, pátio em terraços e névoa de cinza.",
      backgroundFloor: "tile_floor",
      ambientTint: [0.96, 0.9, 0.9],
      starterRooms: "sanctuary",
      recipe: {
        noiseMode: "terraced", frequency: 2.7, octaves: 4, warp: 0.4, seaLevel: 0.18, relief: 0.48, wetness: 0.36,
        slopeRockThreshold: 0.26, highAltitudeThreshold: 0.76, baseSlot: 8, lowSlot: 5, midSlot: 6,
        slopeSlot: 4, highSlot: 7, wetSlot: 3, pathSlot: 1, holeChance: 0.05, foliageKinds: ["ruin_pillar", "dead_tree", "lamp"],
      },
    },
    {
      id: "fenda_abissal",
      label: "Fenda do Abismo",
      summary: "Crateras profundas, fuligem densa e buracos abertos.",
      backgroundFloor: "asphalt",
      ambientTint: [1.02, 0.78, 0.72],
      starterRooms: "ruins",
      recipe: {
        noiseMode: "cratered", frequency: 3.6, octaves: 5, warp: 0.9, seaLevel: 0.2, relief: 0.84, wetness: 0.22,
        slopeRockThreshold: 0.2, highAltitudeThreshold: 0.68, baseSlot: 7, lowSlot: 5, midSlot: 4,
        slopeSlot: 4, highSlot: 7, wetSlot: 3, pathSlot: 6, holeChance: 0.24, foliageKinds: ["rock", "ruin_pillar", "dead_tree"],
      },
    },
    {
      id: "distrito_profano",
      label: "Distrito profano",
      summary: "Asfalto trincado, entulho urbano e drenagem parada.",
      backgroundFloor: "asphalt",
      ambientTint: [0.9, 0.84, 0.86],
      starterRooms: "district",
      recipe: {
        noiseMode: "urban_flat", frequency: 2.9, octaves: 3, warp: 0.45, seaLevel: 0.2, relief: 0.34, wetness: 0.5,
        slopeRockThreshold: 0.28, highAltitudeThreshold: 0.82, baseSlot: 0, lowSlot: 5, midSlot: 7,
        slopeSlot: 4, highSlot: 6, wetSlot: 3, pathSlot: 1, holeChance: 0.06, foliageKinds: ["lamp", "dead_tree", "crate"],
      },
    },
    {
      id: "santuario_esquecido",
      label: "Santuário esquecido",
      summary: "Colinas de pedra, água parada e colunas partidas.",
      backgroundFloor: "park_grass",
      ambientTint: [0.9, 0.92, 0.98],
      starterRooms: "sanctuary",
      recipe: {
        noiseMode: "valley", frequency: 3.0, octaves: 4, warp: 0.7, seaLevel: 0.34, relief: 0.58, wetness: 0.56,
        slopeRockThreshold: 0.25, highAltitudeThreshold: 0.76, baseSlot: 2, lowSlot: 5, midSlot: 8,
        slopeSlot: 4, highSlot: 8, wetSlot: 3, pathSlot: 1, holeChance: 0.06, foliageKinds: ["ruin_pillar", "tree", "rock"],
      },
    },
    {
      id: "refugio_mortal",
      label: "Abrigo mortal",
      summary: "Ruas comuns marcadas por um ponto de encontro discreto.",
      backgroundFloor: "sidewalk",
      ambientTint: [0.97, 0.95, 0.92],
      starterRooms: "settlement",
      recipe: {
        noiseMode: "urban_flat", frequency: 2.4, octaves: 3, warp: 0.2, seaLevel: 0.16, relief: 0.24, wetness: 0.34,
        slopeRockThreshold: 0.34, highAltitudeThreshold: 0.84, baseSlot: 1, lowSlot: 5, midSlot: 2,
        slopeSlot: 4, highSlot: 1, wetSlot: 3, pathSlot: 0, holeChance: 0, foliageKinds: ["tree", "bush", "lamp"],
      },
    },
  ],
};

export const SYSTEM_WORLD_PROFILES: Record<SystemKey, SystemWorldProfile> = {
  "one-ring": ONE_RING_PROFILE,
  "shadow-demon-lord": SOTDL_PROFILE,
  "vampire-v5": V5_PROFILE,
  "vampire-v3": V3_PROFILE,
  hunter: HUNTER_PROFILE,
  "demon-the-fallen": DEMON_PROFILE,
};

export function worldProfileForSystem(systemKey: string | null | undefined): SystemWorldProfile {
  if (systemKey && systemKey in SYSTEM_WORLD_PROFILES) {
    return SYSTEM_WORLD_PROFILES[systemKey as SystemKey];
  }
  return V5_PROFILE;
}

export function getBiomeOrDefault(profile: SystemWorldProfile, biomeId: string | undefined): WorldBiome {
  return profile.biomes.find((biome) => biome.id === biomeId) ?? profile.biomes[0];
}

export function findTextureSlot(profile: SystemWorldProfile, slotId: number): TerrainTextureSlot {
  return profile.textures.find((slot) => slot.id === slotId) ?? profile.textures[0];
}

/** Adjusts recipe parameters using the active system's variation value and intensity (0..1). */
export function effectiveTerrainRecipe(
  profile: SystemWorldProfile,
  biome: WorldBiome,
  intensity: number,
  variationValue?: string,
): { recipe: TerrainGenerationRecipe; ambientTint: [number, number, number] } {
  const k = Math.max(0, Math.min(1, intensity));
  const recipe: TerrainGenerationRecipe = { ...biome.recipe, foliageKinds: [...biome.recipe.foliageKinds] };
  let [tr, tg, tb] = biome.ambientTint;

  switch (profile.systemKey) {
    case "one-ring":
      // Sombra: mais pedra/cinza, menos cor viva, mais buracos e névoa fria.
      recipe.wetness = Math.min(1, recipe.wetness + k * 0.25);
      recipe.holeChance = Math.min(0.25, recipe.holeChance + k * 0.06);
      recipe.relief = Math.min(1, recipe.relief + k * 0.14);
      tr *= 1 - k * 0.16;
      tg *= 1 - k * 0.14;
      tb *= 1 - k * 0.08;
      if (k > 0.65 && !recipe.foliageKinds.includes("dead_tree")) recipe.foliageKinds.push("dead_tree");
      break;
    case "shadow-demon-lord":
      // Corrupção e Insanidade: crateras, lama, cinzas e fendas abertas.
      recipe.holeChance = Math.min(0.32, recipe.holeChance + k * 0.16);
      recipe.wetness = Math.min(1, recipe.wetness + k * 0.22);
      recipe.relief = Math.min(1, recipe.relief + k * 0.2);
      if (variationValue === "Herege") {
        recipe.midSlot = 7;
        tr *= 1 + k * 0.06;
        tg *= 1 - k * 0.12;
      } else {
        tr *= 1 - k * 0.1;
        tg *= 1 - k * 0.1;
      }
      tb *= 1 - k * 0.12;
      break;
    case "vampire-v5":
      // Ressonância e Fome: tinge luz ambiente e altera umidade/textura de caça.
      recipe.wetness = Math.min(1, recipe.wetness + k * 0.22);
      if (variationValue === "Colérica") {
        tr *= 1.08 + k * 0.08;
        tg *= 0.9 - k * 0.08;
        tb *= 0.88 - k * 0.08;
      } else if (variationValue === "Melancólica") {
        tr *= 0.88;
        tg *= 0.94;
        tb *= 1.06 + k * 0.08;
      } else if (variationValue === "Sanguínea") {
        tr *= 1.08 + k * 0.1;
        tg *= 0.88;
        tb *= 0.9;
      } else if (variationValue === "Vazia") {
        tr *= 0.84;
        tg *= 0.85;
        tb *= 0.9;
        recipe.holeChance = Math.min(0.2, recipe.holeChance + k * 0.08);
      } else if (variationValue === "Animal") {
        recipe.midSlot = 2;
        if (!recipe.foliageKinds.includes("bush")) recipe.foliageKinds.push("bush");
      }
      break;
    case "vampire-v3":
      // Seita e tensão da Máscara: altera preservação urbana, cinzas e ruínas.
      if (variationValue === "Sabá") {
        recipe.holeChance = Math.min(0.22, recipe.holeChance + 0.05 + k * 0.1);
        recipe.midSlot = 7;
        tr *= 1.04;
        tg *= 0.88 - k * 0.08;
        tb *= 0.85 - k * 0.08;
      } else if (variationValue === "Anarquista") {
        recipe.midSlot = 6;
        recipe.wetness = Math.min(1, recipe.wetness + k * 0.15);
      } else if (variationValue === "Independente") {
        recipe.wetness = Math.min(1, recipe.wetness + k * 0.12);
        tb *= 1.03;
      }
      break;
    case "hunter":
      // Perigo e Desespero: aumenta buracos de contenção, sombras e umidade fria.
      recipe.wetness = Math.min(1, recipe.wetness + k * 0.25);
      recipe.holeChance = Math.min(0.2, recipe.holeChance + k * 0.07);
      tr *= 1 - k * 0.08;
      tg *= 1 - k * 0.08;
      tb *= 1 - k * 0.04;
      break;
    case "demon-the-fallen":
      // Tormento e Casa: fendas, fuligem e tonalidade abrasada ou fria.
      recipe.holeChance = Math.min(0.35, recipe.holeChance + k * 0.18);
      recipe.relief = Math.min(1, recipe.relief + k * 0.22);
      if (variationValue === "Diabos" || variationValue === "Devoradores") {
        tr *= 1.06 + k * 0.12;
        tg *= 0.88 - k * 0.14;
        tb *= 0.82 - k * 0.14;
      } else if (variationValue === "Flagelos" || variationValue === "Infestos") {
        tr *= 0.88;
        tg *= 0.96;
        tb *= 1.06 + k * 0.08;
      } else if (variationValue === "Malfeitores" || variationValue === "Algozes") {
        tr *= 0.92;
        tg *= 0.9;
        tb *= 0.9;
      }
      break;
  }

  return {
    recipe,
    ambientTint: [Math.max(0.55, Math.min(1.25, tr)), Math.max(0.55, Math.min(1.25, tg)), Math.max(0.55, Math.min(1.25, tb))],
  };
}

function starterStructurePolygons(layout: WorldBiome["starterRooms"], width: number, height: number, seed: string): Array<{ polygon: Point[]; label: string }> {
  if (layout === "none") return [];
  const rng = createRng(`${seed}:rooms:${layout}`);
  const cx = width / 2;
  const cy = height / 2;
  const jitter = (amount: number) => Math.round((rng() - 0.5) * amount);

  switch (layout) {
    case "settlement":
      return [
        { polygon: rectanglePoints([cx - 2100 + jitter(250), cy - 1100 + jitter(200)], [cx - 400 + jitter(200), cy + 500 + jitter(200)]), label: "Salão" },
        { polygon: rectanglePoints([cx + 700 + jitter(250), cy - 600 + jitter(200)], [cx + 2100 + jitter(200), cy + 900 + jitter(200)]), label: "Abrigo" },
      ];
    case "ruins":
      return [
        { polygon: rectanglePoints([cx - 1200 + jitter(300), cy - 1000 + jitter(200)], [cx + 1200 + jitter(300), cy + 1000 + jitter(200)]), label: "Ruína" },
      ];
    case "trenches":
      return [
        { polygon: rectanglePoints([cx - 2300 + jitter(200), cy - 900 + jitter(200)], [cx - 600 + jitter(200), cy + 500 + jitter(200)]), label: "Posto avançado" },
        { polygon: rectanglePoints([cx + 600 + jitter(200), cy - 400 + jitter(200)], [cx + 2200 + jitter(200), cy + 1000 + jitter(200)]), label: "Casamata" },
      ];
    case "district":
      return [
        { polygon: rectanglePoints([cx - 2600 + jitter(200), cy - 1600 + jitter(180)], [cx - 700 + jitter(180), cy + 300 + jitter(180)]), label: "Edifício" },
        { polygon: rectanglePoints([cx + 800 + jitter(180), cy - 1200 + jitter(180)], [cx + 2500 + jitter(180), cy + 700 + jitter(180)]), label: "Galpão" },
      ];
    case "sanctuary":
      return [
        { polygon: rectanglePoints([cx - 1400 + jitter(200), cy - 1200 + jitter(200)], [cx + 1400 + jitter(200), cy + 1200 + jitter(200)]), label: "Santuário" },
      ];
  }
}

export function generateWorldTerrain(options: WorldGenerationOptions, mapWidth = MAP_SIZE, mapHeight = 7500): MapTerrain {
  const profile = worldProfileForSystem(options.systemKey);
  const biome = getBiomeOrDefault(profile, options.biomeId);
  const intensity = options.intensity ?? profile.variation.defaultIntensity;
  const variationValue = options.variationValue ?? profile.variation.defaultOption;
  const { recipe } = effectiveTerrainRecipe(profile, biome, intensity, variationValue);

  return generateProceduralTerrain({
    cols: options.cols ?? TERRAIN_DEFAULT_COLS,
    rows: options.rows ?? TERRAIN_DEFAULT_ROWS,
    seed: options.seed,
    systemKey: profile.systemKey,
    biome: biome.id,
    recipe,
    variationKey: profile.variation.key,
    variationValue,
    intensity,
    waterLevel: options.waterLevel ?? recipe.seaLevel,
    relief: options.relief ?? recipe.relief,
    wetnessLevel: options.wetnessLevel ?? recipe.wetness,
    foliageDensity: options.foliageDensity ?? 0.48,
    showContours: options.showContours !== false,
    mapWidth,
    mapHeight,
  });
}

/**
 * Gera um MapDocumentV2 completo com terreno Terrain3D, bioma do sistema,
 * variação mecânica e estruturas iniciais niveladas sobre o relevo.
 */
export function generateWorldDocument(options: WorldGenerationOptions): MapDocumentV2 {
  const profile = worldProfileForSystem(options.systemKey);
  const biome = getBiomeOrDefault(profile, options.biomeId);
  const kit = kitForSystem(profile.systemKey);
  const doc = createEmptyDocument(profile.systemKey);
  doc.background = biome.backgroundFloor;

  let terrain = generateWorldTerrain(options, doc.width, doc.height);
  const intensity = options.intensity ?? profile.variation.defaultIntensity;
  const variationValue = options.variationValue ?? profile.variation.defaultOption;
  const { recipe } = effectiveTerrainRecipe(profile, biome, intensity, variationValue);
  const structures: MapStructure[] = [];

  if (options.includeStarterStructures !== false) {
    const rooms = starterStructurePolygons(biome.starterRooms, doc.width, doc.height, String(options.seed));
    const wall = kit.walls[0];
    const door = kit.doors[0];
    for (const room of rooms) {
      const [area, wallStruct] = houseStructures(room.polygon, wall.id, kit.houseFloor, wall.thickness);
      area.label = room.label;
      structures.push(
        area,
        wallStruct,
        { id: newMapId(), type: "door", wall_id: wallStruct.id, at: 0.62, width: 320, style: door.id, state: "closed" },
      );
      terrain = flattenTerrainUnderPolygon(terrain, room.polygon, doc.width, doc.height, recipe, recipe.pathSlot);
    }
  }

  doc.structures = structures;
  doc.terrain = terrain;
  return doc;
}

/**
 * Aplica um novo terreno de mundo a um documento existente, preservando muros,
 * salas, pins e névoa, e nivelando o relevo sob as áreas construídas.
 */
export function applyWorldToDocument(document: MapDocumentV2, options: WorldGenerationOptions): MapDocumentV2 {
  const profile = worldProfileForSystem(options.systemKey ?? document.system_key);
  const biome = getBiomeOrDefault(profile, options.biomeId);
  const intensity = options.intensity ?? profile.variation.defaultIntensity;
  const variationValue = options.variationValue ?? profile.variation.defaultOption;
  const { recipe } = effectiveTerrainRecipe(profile, biome, intensity, variationValue);

  let terrain = generateWorldTerrain({ ...options, systemKey: profile.systemKey }, document.width, document.height);
  const areaPolygons = document.structures
    .filter((item): item is Extract<MapStructure, { type: "area" }> => item.type === "area" && item.points.length >= 3)
    .map((item) => item.points);

  for (const polygon of areaPolygons) {
    terrain = flattenTerrainUnderPolygon(terrain, polygon, document.width, document.height, recipe);
  }
  terrain = {
    ...terrain,
    foliage: scatterFoliage(terrain, recipe.foliageKinds, terrain.foliage_density, document.width, document.height, areaPolygons),
  };

  return {
    ...document,
    system_key: profile.systemKey,
    background: biome.backgroundFloor,
    terrain,
  };
}
