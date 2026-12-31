"use client";

import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import type { FogRegion, MapDocumentV2, MapPin, MapStructure } from "../../lib/map-document";
import { pointAlongPolyline, type Point } from "../../lib/map-geometry";
import { findDoor, findFloor, findPinIcon, findProp, findWall, type MapKit } from "../../lib/map-kits";
import { initials } from "../../lib/portraits";
import { renderDoorGraphic, renderFloorPattern, renderPropShapes, renderWallLayers } from "./map-art";
import { pinTitle, type SheetStates } from "../../lib/map-pin-states";
import { PinStatesLayer } from "./pin-states";
import { TerrainLayer } from "./terrain-layer";
import styles from "./map-editor.module.css";

export type CanvasPointer = { kind: "down" | "move" | "up" | "double"; point: Point; shift: boolean; button: number };
export type CanvasDraft =
  | { type: "polyline"; points: Point[]; cursor: Point | null; closed: boolean }
  | { type: "rect"; from: Point; to: Point }
  | { type: "brush"; center: Point; radius: number }
  | null;
export type LayerVisibility = { terrain?: boolean; contours?: boolean; foliage?: boolean; areas: boolean; shadows: boolean; walls: boolean; props: boolean; pins: boolean; grid: boolean; fog: boolean };
export const ALL_LAYERS: LayerVisibility = { terrain: true, contours: true, foliage: true, areas: true, shadows: true, walls: true, props: true, pins: true, grid: true, fog: true };
/** Player-side masks: fog regions in order (null = no fog) and sight polygons from own pins. */
export type CanvasVision = { fogRegions: FogRegion[] | null; sight: Point[][] | null };

export const PIN_RADIUS = { small: 110, medium: 150, large: 200 } as const;
const LEGACY_COLORS: Record<string, string> = { room: "#536b59", corridor: "#947a55", wall: "#252b28", water: "#365f69", forest: "#345541", mountain: "#77776c" };

type View = { x: number; y: number; scale: number };

type Props = {
  document: MapDocumentV2;
  kit: MapKit;
  portraitUrls: Record<string, string>;
  /** Portrait path per character sheet id (editor) or embedded in each pin (player view). */
  portraitPaths?: Record<string, string | null>;
  mode: "editor" | "player";
  selectedId?: string | null;
  draft?: CanvasDraft;
  layers?: LayerVisibility;
  movablePinIds?: Set<string>;
  label: string;
  onPointer?: (event: CanvasPointer) => void;
  /** Hand tool or two fingers pan; otherwise pointer events go to onPointer. */
  panMode?: boolean;
  /** Darkens what the viewer cannot see (fog and line of sight). */
  vision?: CanvasVision | null;
  /** Signed URL of the campaign image drawn under everything else. */
  backgroundUrl?: string | null;
  /** Editor overlay: outlines of fog regions (reveal in green, hide in red). */
  fogOutlines?: FogRegion[] | null;
  /** Estados por ficha; os pinos de personagem mostram os três mais graves. */
  sheetStates?: SheetStates;
};

const pointsAttr = (points: Point[]) => points.map(([x, y]) => `${x},${y}`).join(" ");

/** Top-down SVG renderer shared by the master's editor and the players' view. */
export function MapCanvas(props: Props) {
  const { document, kit, portraitUrls, portraitPaths = {}, mode, selectedId, draft, layers = ALL_LAYERS, movablePinIds, label, onPointer, panMode, vision, fogOutlines, backgroundUrl, sheetStates } = props;
  const uid = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const pan = useRef<{ startX: number; startY: number; view: View } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; view: View } | null>(null);

  useEffect(() => { setView({ x: 0, y: 0, scale: 1 }); }, [document.width, document.height]);

  const width = document.width;
  const height = document.height;
  const viewWidth = width / view.scale;
  const viewHeight = height / view.scale;
  const walls = new Map(document.structures.filter((item) => item.type === "wall").map((item) => [item.id, item]));

  function toMap(clientX: number, clientY: number): Point {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return [0, 0];
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return [Math.min(width, Math.max(0, point.x)), Math.min(height, Math.max(0, point.y))];
  }

  function clampView(next: View): View {
    const scale = Math.min(8, Math.max(1, next.scale));
    return { scale, x: Math.min(width - width / scale, Math.max(0, next.x)), y: Math.min(height - height / scale, Math.max(0, next.y)) };
  }

  function zoomAt(clientX: number, clientY: number, factor: number) {
    const [mx, my] = toMap(clientX, clientY);
    setView((current) => {
      const scale = Math.min(8, Math.max(1, current.scale * factor));
      const ratio = current.scale / scale;
      return clampView({ scale, x: mx - (mx - current.x) * ratio, y: my - (my - current.y) * ratio });
    });
  }

  // React registers wheel handlers as passive, so preventDefault would not stop
  // the page from scrolling while zooming; attach a non-passive listener instead.
  const zoomRef = useRef(zoomAt);
  zoomRef.current = zoomAt;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomRef.current(event.clientX, event.clientY, event.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  function emit(kind: CanvasPointer["kind"], event: ReactPointerEvent<SVGSVGElement>) {
    onPointer?.({ kind, point: toMap(event.clientX, event.clientY), shift: event.shiftKey, button: event.button });
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), view };
      pan.current = null;
      return;
    }
    if (panMode || event.button === 1) {
      pan.current = { startX: event.clientX, startY: event.clientY, view };
      return;
    }
    emit("down", event);
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const factor = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.distance);
      const base = pinch.current.view;
      setView(clampView({ ...base, scale: base.scale * factor }));
      return;
    }
    if (pan.current) {
      const rect = event.currentTarget.getBoundingClientRect();
      const base = pan.current.view;
      const dx = ((event.clientX - pan.current.startX) / Math.max(1, rect.width)) * (width / base.scale);
      const dy = ((event.clientY - pan.current.startY) / Math.max(1, rect.height)) * (height / base.scale);
      setView(clampView({ ...base, x: base.x - dx, y: base.y - dy }));
      return;
    }
    emit("move", event);
  }

  function onPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pan.current) { pan.current = null; return; }
    emit("up", event);
  }

  function renderStructure(item: MapStructure): ReactNode {
    const selected = item.id === selectedId;
    const hiddenTag = mode === "editor" && item.gm_only ? styles.gmOnly : undefined;
    switch (item.type) {
      case "area": {
        const floor = findFloor(kit, item.material);
        return <g key={item.id} className={hiddenTag}>
          <polygon points={pointsAttr(item.points)} fill={`url(#${uid}-floor-${floor.id})`} stroke={selected ? "#f0c77f" : "rgba(0,0,0,.25)"} strokeWidth={selected ? 30 : 10} />
          {item.label && <text className={styles.areaLabel} x={item.points.reduce((sum, [x]) => sum + x, 0) / item.points.length} y={item.points.reduce((sum, [, y]) => sum + y, 0) / item.points.length}>{item.label}</text>}
        </g>;
      }
      case "shadow":
        return <polygon key={item.id} className={hiddenTag} points={pointsAttr(item.points)} fill="#05060a" fillOpacity={item.opacity}
          stroke={selected ? "#f0c77f" : mode === "editor" ? "rgba(240,199,127,.35)" : "none"} strokeWidth={selected ? 30 : 12} strokeDasharray={mode === "editor" ? "60 40" : undefined} />;
      case "wall": {
        const wall = findWall(kit, item.material);
        return <g key={item.id} className={hiddenTag}>
          {renderWallLayers(wall, pointsAttr(item.points), item.thickness, selected)}
        </g>;
      }
      case "door": {
        const wall = walls.get(item.wall_id);
        if (!wall || wall.type !== "wall") return null;
        const style = findDoor(kit, item.style);
        const { point: [x, y], angle } = pointAlongPolyline(wall.points, item.at);
        const degrees = (angle * 180) / Math.PI;
        const depth = wall.thickness + 24;
        if (style.secret && mode === "player") return null;
        return <g key={item.id} transform={`translate(${x} ${y}) rotate(${degrees})`} className={hiddenTag}>
          {renderDoorGraphic(style, item.width, depth, item.state, selected, findFloor(kit, document.background).fill)}
        </g>;
      }
      case "prop": {
        const definition = findProp(kit, item.kind);
        if (!definition) return null;
        const factor = (definition.size * item.scale) / 100;
        return <g key={item.id} className={hiddenTag} transform={`translate(${item.x} ${item.y}) rotate(${item.rotation}) scale(${factor})`}>
          {renderPropShapes(definition.shapes)}
          {selected && <circle r="60" fill="none" stroke="#f0c77f" strokeWidth={6 / Math.max(0.2, factor / 3)} />}
        </g>;
      }
    }
  }

  function renderPin(pin: MapPin): ReactNode {
    const radius = PIN_RADIUS[pin.size ?? "medium"];
    const ring = pin.ring_color ?? (pin.kind === "character" ? "#d6b15d" : pin.kind === "npc" ? "#a16b8d" : "#83a89a");
    const path = pin.kind === "character" ? (pin.portrait_path ?? (pin.sheet_id ? portraitPaths[pin.sheet_id] : null)) : null;
    const url = path ? portraitUrls[path] : undefined;
    const icon = pin.kind === "character" ? undefined : findPinIcon(kit, pin.icon);
    const selected = pin.id === selectedId;
    const movable = movablePinIds?.has(pin.id);
    return <g key={pin.id} transform={`translate(${pin.x} ${pin.y})`} className={`${styles.pin} ${mode === "editor" && pin.gm_only ? styles.gmOnly : ""} ${movable ? styles.movable : ""}`}>
      <title>{pinTitle(pin.label, pin.sheet_id ? sheetStates?.[pin.sheet_id] : undefined)}</title>
      <circle r={radius + 22} fill="rgba(0,0,0,.45)" />
      {url
        ? <><clipPath id={`${uid}-clip-${pin.id}`}><circle r={radius} /></clipPath><image href={url} x={-radius} y={-radius} width={radius * 2} height={radius * 2} clipPath={`url(#${uid}-clip-${pin.id})`} preserveAspectRatio="xMidYMid slice" /></>
        : <circle r={radius} fill={pin.kind === "item" ? "#22302b" : "#2a2230"} />}
      {!url && pin.kind === "character" && <text className={styles.pinInitials} fontSize={radius * 0.8}>{initials(pin.label)}</text>}
      {icon && <path d={icon.path} fill="#f2eee8" transform={`translate(${-radius * 0.62} ${-radius * 0.62}) scale(${(radius * 1.24) / 24})`} />}
      <circle r={radius} fill="none" stroke={ring} strokeWidth={pin.kind === "item" ? 22 : 30} strokeDasharray={pin.kind === "item" ? "40 18" : undefined} />
      {selected && <circle r={radius + 50} fill="none" stroke="#f0c77f" strokeWidth="22" />}
      <text className={styles.pinLabel} y={radius + 110} fontSize="110">{pin.label}</text>
    </g>;
  }

  const floors = kit.floors;
  const legacy = document.legacy;
  const background = findFloor(kit, document.background);
  return <div className={styles.canvasFrame}>
    {view.scale > 1 && <button type="button" className={styles.resetView} onClick={() => setView({ x: 0, y: 0, scale: 1 })}>Ajustar vista</button>}
    <svg
    ref={svgRef}
    className={`${styles.canvas} ${panMode ? styles.panning : ""}`}
    viewBox={`${view.x} ${view.y} ${viewWidth} ${viewHeight}`}
    preserveAspectRatio="xMidYMid meet"
    role="img"
    aria-label={label}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerUp}
    onPointerCancel={onPointerUp}
    onDoubleClick={(event) => onPointer?.({ kind: "double", point: toMap(event.clientX, event.clientY), shift: event.shiftKey, button: 0 })}
  >
    <defs>
      {floors.map((floor) => {
        const tile = floor.tileSize ?? 240;
        return <pattern key={floor.id} id={`${uid}-floor-${floor.id}`} width={tile} height={tile} patternUnits="userSpaceOnUse">{renderFloorPattern(floor)}</pattern>;
      })}
      <pattern id={`${uid}-grid`} width={document.grid.size} height={document.grid.size} patternUnits="userSpaceOnUse">
        <path d={`M${document.grid.size} 0H0V${document.grid.size}`} fill="none" stroke="rgba(230,236,226,.18)" strokeWidth="8" />
      </pattern>
    </defs>
    <rect width={width} height={height} fill={`url(#${uid}-floor-${background.id})`} />
    {backgroundUrl && <image data-testid="map-background" href={backgroundUrl} width={width} height={height} preserveAspectRatio="xMidYMid meet" />}
    {document.terrain && (
      <TerrainLayer
        terrain={document.terrain}
        width={width}
        height={height}
        showTerrain={layers.terrain !== false}
        showContours={layers.contours !== false}
        showFoliage={layers.foliage !== false}
      />
    )}
    {legacy && <g aria-hidden="true">{legacy.terrain.map((cell) => {
      const cellWidth = width / legacy.width;
      const cellHeight = height / legacy.height;
      const color = LEGACY_COLORS[cell.kind];
      return color ? <rect key={`${cell.x}-${cell.y}`} x={cell.x * cellWidth} y={cell.y * cellHeight} width={cellWidth + 1} height={cellHeight + 1} fill={color} /> : null;
    })}</g>}
    {layers.areas && document.structures.filter((item) => item.type === "area").map(renderStructure)}
    {layers.grid && document.grid.visible && <rect width={width} height={height} fill={`url(#${uid}-grid)`} pointerEvents="none" />}
    {layers.shadows && document.structures.filter((item) => item.type === "shadow").map(renderStructure)}
    {layers.walls && document.structures.filter((item) => item.type === "wall").map(renderStructure)}
    {layers.walls && document.structures.filter((item) => item.type === "door").map(renderStructure)}
    {layers.props && document.structures.filter((item) => item.type === "prop").map(renderStructure)}
    {mode === "editor" && legacy?.markers.map((marker) => <circle key={marker.id} cx={marker.x} cy={(marker.y / 10_000) * height} r="70" fill={marker.color} stroke="#111714" strokeWidth="14"><title>{marker.label}</title></circle>)}
    {layers.pins && document.pins.map(renderPin)}
    {vision?.sight && <g pointerEvents="none" aria-hidden="true">
      <mask id={`${uid}-sight`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
        <rect width={width} height={height} fill="white" />
        {vision.sight.map((polygon, index) => <polygon key={index} points={pointsAttr(polygon)} fill="black" />)}
      </mask>
      <rect width={width} height={height} fill="#05060a" fillOpacity={0.72} mask={`url(#${uid}-sight)`} />
    </g>}
    {vision?.fogRegions && <g pointerEvents="none" aria-hidden="true">
      <mask id={`${uid}-fog`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
        <rect width={width} height={height} fill="white" />
        {vision.fogRegions.map((region) => <polygon key={region.id} points={pointsAttr(region.points)} fill={region.mode === "reveal" ? "black" : "white"} />)}
      </mask>
      <rect width={width} height={height} fill="#030305" mask={`url(#${uid}-fog)`} />
    </g>}
    {layers.fog && fogOutlines?.map((region) => <polygon key={region.id} points={pointsAttr(region.points)} pointerEvents="none"
      fill={region.mode === "reveal" ? "rgba(120,200,140,.10)" : "rgba(220,90,90,.16)"} stroke={region.mode === "reveal" ? "rgba(120,200,140,.8)" : "rgba(220,90,90,.85)"}
      strokeWidth="18" strokeDasharray="70 40"><title>{`${region.mode === "reveal" ? "Revelado" : "Oculto"} · ${region.players ? "jogador específico" : "todos"}`}</title></polygon>)}
    {draft?.type === "polyline" && <polyline className={styles.draft}
      points={pointsAttr(draft.cursor ? [...draft.points, draft.cursor] : draft.points)}
      fill={draft.closed ? "rgba(240,199,127,.12)" : "none"} />}
    {draft?.type === "polyline" && draft.points.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="45" className={styles.draftPoint} />)}
    {draft?.type === "rect" && <rect className={styles.draft} x={Math.min(draft.from[0], draft.to[0])} y={Math.min(draft.from[1], draft.to[1])}
      width={Math.abs(draft.to[0] - draft.from[0])} height={Math.abs(draft.to[1] - draft.from[1])} fill="rgba(240,199,127,.12)" />}
    {draft?.type === "brush" && <circle cx={draft.center[0]} cy={draft.center[1]} r={draft.radius} className={styles.draft} fill="rgba(240,199,127,.08)" />}
  </svg>
    {sheetStates && layers.pins && <PinStatesLayer pins={document.pins} states={sheetStates} svgRef={svgRef}
      view={{ x: view.x, y: view.y, width: viewWidth, height: viewHeight }} radiusOf={(pin) => PIN_RADIUS[pin.size ?? "medium"]} />}
  </div>;
}
