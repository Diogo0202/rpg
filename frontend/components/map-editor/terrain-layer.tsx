"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import {
  buildContourSegments,
  renderTerrainRgba,
  type MapTerrain,
  type TerrainFoliageItem,
} from "../../lib/map-terrain";
import { effectiveTerrainRecipe, getBiomeOrDefault, worldProfileForSystem } from "../../lib/map-world";

const TERRAIN_PREVIEW_WIDTH = 288;
const TERRAIN_PREVIEW_HEIGHT = 216;

function renderFoliageGlyph(item: TerrainFoliageItem): ReactNode {
  const s = item.scale;
  const opacity = Math.min(1, Math.max(0.55, item.shade * 0.9));
  switch (item.kind) {
    case "pine":
      return (
        <g>
          <polygon points="0,-160 110,90 -110,90" fill="#1e3626" stroke="#101f15" strokeWidth="14" />
          <polygon points="0,-110 80,60 -80,60" fill="#2c4d35" />
        </g>
      );
    case "dead_tree":
      return (
        <g stroke="#3f3630" strokeWidth="26" strokeLinecap="round" fill="none">
          <path d="M0 90 L0 -80 M0 -20 L75 -85 M0 -40 L-65 -95 M0 20 L60 -20" />
          <circle cx="0" cy="0" r="14" fill="#2c2520" stroke="none" />
        </g>
      );
    case "bush":
      return (
        <g>
          <circle cx="-35" cy="10" r="70" fill="#2f4f2c" />
          <circle cx="40" cy="15" r="62" fill="#3a6035" />
          <circle cx="0" cy="-28" r="65" fill="#446e3c" />
        </g>
      );
    case "rock":
      return (
        <g>
          <polygon points="-95,40 -60,-65 55,-75 100,10 35,75 -50,70" fill="#6b6862" stroke="#302e2a" strokeWidth="14" />
          <polygon points="-35,-45 45,-50 70,-5 -10,10" fill="#88847c" opacity="0.65" />
        </g>
      );
    case "ruin_pillar":
      return (
        <g>
          <rect x="-58" y="-58" width="116" height="116" rx="14" fill="#7c776e" stroke="#3a3732" strokeWidth="14" />
          <circle cx="0" cy="0" r="36" fill="#9a948a" stroke="#47433c" strokeWidth="10" />
        </g>
      );
    case "lamp":
      return (
        <g>
          <circle cx="0" cy="0" r="115" fill="rgba(246,214,107,0.16)" />
          <circle cx="0" cy="0" r="28" fill="#4f5459" stroke="#222528" strokeWidth="8" />
          <circle cx="0" cy="0" r="12" fill="#f6d87e" />
        </g>
      );
    case "crate":
      return (
        <g>
          <rect x="-58" y="-58" width="116" height="116" rx="10" fill="#6e5334" stroke="#2f2214" strokeWidth="12" />
          <line x1="-58" y1="-58" x2="58" y2="58" stroke="#3a2b1a" strokeWidth="10" />
        </g>
      );
    default:
      return (
        <g opacity={opacity} transform={`scale(${Math.max(0.8, Math.min(1.25, s))})`}>
          <circle cx="0" cy="0" r="140" fill="#2a4526" stroke="#182916" strokeWidth="16" />
          <circle cx="-35" cy="-35" r="78" fill="#3a5e34" />
          <circle cx="25" cy="18" r="52" fill="#33532e" />
        </g>
      );
  }
}

/**
 * Software-shaded Terrain3D raster layer rendered into an offscreen Canvas
 * data URL so the map stays responsive on mobile and exports cleanly to PNG/VTT.
 */
export function TerrainLayer({
  terrain,
  width,
  height,
  showTerrain,
  showContours,
  showFoliage,
}: {
  terrain: MapTerrain;
  width: number;
  height: number;
  showTerrain: boolean;
  showContours: boolean;
  showFoliage: boolean;
}) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const profile = useMemo(() => worldProfileForSystem(terrain.system_key), [terrain.system_key]);
  const biome = useMemo(() => getBiomeOrDefault(profile, terrain.biome), [profile, terrain.biome]);
  const { ambientTint } = useMemo(
    () => effectiveTerrainRecipe(profile, biome, terrain.intensity, terrain.variation_value),
    [profile, biome, terrain.intensity, terrain.variation_value],
  );

  useEffect(() => {
    if (!showTerrain || typeof document === "undefined") {
      setDataUrl("");
      return;
    }
    const targetHeight = Math.max(96, Math.round((TERRAIN_PREVIEW_WIDTH * height) / Math.max(1, width)));
    const rgba = renderTerrainRgba(terrain, profile.textures, TERRAIN_PREVIEW_WIDTH, targetHeight || TERRAIN_PREVIEW_HEIGHT, { ambientTint });
    if (!rgba) {
      setDataUrl("");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = TERRAIN_PREVIEW_WIDTH;
    canvas.height = targetHeight || TERRAIN_PREVIEW_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.putImageData(new ImageData(new Uint8ClampedArray(rgba), canvas.width, canvas.height), 0, 0);
    setDataUrl(canvas.toDataURL("image/png"));
  }, [terrain, profile.textures, ambientTint, width, height, showTerrain]);

  const contours = useMemo(() => {
    if (!showContours || !terrain.show_contours) return [];
    return buildContourSegments(terrain, width, height);
  }, [terrain, width, height, showContours]);

  return (
    <g aria-hidden="true">
      {showTerrain && dataUrl && (
        <image href={dataUrl} x="0" y="0" width={width} height={height} preserveAspectRatio="none" />
      )}
      {contours.length > 0 && (
        <g pointerEvents="none" fill="none" stroke="rgba(242,238,232,0.22)" strokeWidth="10" strokeLinecap="round">
          {contours.map((segment, index) => (
            <line
              key={index}
              x1={segment.a[0]}
              y1={segment.a[1]}
              x2={segment.b[0]}
              y2={segment.b[1]}
              strokeOpacity={segment.level >= 0.7 ? 0.34 : 0.18}
            />
          ))}
        </g>
      )}
      {showFoliage && terrain.foliage.length > 0 && (
        <g pointerEvents="none">
          {terrain.foliage.map((item) => (
            <g
              key={item.id}
              transform={`translate(${item.x} ${item.y}) rotate(${item.rotation}) scale(${item.scale})`}
              opacity={Math.min(1, Math.max(0.58, item.shade * 0.9))}
            >
              {renderFoliageGlyph(item)}
            </g>
          ))}
        </g>
      )}
    </g>
  );
}
