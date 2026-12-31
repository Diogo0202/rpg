"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { campaignFilter, useTableChannel } from "../lib/realtime/hooks";
import { browserDb } from "../lib/data/browser";
import * as mapRepo from "../lib/data/maps";
import { parseMapDocument, type MapDocumentV2 } from "../lib/map-document";
import { distance } from "../lib/map-geometry";
import { kitForSystem } from "../lib/map-kits";
import { PORTRAIT_SMALL_SIZE } from "../lib/portraits";
import { redactForViewer, viewerMasks } from "../lib/map-visibility";
import { MapCanvas, PIN_RADIUS, type CanvasPointer } from "./map-editor/map-canvas";
import { loadTableStates } from "./map-editor/map-editor-data";
import { MapStatesList } from "./map-editor/pin-states";
import { useSheetStates } from "../lib/use-sheet-states";
import { usePortraitUrls } from "./portrait-picker";
import { useImageUrls } from "../lib/campaign-images";
import { MapInteractionsPanel } from "./map-interactions-panel";
import { webMapRpc } from "../lib/map-interactions-rpc";
import styles from "./saved-maps-panel.module.css";
import editorStyles from "./map-editor/map-editor.module.css";

type SharedMap = { id: string; name: string; version: number; system_key: string | null; updated_at: string };
type LoadedMap = { id: string; name: string; version: number; system_key: string | null; document: MapDocumentV2; backgroundPath: string | null };

/**
 * Players read maps only through get_player_map (GM-only pins, shadows and
 * notes are stripped in the database) and may drag the pin of their own sheet.
 */
export function PlayerMapView({ campaignId, viewerId }: { campaignId: string; viewerId: string }) {
  const uid = useId();
  const [maps, setMaps] = useState<SharedMap[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<LoadedMap | null>(null);
  const [ownSheetIds, setOwnSheetIds] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const dragging = useRef<{ pinId: string; moved: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    const db = browserDb();
    void Promise.all([
      mapRepo.listPlayerMaps(db, campaignId),
      mapRepo.listOwnSheetIds(db, campaignId, viewerId),
    ]).then(([mapResult, sheetResult]) => {
      if (!active) return;
      if (mapResult.error) { setMessage("Não foi possível listar os mapas compartilhados."); return; }
      const rows = (mapResult.data ?? []) as SharedMap[];
      setMaps(rows);
      setSelectedId((current) => rows.some((item) => item.id === current) ? current : rows[0]?.id ?? null);
      setOwnSheetIds(new Set((sheetResult.data ?? []).map((row) => row.id as string)));
    });
    return () => { active = false; };
  }, [campaignId, viewerId, revision]);

  // Realtime carries only an invalidation marker; the content is re-read through the RPC.
  useTableChannel({
    topic: `player-maps-${campaignId}`,
    listeners: [{ table: "map_notifications", filter: campaignFilter(campaignId) }],
    onChange: () => { if (!dragging.current) setRevision((value) => value + 1); },
  });

  useEffect(() => {
    let active = true;
    if (!selectedId) { setLoaded(null); return; }
    void mapRepo.getPlayerMap(browserDb(), selectedId).then(({ data, error }) => {
      if (!active) return;
      if (error || !data) { setLoaded(null); setMessage("Este mapa não está mais compartilhado."); return; }
      const row = data as { id: string; name: string; version: number; system_key: string | null; document: unknown; background_path?: string | null };
      const parsed = parseMapDocument(row.document, row.system_key);
      if (!parsed.document) { setMessage(parsed.error); return; }
      setLoaded({ id: row.id, name: row.name, version: row.version, system_key: row.system_key, document: parsed.document, backgroundPath: row.background_path ?? null });
    });
    return () => { active = false; };
  }, [selectedId, revision]);

  const movable = useMemo(() => new Set((loaded?.document.pins ?? []).filter((pin) => pin.kind === "character" && pin.sheet_id && ownSheetIds.has(pin.sheet_id)).map((pin) => pin.id)), [loaded, ownSheetIds]);
  // The database already removed what is under fog (and out of sight); here the
  // same rules run again on the redacted copy so dragging the own pin updates
  // the visible area live, and the canvas masks fog and shadowed space.
  const view = useMemo(() => {
    if (!loaded) return null;
    const viewer = { userId: viewerId, ownSheetIds };
    const document = redactForViewer(loaded.document, viewer);
    return { document, vision: viewerMasks(document, viewer) };
  }, [loaded, viewerId, ownSheetIds]);
  const backgroundUrls = useImageUrls([loaded?.backgroundPath ?? null]);
  const portraitUrls = usePortraitUrls((loaded?.document.pins ?? []).map((pin) => pin.portrait_path), PORTRAIT_SMALL_SIZE);

  const hasSheetPins = loaded?.document.pins.some((pin) => pin.sheet_id) ?? false;
  const sheetStates = useSheetStates(hasSheetPins ? () => loadTableStates(campaignId) : null, `${campaignId}:${loaded?.id ?? ""}`);

  function onPointer(event: CanvasPointer) {
    if (!loaded) return;
    if (event.kind === "down") {
      const pin = [...loaded.document.pins].reverse().find((item) => movable.has(item.id) && distance(event.point, [item.x, item.y]) <= PIN_RADIUS[item.size ?? "medium"] + 40);
      dragging.current = pin ? { pinId: pin.id, moved: false } : null;
      return;
    }
    if (event.kind === "move" && dragging.current) {
      const pinId = dragging.current.pinId;
      dragging.current.moved = true;
      const [x, y] = event.point.map(Math.round);
      setLoaded({ ...loaded, document: { ...loaded.document, pins: loaded.document.pins.map((pin) => pin.id === pinId ? { ...pin, x, y } : pin) } });
      return;
    }
    if (event.kind === "up" && dragging.current) {
      const { pinId, moved } = dragging.current;
      dragging.current = null;
      if (!moved) return;
      const pin = loaded.document.pins.find((item) => item.id === pinId);
      if (!pin) return;
      void mapRepo.moveOwnPin(browserDb(), { mapId: loaded.id, pinId, x: pin.x, y: pin.y }).then(({ error }) => {
        setMessage(error ? "Não foi possível mover o pin; o mapa foi recarregado." : "Posição do seu personagem salva.");
        setRevision((value) => value + 1);
      });
    }
  }

  const titleId = `${uid}-title`;
  return <section className={styles.panel} aria-labelledby={titleId}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>MAPA DA MESA</p><h2 id={titleId}>Mapas compartilhados</h2>
        <p className={styles.intro}>O narrador desenha o mapa. Você pode arrastar o pin do seu personagem.</p></div>
      {maps.length > 0 && <label className={styles.mapSelectLabel} htmlFor={`${uid}-select`}>Mapa
        <select id={`${uid}-select`} value={selectedId ?? ""} onChange={(event) => setSelectedId(event.target.value)}>
          {maps.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
    </header>
    <p className={styles.message} role="status" aria-live="polite">{message}</p>
    {maps.length === 0 ? <p className={styles.empty}>O narrador ainda não compartilhou nenhum mapa.</p>
      : loaded && view ? <div className={editorStyles.stage}>
        <MapCanvas document={view.document} kit={kitForSystem(loaded.system_key ?? loaded.document.system_key)} portraitUrls={portraitUrls}
          backgroundUrl={loaded.backgroundPath ? backgroundUrls[loaded.backgroundPath] ?? null : null}
          mode="player" movablePinIds={movable} label={`Mapa ${loaded.name}, visto de cima`} onPointer={onPointer} vision={view.vision} sheetStates={sheetStates} />
        <MapStatesList pins={view.document.pins} states={sheetStates} />
      </div> : <p className={styles.empty}>Carregando mapa…</p>}
    {loaded && view && <MapInteractionsPanel key={`${campaignId}/${viewerId}/${loaded.id}`} mapId={loaded.id} campaignId={campaignId}
      viewerId={viewerId} canManage={false} document={view.document} rpc={webMapRpc}
      sheets={loaded.document.pins.filter((pin) => pin.kind === "character" && pin.sheet_id && ownSheetIds.has(pin.sheet_id)).map((pin) => ({ id: pin.sheet_id!, name: pin.label }))}
      onChanged={() => setRevision((value) => value + 1)} />}
  </section>;
}
