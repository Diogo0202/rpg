import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyTerrainBrush,
  buildContourSegments,
  decodeControl,
  decodeTerrainBuffers,
  encodeControl,
  flattenTerrainUnderPolygon,
  renderTerrainRgba,
  TERRAIN_MAX_TEXTURES,
} from "../lib/map-terrain.ts";
import {
  applyWorldToDocument,
  generateWorldDocument,
  generateWorldTerrain,
  WORLD_SYSTEM_OPTIONS,
  worldProfileForSystem,
} from "../lib/map-world.ts";
import { parseMapDocument, validateMapDocument } from "../lib/map-document.ts";
import { buildMapGenerationRequest } from "../lib/map-generation.ts";
import { DEMON_HOUSES } from "../../shared/rules/demon-fallen-creation-data.ts";
import { HUNTER_DRIVES } from "../../shared/rules/hunter-creation-data.ts";
import { ONE_RING_CULTURES } from "../../shared/rules/one-ring-rules.ts";
import { SOTDL_FAITHS } from "../../shared/rules/sotdl-creation-data.ts";
import { V3_SECTS } from "../../shared/rules/v3-creation-data.ts";
import { V5_RESONANCES } from "../../shared/rules/v5-sanguine.ts";

test("control map 32-bit packing round-trips all Terrain3D bit fields", () => {
  const control = {
    baseId: 19,
    overlayId: 7,
    blend: 183,
    angle: 11,
    scale: 5,
    hole: true,
    navigable: false,
    autoshader: true,
  };
  const packed = encodeControl(control);
  assert.deepEqual(decodeControl(packed), control);

  const clamped = decodeControl(encodeControl({
    baseId: 99, overlayId: -5, blend: 300, angle: 40, scale: 9, hole: false, navigable: true, autoshader: false,
  }));
  assert.equal(clamped.baseId, TERRAIN_MAX_TEXTURES - 1);
  assert.equal(clamped.overlayId, 0);
  assert.equal(clamped.blend, 255);
  assert.equal(clamped.angle, 15);
  assert.equal(clamped.scale, 7);
});

test("all 6 stored RPG systems expose real variation options and valid world profiles", () => {
  assert.equal(WORLD_SYSTEM_OPTIONS.length, 6);
  const expectedOptions = {
    "one-ring": Object.keys(ONE_RING_CULTURES),
    "shadow-demon-lord": [...SOTDL_FAITHS],
    "vampire-v5": [...V5_RESONANCES],
    "vampire-v3": [...V3_SECTS],
    hunter: [...HUNTER_DRIVES],
    "demon-the-fallen": [...DEMON_HOUSES],
  };
  for (const [systemKey, options] of Object.entries(expectedOptions)) {
    const profile = worldProfileForSystem(systemKey);
    assert.equal(profile.systemKey, systemKey);
    assert.deepEqual(profile.variation.options, options);
    assert.ok(profile.biomes.length >= 5, `${systemKey} deve ter ao menos 5 biomas`);
    assert.ok(profile.textures.length >= 8, `${systemKey} deve ter ao menos 8 texturas`);
  }
});

test("world generation is reproducible by seed and round-trips through MapDocumentV2 validation", () => {
  const first = generateWorldDocument({
    systemKey: "shadow-demon-lord",
    biomeId: "trincheiras_lama",
    seed: "frente-sul-42",
    intensity: 0.7,
    includeStarterStructures: true,
  });
  const second = generateWorldDocument({
    systemKey: "shadow-demon-lord",
    biomeId: "trincheiras_lama",
    seed: "frente-sul-42",
    intensity: 0.7,
    includeStarterStructures: true,
  });
  assert.equal(validateMapDocument(first), "");
  assert.equal(first.terrain.heights_b64, second.terrain.heights_b64);
  assert.equal(first.terrain.controls_b64, second.terrain.controls_b64);
  assert.ok(first.structures.length >= 4, "deve incluir estruturas iniciais niveladas");

  const parsed = parseMapDocument(JSON.parse(JSON.stringify(first)));
  assert.equal(parsed.error, "");
  assert.deepEqual(parsed.document.terrain, first.terrain);
});

test("sculpting, painting, wetness and hole brushes update terrain deterministically", () => {
  const base = generateWorldTerrain({ systemKey: "one-ring", biomeId: "condado_verde", seed: "braga" });
  const before = decodeTerrainBuffers(base);
  const centerIdx = Math.floor(before.rows / 2) * before.cols + Math.floor(before.cols / 2);

  const raised = applyTerrainBrush(base, [5000, 3750], 10000, 7500, { mode: "raise", radius: 1400, strength: 1 });
  assert.ok(decodeTerrainBuffers(raised).heights[centerIdx] > before.heights[centerIdx]);

  const painted = applyTerrainBrush(raised, [5000, 3750], 10000, 7500, { mode: "paint", radius: 1200, strength: 1, textureId: 6, angle: 9, scale: 4 });
  const paintedCtrl = decodeControl(decodeTerrainBuffers(painted).controls[centerIdx]);
  assert.equal(paintedCtrl.baseId, 6);
  assert.equal(paintedCtrl.angle, 9);
  assert.equal(paintedCtrl.scale, 4);
  assert.equal(paintedCtrl.autoshader, false);

  const wet = applyTerrainBrush(painted, [5000, 3750], 10000, 7500, { mode: "wetness", radius: 1200, strength: 1 });
  assert.ok(decodeTerrainBuffers(wet).wetness[centerIdx] >= before.wetness[centerIdx]);

  const holed = applyTerrainBrush(wet, [5000, 3750], 10000, 7500, { mode: "hole", radius: 1000, strength: 1 });
  assert.equal(decodeControl(decodeTerrainBuffers(holed).controls[centerIdx]).hole, true);

  const filled = applyTerrainBrush(holed, [5000, 3750], 10000, 7500, { mode: "fill_hole", radius: 1200, strength: 1 });
  assert.equal(decodeControl(decodeTerrainBuffers(filled).controls[centerIdx]).hole, false);
});

test("flattening under a polygon levels terrain and clears foliage inside rooms", () => {
  const terrain = generateWorldTerrain({ systemKey: "one-ring", biomeId: "floresta_antiga", seed: "vales", foliageDensity: 0.9 });
  const box = [[2000, 2000], [8000, 2000], [8000, 6000], [2000, 6000]];
  const flat = flattenTerrainUnderPolygon(terrain, box, 10000, 7500);
  const buffers = decodeTerrainBuffers(flat);
  const insideValues = [];
  for (let y = 0; y < buffers.rows; y += 1) {
    const py = (y / (buffers.rows - 1)) * 7500;
    for (let x = 0; x < buffers.cols; x += 1) {
      const px = (x / (buffers.cols - 1)) * 10000;
      if (px > 2300 && px < 7700 && py > 2300 && py < 5700) insideValues.push(buffers.heights[y * buffers.cols + x]);
    }
  }
  assert.ok(insideValues.length > 0);
  const spread = Math.max(...insideValues) - Math.min(...insideValues);
  assert.ok(spread < 0.002, `esperado platô nivelado, mas variação foi ${spread}`);
  assert.ok(flat.foliage.every((item) => !(item.x > 2000 && item.x < 8000 && item.y > 2000 && item.y < 6000)));
});

test("applyWorldToDocument preserves existing pins and fog while updating terrain", () => {
  const doc = generateWorldDocument({ systemKey: "vampire-v5", biomeId: "centro_noturno", seed: "noite-1" });
  doc.pins.push({ id: "p1", kind: "npc", label: "Informante", x: 3000, y: 3000, gm_only: false });
  doc.fog = { enabled: true, line_of_sight: false, regions: [] };
  const updated = applyWorldToDocument(doc, { systemKey: "vampire-v5", biomeId: "esgotos_nosferatu", seed: "esgoto-9", variationValue: "Vazia", intensity: 0.8 });
  assert.equal(updated.pins.length, 1);
  assert.equal(updated.fog.enabled, true);
  assert.equal(updated.terrain.biome, "esgotos_nosferatu");
  assert.equal(updated.terrain.variation_value, "Vazia");
  assert.equal(validateMapDocument(updated), "");
});

test("software shader and contour extractor produce valid outputs", () => {
  const profile = worldProfileForSystem("demon-the-fallen");
  const terrain = generateWorldTerrain({ systemKey: "demon-the-fallen", biomeId: "fenda_abissal", seed: "abismo-7", intensity: 0.9 });
  const rgba = renderTerrainRgba(terrain, profile.textures, 64, 48);
  assert.ok(rgba);
  assert.equal(rgba.length, 64 * 48 * 4);
  const contours = buildContourSegments(terrain, 10000, 7500);
  assert.ok(contours.length > 0);
});

test("buildMapGenerationRequest accepts optional world params without changing default output", () => {
  const extended = buildMapGenerationRequest({
    width: "32", height: "24", rooms: "6", seed: "mundo-3d",
    systemKey: "hunter", biome: "rodovia_noite", variationValue: "Juramento", intensity: 0.65, relief: 0.4, wetness: 0.5, waterLevel: 0.2,
  });
  assert.equal(extended.error, "");
  assert.deepEqual(extended.request, {
    width: 32, height: 24, room_count: 6, seed: "mundo-3d",
    system_key: "hunter", biome: "rodovia_noite", variation_value: "Juramento", intensity: 0.65, relief: 0.4, wetness: 0.5, water_level: 0.2,
  });
});
