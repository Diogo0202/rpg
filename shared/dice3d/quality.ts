export type QualityEnv = {
  innerWidth?: number;
  coarsePointer?: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
};

export type DiceQualityProfile = {
  isMobile: boolean;
  maxPixelRatio: number;
  minAdaptivePixelRatio: number;
  antialias: boolean;
  shadowMapSize: number;
  shadowMapType: "standard" | "soft";
  shadowRadius: number;
  maxAnisotropy: number;
  spikeSegments: number;
  atlasSize: number;
  speckleScale: number;
};

/**
 * Pure quality profile selector for the 3D dice tray. Keeps desktop crisp while lowering fillrate,
 * shadow sampling, geometry detail and canvas texture cost on phones and modest hardware.
 */
export function diceQualityProfile(env: QualityEnv = readQualityEnv()): DiceQualityProfile {
  const narrow = env.innerWidth !== undefined && env.innerWidth < 900;
  const lowCores = env.hardwareConcurrency !== undefined && env.hardwareConcurrency > 0 && env.hardwareConcurrency <= 4;
  const lowMemory = env.deviceMemory !== undefined && env.deviceMemory > 0 && env.deviceMemory <= 4;
  const isMobile = Boolean(narrow || env.coarsePointer || lowCores || lowMemory);
  const ultraLow =
    (env.hardwareConcurrency !== undefined && env.hardwareConcurrency > 0 && env.hardwareConcurrency <= 2) ||
    (env.deviceMemory !== undefined && env.deviceMemory > 0 && env.deviceMemory <= 2);

  if (isMobile) {
    return {
      isMobile: true,
      maxPixelRatio: 1.5,
      minAdaptivePixelRatio: 1,
      antialias: !ultraLow,
      shadowMapSize: 512,
      shadowMapType: "standard",
      shadowRadius: 1.5,
      maxAnisotropy: 2,
      spikeSegments: 5,
      atlasSize: 512,
      speckleScale: 0.45,
    };
  }

  return {
    isMobile: false,
    maxPixelRatio: 2,
    minAdaptivePixelRatio: 1.25,
    antialias: true,
    shadowMapSize: 2048,
    shadowMapType: "soft",
    shadowRadius: 3,
    maxAnisotropy: 8,
    spikeSegments: 7,
    atlasSize: 1024,
    speckleScale: 1,
  };
}

export function readQualityEnv(): QualityEnv {
  if (typeof window === "undefined") return {};
  const coarsePointer =
    typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)").matches : false;
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number });
  return {
    innerWidth: window.innerWidth,
    coarsePointer,
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemory: nav?.deviceMemory,
  };
}
