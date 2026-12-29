"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { diceQualityProfile } from "../../../shared/dice3d/quality";
import type { MapDocumentV2 } from "../../lib/map-document";
import { decodeTerrainBuffers, renderTerrainRgba, sampleHeightBilinear } from "../../lib/map-terrain";
import { effectiveTerrainRecipe, getBiomeOrDefault, worldProfileForSystem } from "../../lib/map-world";
import styles from "./map-editor.module.css";

type Props = {
  document: MapDocumentV2;
  onClose: () => void;
};

/**
 * Interactive 3D preview of the active Terrain3D map using Three.js.
 * Reuses the repository's adaptive quality profile to stay smooth on mobile.
 */
export function Terrain3DPreview({ document, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const terrain = document.terrain;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !terrain) return;
    const buffers = decodeTerrainBuffers(terrain);
    if (!buffers) {
      setError("Não foi possível ler os dados de terreno.");
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      const quality = diceQualityProfile();
      renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio));
    } catch {
      setError("WebGL indisponível neste dispositivo. Continue usando a vista 2D.");
      return;
    }

    const width = Math.max(280, container.clientWidth || 640);
    const height = Math.max(220, container.clientHeight || 400);
    renderer.setSize(width, height);
    renderer.setClearColor(0x0c0e12, 1);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const profile = worldProfileForSystem(terrain.system_key);
    const biome = getBiomeOrDefault(profile, terrain.biome);
    const { ambientTint } = effectiveTerrainRecipe(profile, biome, terrain.intensity, terrain.variation_value);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x10141a, 0.012);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    const worldW = 36;
    const worldD = (worldW * document.height) / Math.max(1, document.width);
    const elevScale = 2.2 + terrain.relief * 6.5;

    const ambient = new THREE.AmbientLight(0xd8e0ec, 0.72);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.35);
    sun.position.set(-18, 26, -14);
    scene.add(sun);

    // Heightmap plane displaced directly from decoded Terrain3D height buffer.
    const segX = Math.max(8, buffers.cols - 1);
    const segZ = Math.max(8, buffers.rows - 1);
    const geometry = new THREE.PlaneGeometry(worldW, worldD, segX, segZ);
    geometry.rotateX(-Math.PI / 2);
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    for (let z = 0; z < buffers.rows; z += 1) {
      for (let x = 0; x < buffers.cols; x += 1) {
        const idx = z * buffers.cols + x;
        pos.setY(idx, buffers.heights[idx] * elevScale);
      }
    }
    geometry.computeVertexNormals();

    const texW = Math.min(512, buffers.cols * 8);
    const texH = Math.min(384, buffers.rows * 8);
    const rgba = renderTerrainRgba(terrain, profile.textures, texW, texH, { ambientTint });
    const texture = rgba ? new THREE.DataTexture(rgba, texW, texH, THREE.RGBAFormat) : null;
    if (texture) {
      texture.flipY = true;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
    }

    const material = new THREE.MeshStandardMaterial({
      map: texture ?? undefined,
      color: texture ? 0xffffff : 0x56644f,
      roughness: 0.9 - terrain.wetness_level * 0.25,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const terrainMesh = new THREE.Mesh(geometry, material);
    scene.add(terrainMesh);

    // Water plane at configured sea level.
    const waterGeo = new THREE.PlaneGeometry(worldW, worldD);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x24566a,
      transparent: true,
      opacity: 0.58,
      roughness: 0.22,
      metalness: 0.15,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = terrain.water_level * elevScale;
    scene.add(waterMesh);

    const sampleY = (mapX: number, mapY: number) => {
      const gx = (mapX / Math.max(1, document.width)) * (buffers.cols - 1);
      const gy = (mapY / Math.max(1, document.height)) * (buffers.rows - 1);
      return sampleHeightBilinear(buffers.heights, buffers.cols, buffers.rows, gx, gy) * elevScale;
    };
    const toWorld = (mapX: number, mapY: number): [number, number, number] => [
      (mapX / Math.max(1, document.width) - 0.5) * worldW,
      sampleY(mapX, mapY),
      (mapY / Math.max(1, document.height) - 0.5) * worldD,
    ];

    // Instanced foliage/scenery (Terrain3DInstancer pattern).
    const foliageCount = terrain.foliage.length;
    const coneGeo = new THREE.ConeGeometry(0.32, 1.05, 6);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x3b6036, roughness: 0.9 });
    const instanced = foliageCount > 0 ? new THREE.InstancedMesh(coneGeo, coneMat, foliageCount) : null;
    if (instanced) {
      const dummy = new THREE.Object3D();
      terrain.foliage.forEach((item, index) => {
        const [wx, wy, wz] = toWorld(item.x, item.y);
        dummy.position.set(wx, wy + 0.4 * item.scale, wz);
        dummy.rotation.set(0, (item.rotation * Math.PI) / 180, 0);
        const s = item.kind === "rock" ? item.scale * 0.65 : item.scale;
        dummy.scale.set(s, item.kind === "rock" ? s * 0.55 : s, s);
        dummy.updateMatrix();
        instanced.setMatrixAt(index, dummy.matrix);
      });
      instanced.instanceMatrix.needsUpdate = true;
      scene.add(instanced);
    }

    // Extruded walls and pins so rooms match the 2D layout.
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xa29d94, roughness: 0.85 });
    const disposables: Array<{ dispose: () => void }> = [geometry, material, waterGeo, waterMat, coneGeo, coneMat, wallMat];
    if (texture) disposables.push(texture);

    for (const item of document.structures) {
      if (item.type !== "wall") continue;
      for (let i = 1; i < item.points.length; i += 1) {
        const [x1, y1, z1] = toWorld(item.points[i - 1][0], item.points[i - 1][1]);
        const [x2, y2, z2] = toWorld(item.points[i][0], item.points[i][1]);
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 0.05) continue;
        const segGeo = new THREE.BoxGeometry(len, 0.9, Math.max(0.14, (item.thickness / document.width) * worldW));
        const segMesh = new THREE.Mesh(segGeo, wallMat);
        segMesh.position.set((x1 + x2) / 2, Math.max(y1, y2) + 0.45, (z1 + z2) / 2);
        segMesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        scene.add(segMesh);
        disposables.push(segGeo);
      }
    }

    const pinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12);
    disposables.push(pinGeo);
    for (const pin of document.pins) {
      const [px, py, pz] = toWorld(pin.x, pin.y);
      const pinMat = new THREE.MeshStandardMaterial({ color: pin.ring_color ?? 0xd6b15d });
      const pinMesh = new THREE.Mesh(pinGeo, pinMat);
      pinMesh.position.set(px, py + 0.42, pz);
      scene.add(pinMesh);
      disposables.push(pinMat);
    }

    // Simple orbit controls (pointer drag + wheel).
    let yaw = 0.65;
    let pitch = 0.72;
    let radius = 38;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let frameId = 0;

    const updateCamera = () => {
      const cy = Math.sin(pitch) * radius;
      const flat = Math.cos(pitch) * radius;
      camera.position.set(Math.sin(yaw) * flat, cy + elevScale * 0.35, Math.cos(yaw) * flat);
      camera.lookAt(0, elevScale * 0.28, 0);
      renderer.render(scene, camera);
    };

    const onDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      yaw -= (event.clientX - lastX) * 0.008;
      pitch = Math.max(0.22, Math.min(1.42, pitch + (event.clientY - lastY) * 0.008));
      lastX = event.clientX;
      lastY = event.clientY;
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(updateCamera);
    };
    const onUp = () => { dragging = false; };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      radius = Math.max(12, Math.min(72, radius + event.deltaY * 0.03));
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(updateCamera);
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    updateCamera();

    return () => {
      cancelAnimationFrame(frameId);
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dom.removeEventListener("wheel", onWheel);
      for (const resource of disposables) resource.dispose();
      renderer.dispose();
    };
  }, [document, terrain]);

  if (!terrain) return null;

  return (
    <section className={styles.preview3d} aria-label="Prévia 3D do terreno">
      <div className={styles.preview3dHeader}>
        <strong>Vista 3D · Terrain3D</strong>
        <span className={styles.hint}>Arraste para girar, use a roda do mouse para aproximar.</span>
        <button type="button" className={styles.tool} onClick={onClose}>Voltar ao 2D</button>
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : <div ref={containerRef} className={styles.preview3dCanvas} />}
    </section>
  );
}
