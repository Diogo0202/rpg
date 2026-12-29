/**
 * Effects as data, modelled on Effekseer's node tree.
 * Space: origin at the centre, 1 = half of the shorter side, y grows downwards. Seconds and radians.
 */
import type { CONDITION_FX } from "../condition-fx/catalog.ts";
import type { ConditionFx } from "../condition-fx/types.ts";

/** States drawn with particles. */
export type ParticleFxId =
  | "sangrando" | "envenenado" | "doente" | "ferido" | "debilitado" | "cansado" | "lento" | "caido" | "morrendo" | "morto" | "curado"
  | "surdo" | "membro_quebrado" | "olho_perdido" | "armadura_avariada" | "sobrecarregado" | "infeccionado" | "nauseado" | "sufocando" | "alucinando"
  | "atordoado" | "assustado" | "confuso" | "enfeiticado" | "enfurecido" | "insano" | "adormecido" | "cego" | "silenciado" | "desesperado"
  | "em_chamas" | "congelado" | "eletrizado" | "enredado" | "paralisado" | "petrificado"
  | "amaldicoado" | "abencoado" | "protegido" | "invisivel" | "fortalecido" | "metamorfoseado" | "corrompido" | "apodrecendo"
  | "faminto" | "frenesi" | "rotschreck" | "torpor" | "atormentado" | "sombrio" | "ultimo_alento";
/** States drawn as a sprite sheet by scripts/condition-fx. */
export type SheetFxId = (typeof CONDITION_FX)[number]["id"];
export type StateFxId = ParticleFxId | SheetFxId;

export type Range = number | readonly [min: number, max: number];
export type Curve = readonly (readonly [at: number, value: number])[];
export type ColorCurve = readonly (readonly [at: number, color: string])[];
export type SpriteShape = "dot" | "glow" | "spark" | "drop" | "smoke" | "star" | "shard" | "bubble" | "bolt" | "rune" | "petal" | "skull" | "eye" | "link" | "feather" | "zzz" | "cross" | "arrow";
export type Spawn =
  | { shape: "point"; x?: number; y?: number }
  /** `ordered` spaces the `max` instances evenly along the arc instead of at random. */
  | { shape: "circle"; radius: Range; x?: number; y?: number; arc?: readonly [from: number, to: number]; ordered?: boolean }
  | { shape: "line"; from: readonly [number, number]; to: readonly [number, number] };
export type Motion = {
  velocity?: { x?: Range; y?: Range };
  /** Speed away from the spawn centre; negative pulls in. */
  radial?: Range;
  acceleration?: { x?: number; y?: number };
  drag?: number;
  /** rad/s around the centre of the effect. */
  orbit?: Range;
  turbulence?: { amount: number; scale: number; speed: number };
};
export type Draw =
  /** size = width in space units; stretch multiplies the height. Shapes point up at rotation 0. */
  | { as: "sprite"; shape: SpriteShape; size: Range; stretch?: number }
  /** sweep = arc length in radians (full circle when omitted), starting at `rotation`. */
  | { as: "ring"; radius: Range; width: number; sweep?: number }
  /** Tapered tail behind a moving point; length and width in space units. */
  | { as: "trail"; length: number; width: number };
export type FxNode = {
  life: Range;
  every: Range;
  /** Instances alive at once (per parent instance for children). */
  max: number;
  burst?: number;
  delay?: number;
  spawn: Spawn;
  motion?: Motion;
  draw: Draw;
  scale?: Curve;
  alpha?: Curve;
  color: ColorCurve;
  rotation?: Range;
  spin?: Range;
  /** Points the shape along its movement (a drop leads with its round end). */
  faceMotion?: boolean;
  blend?: "normal" | "add";
  /** "back" draws behind the portrait; default "front". */
  layer?: "back" | "front";
  children?: readonly FxNode[];
};
export type FxGroup = "corpo" | "mente" | "elemento" | "magia" | "sistema";
export type StateFx = {
  id: StateFxId;
  label: string;
  group: FxGroup;
  tone: string;
  icon: SpriteShape;
  loop: boolean;
  duration: number;
  /** Empty when `sheet` draws the state. */
  nodes: readonly FxNode[];
  sheet?: ConditionFx;
};
