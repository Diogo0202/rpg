"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  houseStructures, MAX_FOG_REGIONS, MAX_POINTS, newMapId, parseMapDocument, removeElement, validateMapDocument,
  type MapDocumentV2, type MapFog, type MapPin, type MapStructure,
} from "../../lib/map-document";
import { distance, rectanglePoints, snapAngle, snapToGrid, snapToPoints, type Point } from "../../lib/map-geometry";
import { kitForSystem } from "../../lib/map-kits";
import { PORTRAIT_SMALL_SIZE } from "../../lib/portraits";
import { fogCellRect, redactForViewer, viewerMasks } from "../../lib/map-visibility";
import { buildUniversalVtt, vttImageSize } from "../../lib/map-transfer";
import { connectRooms, copySelection, duplicateSelection, findRoom, moveSelection, pasteClip, type MapClip, type PasteResult } from "../../lib/map-editing";
import { readMapClip, writeMapClip } from "../../lib/map-clipboard";
import { blobToBase64, downloadBlob, rasterizeMapSvg, type RasterFormat } from "../../lib/map-raster";
import { buildMapPdf } from "../../lib/map-pdf";
import { applyTerrainBrush, type TerrainBrushMode } from "../../lib/map-terrain";
import { describeMapChanges, describeOverwritten } from "../../lib/map-draft";
import {
  applyWorldToDocument,
  effectiveTerrainRecipe,
  generateWorldDocument,
  generateWorldTerrain,
  getBiomeOrDefault,
  worldProfileForSystem,
  type WorldGenerationOptions,
} from "../../lib/map-world";
import { usePortraitUrls } from "../portrait-picker";
import { ALL_LAYERS, type CanvasDraft, type CanvasPointer, type LayerVisibility } from "./map-canvas";
import { draftKey, dropDraft, keepDraft, readDraft, type MapDraft } from "./draft-store";
import type { EditableMap, MapEditorData } from "./map-editor-data";
import {
  chosenMove, EMPTY_FOG, fogPlayers, fogRegion, HISTORY_LIMIT, hitTest, mapFilePart, nearestWall, regionTargets, SNAP_RADIUS, wholeMap,
  type Tool,
} from "./editor-model";
import type { EntityOption, SheetOption } from "./pin-creator";

type Drag = { id: string; from: Point; base: MapDocumentV2; moved: boolean };
type PinDraft = { pin: MapPin; isNew: boolean };
type Rect = { from: Point; to: Point };

/** Histórico de desfazer/refazer do documento, limitado a HISTORY_LIMIT passos. */
function useDocumentHistory(initial: MapDocumentV2 | null, restored?: MapDraft) {
  const [document, setDocument] = useState<MapDocumentV2 | null>(restored?.document ?? initial);
  const [past, setPast] = useState<MapDocumentV2[]>(restored?.past ?? []);
  const [future, setFuture] = useState<MapDocumentV2[]>(restored?.future ?? []);

  function remember(previous: MapDocumentV2) {
    setPast((items) => [...items.slice(-(HISTORY_LIMIT - 1)), previous]);
    setFuture([]);
  }

  return {
    document, past, future,
    /** Mostra um estado intermediário (arrasto) sem entrar no histórico. */
    preview: setDocument,
    commit(next: MapDocumentV2) {
      if (document) remember(document);
      setDocument(next);
    },
    /** Fecha um arrasto: o estado de antes vira um passo do histórico. */
    settle: remember,
    undo(): boolean {
      if (!document || past.length === 0) return false;
      setFuture((items) => [document, ...items].slice(0, HISTORY_LIMIT));
      setDocument(past[past.length - 1]);
      setPast((items) => items.slice(0, -1));
      return true;
    },
    redo() {
      if (!document || future.length === 0) return;
      setPast((items) => [...items, document].slice(-HISTORY_LIMIT));
      setDocument(future[0]);
      setFuture((items) => items.slice(1));
    },
    reset(next: MapDocumentV2 | null) {
      setDocument(next); setPast([]); setFuture([]);
    },
  };
}

/** Estado e comandos do editor de mapas do narrador. A vista só lê o que este hook devolve. */
export function useMapEditor({ campaignId, viewerId, map, onSaved, onStale, data }: {
  campaignId: string; viewerId: string; map: EditableMap; onSaved: (map: EditableMap) => void; onStale?: () => void; data: MapEditorData;
}) {
  const key = draftKey(viewerId, campaignId, map.id);
  const [restored] = useState(() => readDraft(key));
  // A versão sobre a qual se desenha. `map` pode chegar mais novo, mandado por outra sessão.
  const [base, setBase] = useState(restored?.base ?? map);
  const initial = useMemo(() => parseMapDocument(base.document, base.system_key), [base]);
  const history = useDocumentHistory(initial.document, restored);
  const { document, commit } = history;
  const [name, setName] = useState(restored?.name ?? base.name);
  const [shared, setShared] = useState(restored?.shared ?? base.shared_with_players);
  const [tool, setTool] = useState<Tool>(restored?.tool ?? "select");
  const [houseShape, setHouseShape] = useState<"rect" | "polygon">("rect");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [corridorWidth, setCorridorWidth] = useState(500);
  const [roomVertex, setRoomVertex] = useState(0);
  const [draftPoints, setDraftPoints] = useState<Point[]>(restored?.draftPoints ?? []);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [rect, setRectState] = useState<Rect | null>(null);
  // Pointer events can arrive faster than React re-renders; read the live rectangle from a ref.
  const rectRef = useRef<Rect | null>(null);
  const setRect = (next: Rect | null) => { rectRef.current = next; setRectState(next); };
  const [pinDraft, setPinDraft] = useState<PinDraft | null>(restored?.pinDraft ?? null);
  const [layers, setLayers] = useState<LayerVisibility>(ALL_LAYERS);
  const [snapGrid, setSnapGrid] = useState(false);
  const [previewPlayers, setPreviewPlayers] = useState(false);
  const [previewViewer, setPreviewViewer] = useState<string>("all");
  const [sheets, setSheets] = useState<SheetOption[]>([]);
  const [entities, setEntities] = useState<EntityOption[]>([]);
  const [referencesReady, setReferencesReady] = useState(false);
  const [clip, setClip] = useState<MapClip | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState(restored ? "Seu desenho não salvo continua aqui." : initial.error);
  const drag = useRef<Drag | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const kit = kitForSystem(document?.system_key ?? map.system_key);
  const [wallMaterial, setWallMaterial] = useState(kit.walls[0].id);
  const [wallThickness, setWallThickness] = useState(kit.walls[0].thickness);
  const [floorMaterial, setFloorMaterial] = useState(kit.houseFloor);
  const [doorStyle, setDoorStyle] = useState(kit.doors[0].id);
  const [propKind, setPropKind] = useState(kit.props[0].id);
  const [shadowOpacity, setShadowOpacity] = useState(0.55);
  const [shadowGmOnly, setShadowGmOnly] = useState(false);
  const [fogMode, setFogMode] = useState<"reveal" | "hide">("reveal");
  const [fogTarget, setFogTarget] = useState<string>("all");
  const [brushMode, setBrushMode] = useState<TerrainBrushMode>("raise");
  const [brushRadius, setBrushRadius] = useState(900);
  const [brushStrength, setBrushStrength] = useState(0.55);
  const [textureId, setTextureId] = useState(1);
  const [uvAngle, setUvAngle] = useState(0);
  const [uvScale, setUvScale] = useState(2);
  const [show3d, setShow3d] = useState(false);
  const [brushCursor, setBrushCursor] = useState<Point | null>(null);
  const terrainStroke = useRef<{ base: MapDocumentV2; live: MapDocumentV2 } | null>(null);

  /** Troca o que está na tela por uma versão salva. O desenho local deixa de existir. */
  function adopt(next: EditableMap) {
    const parsed = parseMapDocument(next.document, next.system_key);
    setBase(next); history.reset(parsed.document); setName(next.name); setShared(next.shared_with_players);
    setSelectedId(null); setSelectedIds([]); setDraftPoints([]); setRect(null); setPinDraft(null);
    drag.current = null; terrainStroke.current = null;
    // Salvar recarrega o mapa; a confirmação precisa continuar na tela.
    if (parsed.error) setMessage(parsed.error);
  }

  const redrawn = useMemo(() => document !== initial.document && JSON.stringify(document) !== JSON.stringify(initial.document), [document, initial]);
  const edited = redrawn || name !== base.name || shared !== base.shared_with_players;
  // Traço aberto, formulário de pin e passos para refazer também são trabalho da pessoa.
  const hasLocal = edited || history.future.length > 0 || draftPoints.length > 0 || pinDraft !== null || rect !== null;
  const newer = map.version > base.version && !saving ? map : null;
  const conflict = newer && hasLocal ? newer : null;

  // Sem trabalho local, a versão nova entra direto.
  useEffect(() => {
    if (newer && !hasLocal) adopt(newer);
  }, [newer, hasLocal]);

  useEffect(() => {
    if (hasLocal && document) keepDraft(key, { base, document, past: history.past, future: history.future, name, shared, tool, draftPoints, pinDraft });
    else dropDraft(key);
  });

  function describeConflict() {
    if (!conflict) return null;
    const theirs = parseMapDocument(conflict.document, conflict.system_key).document;
    if (!theirs || !initial.document || !document) return null;
    const state = (row: EditableMap, doc: MapDocumentV2) => ({ document: doc, name: row.name, shared: row.shared_with_players, backgroundId: row.background_image_id ?? null });
    const start = state(base, initial.document);
    const remote = state(conflict, theirs);
    // Nome e compartilhamento que este narrador não mexeu seguem a outra sessão.
    const mine = { ...remote, document, name: name === base.name ? conflict.name : name, shared: shared === base.shared_with_players ? conflict.shared_with_players : shared };
    const pending = [
      ...(draftPoints.length ? ["um traço em andamento"] : []),
      ...(pinDraft ? ["um pin ainda em edição"] : []),
    ];
    return {
      version: conflict.version,
      theirs: describeMapChanges(start, remote),
      mine: [...describeMapChanges(start, { ...start, document, name, shared }), ...pending],
      // O que salvar o meu desfaz do que veio da outra sessão.
      overwritten: describeOverwritten(start, remote, mine),
      newBackground: (conflict.background_image_id ?? null) !== (base.background_image_id ?? null),
    };
  }

  function keepMine() {
    if (!conflict) return;
    if (name === base.name) setName(conflict.name);
    if (shared === base.shared_with_players) setShared(conflict.shared_with_players);
    setBase(conflict);
    setMessage("Você continua com o seu desenho. Salvar mapa agora substitui a versão da outra sessão.");
  }

  function loadTheirs() {
    if (!conflict) return;
    adopt(conflict);
    setMessage("Mapa novo carregado. O desenho não salvo foi descartado.");
  }

  useEffect(() => {
    setWallMaterial(kit.walls[0].id); setWallThickness(kit.walls[0].thickness); setFloorMaterial(kit.houseFloor);
    setDoorStyle(kit.doors[0].id); setPropKind(kit.props[0].id);
  }, [kit.theme]);

  useEffect(() => {
    let active = true;
    data.loadReferences(campaignId).then((references) => {
      if (!active) return;
      setSheets(references.sheets);
      setEntities(references.entities);
      setReferencesReady(true);
    }).catch(() => { if (active) setMessage("Não foi possível carregar fichas e entidades da campanha."); });
    return () => { active = false; };
  }, [campaignId, data]);

  useEffect(() => { setClip(readMapClip(viewerId)); }, [viewerId]);

  const portraitPaths = useMemo(() => Object.fromEntries(sheets.map((sheet) => [sheet.id, sheet.portrait_path])), [sheets]);
  const players = useMemo(() => fogPlayers(sheets), [sheets]);
  const preview = useMemo(() => {
    if (!previewPlayers || !document) return null;
    const player = players.find((item) => item.id === previewViewer);
    const viewer = { userId: player?.id ?? null, ownSheetIds: player?.sheetIds ?? new Set<string>() };
    const shown = redactForViewer(document, viewer);
    return { shown, vision: viewerMasks(shown, viewer) };
  }, [previewPlayers, previewViewer, document, players]);
  const signedUrls = usePortraitUrls(data.portraitUrls ? [] : sheets.map((sheet) => sheet.portrait_path), PORTRAIT_SMALL_SIZE);
  const portraitUrls = data.portraitUrls ?? signedUrls;

  function undo() {
    if (history.undo()) setSelectedId(null);
  }

  function addStructures(...structures: MapStructure[]) {
    if (document) commit({ ...document, structures: [...document.structures, ...structures] });
  }

  function snap(point: Point, shift: boolean): Point {
    if (!document) return point;
    const anchor = draftPoints[draftPoints.length - 1];
    let next = point;
    if (shift && anchor) next = snapAngle(anchor, point);
    else {
      const endpoints = document.structures.flatMap((item) => item.type === "wall" ? [item.points[0], item.points[item.points.length - 1]] : []);
      next = snapToPoints(point, [...endpoints, ...draftPoints.slice(0, 1)], SNAP_RADIUS);
    }
    return snapGrid && next === point ? snapToGrid(next, document.grid.size) : next;
  }

  function finishPolyline() {
    if (!document) return;
    if (tool === "wall" && draftPoints.length >= 2) {
      addStructures({ id: newMapId(), type: "wall", points: draftPoints, material: wallMaterial, thickness: wallThickness });
      setMessage("Muro criado.");
    } else if (tool === "shadow" && draftPoints.length >= 3) {
      addStructures({ id: newMapId(), type: "shadow", points: draftPoints, opacity: shadowOpacity, ...(shadowGmOnly ? { gm_only: true } : {}) });
      setMessage("Sombra criada.");
    } else if (tool === "house" && draftPoints.length >= 3) {
      addStructures(...houseStructures(draftPoints, wallMaterial, floorMaterial, wallThickness));
      setMessage("Casa criada com piso e muros.");
    } else if (draftPoints.length > 0) {
      setMessage(tool === "wall" ? "Um muro precisa de pelo menos dois pontos." : "A área precisa de pelo menos três pontos.");
      return;
    }
    setDraftPoints([]);
    setCursor(null);
  }

  function addPoint(point: Point) {
    if (draftPoints.length >= MAX_POINTS) { setMessage(`Cada traço aceita até ${MAX_POINTS} pontos.`); return; }
    const closing = (tool === "shadow" || tool === "house") && draftPoints.length >= 3 && distance(point, draftPoints[0]) <= SNAP_RADIUS;
    if (closing) { finishPolyline(); return; }
    const last = draftPoints[draftPoints.length - 1];
    if (last && distance(last, point) < 1) return;
    setDraftPoints((items) => [...items, point]);
  }

  function pointerDown(document: MapDocumentV2, event: CanvasPointer) {
    const point = event.point;
    switch (tool) {
      case "select": {
        const id = hitTest(document, point, kit);
        const chosen = (event.shift || multiSelectMode) && id ? [...new Set([...selectedIds, id])] : id && selectedIds.includes(id) ? selectedIds : id ? [id] : [];
        setSelectedIds(chosen); setSelectedId(id);
        drag.current = id ? { id, from: point, base: document, moved: false } : null;
        return;
      }
      case "wall": case "shadow": addPoint(snap(point, event.shift)); return;
      case "house":
        if (houseShape === "rect") { const start = snapGrid ? snapToGrid(point, document.grid.size) : point; setRect({ from: start, to: start }); }
        else addPoint(snap(point, event.shift));
        return;
      case "door": {
        const wall = nearestWall(document, point);
        if (!wall) { setMessage("Clique mais perto de um muro para colocar a porta."); return; }
        const door: MapStructure = { id: newMapId(), type: "door", wall_id: wall.id, at: Number(wall.at.toFixed(4)), width: 320, style: doorStyle, state: "closed" };
        addStructures(door);
        setSelectedId(door.id);
        setMessage("Porta encaixada no muro. Ajuste o estado no painel ao lado.");
        return;
      }
      case "prop": {
        const prop: MapStructure = { id: newMapId(), type: "prop", kind: propKind, x: Math.round(point[0]), y: Math.round(point[1]), rotation: 0, scale: 1 };
        addStructures(prop);
        setSelectedId(prop.id);
        return;
      }
      case "terrain": {
        const profile = worldProfileForSystem(document.system_key);
        const existingTerrain = document.terrain ?? generateWorldTerrain({ systemKey: profile.systemKey, seed: `${map.id.slice(0, 8)}` }, document.width, document.height);
        const biome = getBiomeOrDefault(profile, existingTerrain.biome);
        const { recipe } = effectiveTerrainRecipe(profile, biome, existingTerrain.intensity, existingTerrain.variation_value);
        const nextTerrain = applyTerrainBrush(existingTerrain, point, document.width, document.height, {
          mode: brushMode, radius: brushRadius, strength: brushStrength, textureId, angle: uvAngle, scale: uvScale, recipe,
        });
        const nextDoc = { ...document, terrain: nextTerrain };
        terrainStroke.current = { base: document, live: nextDoc };
        setBrushCursor(point);
        history.preview(nextDoc);
        return;
      }
      case "fog":
        setRect({ from: point, to: point });
        return;
      case "pin":
        setPinDraft({ isNew: true, pin: { id: newMapId(), kind: "character", label: "", x: Math.round(point[0]), y: Math.round(point[1]), gm_only: false, size: "medium" } });
        return;
      case "erase": {
        const id = hitTest(document, point, kit);
        if (id) { commit(removeElement(document, id)); setSelectedId(null); setMessage("Elemento removido."); }
        return;
      }
      default: return;
    }
  }

  function pointerMove(document: MapDocumentV2, event: CanvasPointer) {
    const point = event.point;
    if (tool === "terrain") {
      setBrushCursor(point);
      if (terrainStroke.current?.live.terrain) {
        const active = terrainStroke.current.live;
        const profile = worldProfileForSystem(active.system_key);
        const biome = getBiomeOrDefault(profile, active.terrain!.biome);
        const { recipe } = effectiveTerrainRecipe(profile, biome, active.terrain!.intensity, active.terrain!.variation_value);
        const nextTerrain = applyTerrainBrush(active.terrain!, point, active.width, active.height, {
          mode: brushMode, radius: brushRadius, strength: brushStrength, textureId, angle: uvAngle, scale: uvScale, recipe,
        });
        const nextDoc = { ...active, terrain: nextTerrain };
        terrainStroke.current.live = nextDoc;
        history.preview(nextDoc);
      }
      return;
    }
    if (drag.current) {
      const current = drag.current;
      const dx = Math.round(point[0] - current.from[0]);
      const dy = Math.round(point[1] - current.from[1]);
      if (!current.moved && Math.hypot(dx, dy) < 20) return;
      current.moved = true;
      history.preview(chosenMove(current.base, selectedIds, current.id, dx, dy, point));
      return;
    }
    if (rectRef.current) { setRect({ ...rectRef.current, to: snapGrid && tool !== "fog" ? snapToGrid(point, document.grid.size) : point }); return; }
    if (draftPoints.length) setCursor(snap(point, event.shift));
  }

  function pointerUp(document: MapDocumentV2, point: Point) {
    if (terrainStroke.current) {
      history.settle(terrainStroke.current.base);
      terrainStroke.current = null;
      return;
    }
    if (drag.current) {
      if (drag.current.moved) history.settle(drag.current.base);
      drag.current = null;
    }
    const finished = rectRef.current;
    if (!finished) return;
    setRect(null);
    if (tool === "fog") {
      addFogRegion(fogCellRect(finished.from, point, document.grid.size, document.width, document.height));
      return;
    }
    const end = snapGrid ? snapToGrid(point, document.grid.size) : point;
    if (Math.abs(end[0] - finished.from[0]) >= 150 && Math.abs(end[1] - finished.from[1]) >= 150) {
      addStructures(...houseStructures(rectanglePoints(finished.from, end), wallMaterial, floorMaterial, wallThickness));
      setMessage("Casa criada com piso e muros. Use a ferramenta Porta para abrir entradas.");
    }
  }

  function onPointer(event: CanvasPointer) {
    if (!document || previewPlayers) return;
    if (event.kind === "double") { if (tool === "wall" || tool === "shadow" || (tool === "house" && houseShape === "polygon")) finishPolyline(); return; }
    if (event.kind === "down") pointerDown(document, event);
    else if (event.kind === "move") pointerMove(document, event);
    else if (event.kind === "up") pointerUp(document, event.point);
  }

  function removeSelected(id: string) {
    if (!document) return;
    commit(removeElement(document, id));
    setSelectedId(null);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) history.redo(); else undo(); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); history.redo(); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c" && chosenIds().size && !previewPlayers) { event.preventDefault(); copyChosen(); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v" && clip && referencesReady && !previewPlayers) { event.preventDefault(); pasteCopied(); return; }
      if (event.key === "Enter" && draftPoints.length) { event.preventDefault(); finishPolyline(); return; }
      if (event.key === "Escape") { setDraftPoints([]); setCursor(null); setRect(null); setSelectedId(null); setPinDraft(null); return; }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId && document) {
        event.preventDefault();
        removeSelected(selectedId);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function changeTool(next: Tool) {
    setTool(next);
    setDraftPoints([]); setCursor(null); setRect(null); setBrushCursor(null); terrainStroke.current = null;
    if (next !== "select") { setSelectedId(null); setSelectedIds([]); }
    setMessage("");
  }

  function toggleMultiSelect() {
    setMultiSelectMode(!multiSelectMode);
    if (!multiSelectMode) setSelectedIds(selectedId ? [selectedId] : []);
  }

  function updateSelected(patch: Partial<MapStructure>) {
    if (!document || !selectedId) return;
    commit({ ...document, structures: document.structures.map((item) => item.id === selectedId ? { ...item, ...patch } as MapStructure : item) });
  }

  function moveSelectionBy(dx: number, dy: number) {
    if (!document || selectedIds.length === 0) return;
    commit(moveSelection(document, new Set(selectedIds), dx, dy));
  }

  function makeCorridor() {
    if (!document || selectedIds.length < 2) return;
    const first = findRoom(document, selectedIds[0]), second = findRoom(document, selectedIds[1]);
    if (!first || !second) { setMessage("Selecione duas salas pelo piso ou muro."); return; }
    const next = connectRooms(document, first, second, corridorWidth);
    if (next === document) { setMessage("Selecione duas salas diferentes."); return; }
    commit(next);
    setMessage("Corredor criado, com porta aberta em cada muro do caminho.");
  }

  const chosenIds = () => new Set(selectedIds.length ? selectedIds : selectedId ? [selectedId] : []);

  function applyPaste(result: PasteResult, done: string) {
    if (result.problem) { setMessage(result.problem); return; }
    if (!result.ids.length) { setMessage("Nada para colar neste mapa."); return; }
    commit(result.document); setSelectedIds(result.ids); setSelectedId(result.ids[0]);
    setMessage(result.unlinked ? `${done} ${result.unlinked} pin(s) perderam o vínculo, que esta campanha não lê.` : done);
  }

  function duplicateRooms() {
    if (!document || !chosenIds().size) return;
    applyPaste(duplicateSelection(document, chosenIds(), 300), "Conjunto duplicado.");
  }

  function copyChosen() {
    if (!document || !chosenIds().size) return;
    const next = copySelection(document, chosenIds(), map.id);
    writeMapClip(viewerId, next);
    setClip(next);
    setMessage(`Copiado: ${next.structures.length} estrutura(s) e ${next.pins.length} pin(s).`);
  }

  function pasteCopied() {
    if (!document || !clip) return;
    const allowed = { sheets: new Set(sheets.map((sheet) => sheet.id)), entities: new Set(entities.map((entity) => entity.id)) };
    applyPaste(pasteClip(document, clip, allowed, clip.mapId === map.id ? 300 : 0), "Colado.");
  }

  function submitPin(pin: MapPin) {
    if (!document || !pinDraft) return;
    const pins = pinDraft.isNew ? [...document.pins, pin] : document.pins.map((item) => item.id === pin.id ? pin : item);
    commit({ ...document, pins });
    setPinDraft(null);
    setSelectedId(pin.id);
    setMessage(pinDraft.isNew ? "Pin colocado no mapa." : "Pin atualizado.");
  }

  function updateFog(patch: Partial<MapFog>) {
    if (!document) return;
    commit({ ...document, fog: { ...(document.fog ?? EMPTY_FOG), ...patch } });
  }

  function targetLabel(): string {
    return fogTarget === "all" ? "todos os jogadores" : players.find((item) => item.id === fogTarget)?.label ?? "o jogador";
  }

  function addFogRegion(points: Point[]) {
    if (!document) return;
    const fog = document.fog ?? { ...EMPTY_FOG, enabled: true };
    if (fog.regions.length >= MAX_FOG_REGIONS) { setMessage(`A névoa aceita até ${MAX_FOG_REGIONS} regiões. Use "Limpar" ou regiões maiores.`); return; }
    commit({ ...document, fog: { ...fog, regions: [...fog.regions, fogRegion(fogMode, points, fogTarget)] } });
    setMessage(`${fogMode === "reveal" ? "Área revelada" : "Área coberta de névoa"} para ${targetLabel()}.${fog.enabled ? "" : " Ative a névoa para valer na mesa."}`);
  }

  function clearTargetRegions() {
    if (!document?.fog) return;
    updateFog({ regions: document.fog.regions.filter((region) => !regionTargets(region, fogTarget)) });
    setMessage("Regiões de névoa deste alvo removidas.");
  }

  function fillTarget(mode: "reveal" | "hide") {
    if (!document) return;
    const fog = document.fog ?? { ...EMPTY_FOG, enabled: true };
    // A whole-map region overrides everything before it for this target, so those can go.
    commit({ ...document, fog: { ...fog, regions: [...fog.regions.filter((item) => !regionTargets(item, fogTarget)), fogRegion(mode, wholeMap(document), fogTarget)] } });
    setMessage(mode === "reveal" ? "Mapa inteiro revelado para o alvo." : "Mapa inteiro coberto de névoa para o alvo.");
  }

  /** Rasteriza o SVG do palco no tamanho do VTT e entrega o arquivo montado por `build`. */
  async function exportFile(fallback: string, build: (image: Blob, document: MapDocumentV2, size: { width: number; height: number }) => Promise<{ filename: string; blob: Blob; done: string }>, format: RasterFormat = "png") {
    const svg = stageRef.current?.querySelector("svg");
    if (!svg || !document || exporting) return;
    setExporting(true);
    try {
      const size = vttImageSize(document);
      const image = await rasterizeMapSvg(svg, document.width, document.height, size.width, size.height, format);
      // Na prévia do jogador, os dados seguem a imagem: nada que só o Mestre vê sai no arquivo.
      const file = await build(image, preview?.shown ?? document, size);
      downloadBlob(file.filename, file.blob);
      setMessage(file.done);
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : fallback);
    } finally { setExporting(false); }
  }

  const exportPng = () => exportFile("Não foi possível exportar o PNG.", async (png) => ({ filename: `${mapFilePart(name)}.png`, blob: png, done: "PNG do mapa salvo." }));

  const exportWebp = () => exportFile("Não foi possível exportar o WebP.", async (webp) => ({ filename: `${mapFilePart(name)}.webp`, blob: webp, done: "WebP do mapa salvo." }), "webp");

  const exportPdf = () => exportFile("Não foi possível exportar o PDF.", async (jpeg, _current, size) => {
    const pdf = buildMapPdf({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), imageWidth: size.width, imageHeight: size.height, title: name.trim() || "Mapa" });
    return { filename: `${mapFilePart(name)}.pdf`, blob: new Blob([pdf], { type: "application/pdf" }), done: "PDF do mapa salvo." };
  }, "jpeg");

  const exportVtt = () => exportFile("Não foi possível exportar o Universal VTT.", async (png, current) => {
    const vtt = buildUniversalVtt(current, await blobToBase64(png));
    return {
      filename: `${mapFilePart(name)}.dd2vtt`,
      blob: new Blob([JSON.stringify(vtt)], { type: "application/json" }),
      done: `Universal VTT salvo: ${vtt.line_of_sight.length} trechos de muro e ${vtt.portals.length} portas.`,
    };
  });

  async function createEntity(kind: "npc" | "item", entityName: string): Promise<EntityOption> {
    const entity = await data.createEntity(campaignId, viewerId, kind, entityName);
    setEntities((items) => [...items, entity]);
    return entity;
  }

  // Lido depois da gravação: a pessoa pode ter continuado a desenhar enquanto o banco respondia.
  const live = useRef<unknown[]>([]);
  live.current = [document, name, shared, draftPoints, pinDraft];

  async function save() {
    if (!document || saving) return;
    if (conflict) { setMessage("O mapa mudou em outra sessão. Escolha antes de salvar."); return; }
    const sent = live.current;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 160) { setMessage("O nome do mapa deve ter entre 1 e 160 caracteres."); return; }
    const problem = validateMapDocument(document);
    if (problem) { setMessage(problem); return; }
    setSaving(true);
    try {
      const saved = await data.saveMap(base, { name: trimmed, document, system_key: document.system_key, shared_with_players: shared });
      if (!saved) {
        onStale?.();
        throw new Error("O mapa mudou em outra sessão. Nada foi gravado e o seu desenho continua aqui.");
      }
      if (live.current.every((value, index) => value === sent[index])) { adopt(saved); dropDraft(key); }
      else setBase(saved);
      setMessage(shared ? "Mapa salvo e visível para os jogadores." : "Mapa salvo.");
      onSaved(saved);
    } catch (problemError) {
      setMessage(problemError instanceof Error ? problemError.message : "Não foi possível salvar o mapa.");
    } finally { setSaving(false); }
  }

  function toggleContours() {
    if (!document?.terrain) return;
    commit({ ...document, terrain: { ...document.terrain, show_contours: !document.terrain.show_contours } });
  }

  function generateWorld(options: WorldGenerationOptions) {
    if (!document) return;
    const next = options.includeStarterStructures
      ? { ...generateWorldDocument(options), pins: document.pins, ...(document.fog ? { fog: document.fog } : {}) }
      : applyWorldToDocument(document, options);
    commit(next);
    setSelectedId(null);
    setSelectedIds([]);
    setMessage(options.includeStarterStructures ? "Mundo e estruturas iniciais gerados." : "Terreno atualizado mantendo salas e pins.");
  }

  const draft: CanvasDraft = rect ? { type: "rect", from: rect.from, to: rect.to }
    : tool === "terrain" && brushCursor ? { type: "brush", center: brushCursor, radius: brushRadius }
      : draftPoints.length ? { type: "polyline", points: draftPoints, cursor, closed: tool !== "wall" } : null;

  return {
    initialError: initial.error, document, kit, history, commit, undo, redo: history.redo, stageRef, message, draft,
    edited, conflict: describeConflict(), keepMine, loadTheirs,
    map: {
      name, setName,
      shared, setShared,
      saving, save, exporting, exportPng, exportWebp, exportPdf, exportVtt,
    },
    tool, changeTool, houseShape, setHouseShape, draftPoints, setDraftPoints, finishPolyline, onPointer,
    selection: {
      selectedId, setSelectedId, selectedIds, multiSelectMode, toggleMultiSelect, roomVertex, setRoomVertex, corridorWidth, setCorridorWidth,
      updateSelected, removeSelected, moveSelectionBy, makeCorridor, duplicateRooms,
      copyChosen, pasteCopied, chosenCount: chosenIds().size, clip: referencesReady ? clip : null,
    },
    options: {
      wallMaterial, setWallMaterial, wallThickness, setWallThickness, floorMaterial, setFloorMaterial, doorStyle, setDoorStyle,
      propKind, setPropKind, shadowOpacity, setShadowOpacity, shadowGmOnly, setShadowGmOnly,
    },
    fog: { mode: fogMode, setMode: setFogMode, target: fogTarget, setTarget: setFogTarget, update: updateFog, clearTarget: clearTargetRegions, fillTarget },
    terrain: {
      brushMode, setBrushMode, brushRadius, setBrushRadius, brushStrength, setBrushStrength,
      textureId, setTextureId, uvAngle, setUvAngle, uvScale, setUvScale,
      show3d, setShow3d, toggleContours, generateWorld,
    },
    view: { layers, setLayers, snapGrid, setSnapGrid, previewPlayers, setPreviewPlayers, previewViewer, setPreviewViewer, preview },
    pins: { pinDraft, setPinDraft, submitPin, createEntity, sheets, entities, portraitUrls, portraitPaths },
    players,
  };
}

export type MapEditorState = ReturnType<typeof useMapEditor>;
