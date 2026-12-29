"use client";

import { useEffect, useState } from "react";

import type { MapDocumentV2 } from "../../lib/map-document";
import type { TerrainBrushMode } from "../../lib/map-terrain";
import { getBiomeOrDefault, worldProfileForSystem } from "../../lib/map-world";
import type { MapEditorState } from "./use-map-editor";
import styles from "./map-editor.module.css";

const BRUSH_MODES: Array<{ id: TerrainBrushMode; label: string }> = [
  { id: "raise", label: "Elevar" },
  { id: "lower", label: "Rebaixar" },
  { id: "smooth", label: "Suavizar" },
  { id: "flatten", label: "Nivelar" },
  { id: "paint", label: "Pintar" },
  { id: "spray", label: "Esfumar" },
  { id: "wetness", label: "Umidade" },
  { id: "hole", label: "Buraco" },
  { id: "fill_hole", label: "Fechar" },
  { id: "autoshader", label: "Auto" },
];

export function TerrainCard({ editor, document }: { editor: MapEditorState; document: MapDocumentV2 }) {
  const { terrain } = editor;
  const profile = worldProfileForSystem(document.system_key);
  const [biomeId, setBiomeId] = useState(document.terrain?.biome ?? profile.biomes[0].id);
  const [seed, setSeed] = useState(document.terrain?.seed ?? "");
  const [variationValue, setVariationValue] = useState(document.terrain?.variation_value ?? profile.variation.defaultOption);
  const [intensity, setIntensity] = useState(document.terrain?.intensity ?? profile.variation.defaultIntensity);
  const [waterLevel, setWaterLevel] = useState(document.terrain?.water_level ?? profile.biomes[0].recipe.seaLevel);
  const [relief, setRelief] = useState(document.terrain?.relief ?? profile.biomes[0].recipe.relief);
  const [wetnessLevel, setWetnessLevel] = useState(document.terrain?.wetness_level ?? profile.biomes[0].recipe.wetness);
  const [foliageDensity, setFoliageDensity] = useState(document.terrain?.foliage_density ?? 0.48);

  const biome = getBiomeOrDefault(profile, biomeId);

  useEffect(() => {
    setBiomeId(document.terrain?.biome ?? profile.biomes[0].id);
    setVariationValue(document.terrain?.variation_value ?? profile.variation.defaultOption);
    setIntensity(document.terrain?.intensity ?? profile.variation.defaultIntensity);
  }, [profile.systemKey]);

  function selectBiome(nextId: string) {
    setBiomeId(nextId);
    const next = getBiomeOrDefault(profile, nextId);
    setWaterLevel(next.recipe.seaLevel);
    setRelief(next.recipe.relief);
    setWetnessLevel(next.recipe.wetness);
  }

  function applyWorld(includeStarterStructures: boolean) {
    const chosenSeed = seed.trim() || String(crypto.getRandomValues(new Uint32Array(1))[0]);
    setSeed(chosenSeed);
    terrain.generateWorld({
      systemKey: profile.systemKey,
      biomeId: biome.id,
      seed: chosenSeed,
      variationValue,
      intensity,
      waterLevel,
      relief,
      wetnessLevel,
      foliageDensity,
      includeStarterStructures,
    });
  }

  return (
    <section className={styles.card} aria-label="Terreno e geração de mundo">
      <h4>Terreno · {profile.label}</h4>
      <div className={styles.palette}>
        {BRUSH_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.tool}
            aria-pressed={terrain.brushMode === item.id}
            onClick={() => terrain.setBrushMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <label>
        Raio do pincel ({terrain.brushRadius})
        <input
          type="range"
          min={250}
          max={2200}
          step={50}
          value={terrain.brushRadius}
          onChange={(event) => terrain.setBrushRadius(Number(event.target.value))}
        />
      </label>
      <label>
        Força ({Math.round(terrain.brushStrength * 100)}%)
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={Math.round(terrain.brushStrength * 100)}
          onChange={(event) => terrain.setBrushStrength(Number(event.target.value) / 100)}
        />
      </label>
      {(terrain.brushMode === "paint" || terrain.brushMode === "spray") && (
        <>
          <div className={styles.swatches} aria-label="Texturas do terreno">
            {profile.textures.map((slot) => (
              <button
                key={slot.id}
                type="button"
                className={styles.swatch}
                style={{ background: slot.color }}
                aria-pressed={terrain.textureId === slot.id}
                aria-label={slot.label}
                title={slot.label}
                onClick={() => terrain.setTextureId(slot.id)}
              />
            ))}
          </div>
          <label>
            Ângulo UV ({terrain.uvAngle * 22.5}°)
            <input type="range" min={0} max={15} step={1} value={terrain.uvAngle} onChange={(event) => terrain.setUvAngle(Number(event.target.value))} />
          </label>
          <label>
            Escala UV ({terrain.uvScale})
            <input type="range" min={0} max={7} step={1} value={terrain.uvScale} onChange={(event) => terrain.setUvScale(Number(event.target.value))} />
          </label>
        </>
      )}
      {document.terrain && (
        <div className={styles.row}>
          <button type="button" className={styles.tool} onClick={terrain.toggleContours}>
            {document.terrain.show_contours ? "Ocultar curvas" : "Mostrar curvas"}
          </button>
          <button type="button" className={styles.tool} onClick={() => terrain.setShow3d(true)}>
            Vista 3D
          </button>
        </div>
      )}

      <hr className={styles.divider} />
      <h4>Criação de mundo</h4>
      <label>
        Bioma
        <select value={biome.id} onChange={(event) => selectBiome(event.target.value)}>
          {profile.biomes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <p className={styles.hint}>{biome.summary}</p>
      <label>
        {profile.variation.label}
        <select value={variationValue} onChange={(event) => setVariationValue(event.target.value)}>
          {profile.variation.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <label>
        {profile.variation.intensityLabel} ({Math.round(intensity * 100)}%)
        <input type="range" min={0} max={100} step={5} value={Math.round(intensity * 100)} onChange={(event) => setIntensity(Number(event.target.value) / 100)} />
      </label>
      <label>
        Relevo ({Math.round(relief * 100)}%)
        <input type="range" min={5} max={100} step={5} value={Math.round(relief * 100)} onChange={(event) => setRelief(Number(event.target.value) / 100)} />
      </label>
      <label>
        Nível da água ({Math.round(waterLevel * 100)}%)
        <input type="range" min={0} max={70} step={2} value={Math.round(waterLevel * 100)} onChange={(event) => setWaterLevel(Number(event.target.value) / 100)} />
      </label>
      <label>
        Umidade ({Math.round(wetnessLevel * 100)}%)
        <input type="range" min={0} max={100} step={5} value={Math.round(wetnessLevel * 100)} onChange={(event) => setWetnessLevel(Number(event.target.value) / 100)} />
      </label>
      <label>
        Vegetação / cenário ({Math.round(foliageDensity * 100)}%)
        <input type="range" min={0} max={100} step={5} value={Math.round(foliageDensity * 100)} onChange={(event) => setFoliageDensity(Number(event.target.value) / 100)} />
      </label>
      <label>
        Seed
        <input value={seed} maxLength={128} placeholder="Vazio sorteia" onChange={(event) => setSeed(event.target.value)} />
      </label>
      <div className={styles.row}>
        <button type="button" className={`${styles.tool} ${styles.primary}`} onClick={() => applyWorld(false)}>
          Aplicar terreno
        </button>
        <button type="button" className={styles.tool} onClick={() => applyWorld(true)}>
          Gerar mundo e salas
        </button>
      </div>
    </section>
  );
}
