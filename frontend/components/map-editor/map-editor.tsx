"use client";

import { lazy, Suspense } from "react";

import type { MapDocumentV2 } from "../../lib/map-document";
import { MapCanvas } from "./map-canvas";
import { EMPTY_FOG, TOOLS } from "./editor-model";
import { supabaseMapData, type EditableMap, type MapEditorData } from "./map-editor-data";
import { publicStates } from "../../lib/map-pin-states";
import { useSheetStates } from "../../lib/use-sheet-states";
import { MapStatesList } from "./pin-states";
import { PinCreator } from "./pin-creator";
import { ClipboardCard, FogCard, LayersCard, MapSettingsCard, SelectedPinCard, SelectedStructureCard, ToolOptionsCard } from "./side-panels";
import { TerrainCard } from "./terrain-panel";
import { useMapEditor } from "./use-map-editor";
import styles from "./map-editor.module.css";

const Terrain3DPreview = lazy(() => import("./terrain-3d-preview").then((module) => ({ default: module.Terrain3DPreview })));

export { supabaseMapData, type EditableMap, type MapEditorData } from "./map-editor-data";

type Props = {
  campaignId: string;
  viewerId: string;
  map: EditableMap;
  onSaved: (map: EditableMap) => void;
  onDelete: () => void;
  /** A gravação encontrou outra versão: quem lista os mapas precisa reler. */
  onStale?: () => void;
  /** Presente quando o mapa foi apagado em outra sessão. */
  removed?: { onSaveCopy: (copy: { name: string; document: MapDocumentV2 }) => void; onDiscard: () => void };
  data?: MapEditorData;
  backgroundUrl?: string | null;
};

/** Master-only top-down editor. Players see the redacted copy via get_player_map. */
export function MapEditor({ campaignId, viewerId, map, onSaved, onDelete, onStale, removed, data = supabaseMapData, backgroundUrl = null }: Props) {
  const editor = useMapEditor({ campaignId, viewerId, map, onSaved, onStale, data });
  const { document, kit, history, tool, selection, view, pins, terrain } = editor;
  const loadStates = data.loadSheetStates;
  const hasSheetPins = document?.pins.some((pin) => pin.sheet_id) ?? false;
  const allStates = useSheetStates(loadStates && hasSheetPins ? () => loadStates(campaignId) : null, `${campaignId}:${map.id}`);
  const sheetStates = view.previewPlayers ? publicStates(allStates) : allStates;

  if (!document) return <p className={styles.error} role="alert">{editor.initialError || "Este mapa não pode ser aberto no editor."}</p>;

  const selected = selection.selectedId ? document.structures.find((item) => item.id === selection.selectedId) ?? null : null;
  const selectedPin = selection.selectedId ? document.pins.find((pin) => pin.id === selection.selectedId) ?? null : null;
  const fog = document.fog ?? EMPTY_FOG;
  const placedSheetIds = new Set(document.pins.flatMap((pin) => pin.sheet_id ? [pin.sheet_id] : []));
  const panelProps = { editor, document };
  const { conflict } = editor;
  const list = (items: string[]) => items.join(", ");

  return <div className={styles.editor}>
    <div className={styles.stageColumn}>
      {removed ? <section className={styles.conflict} aria-labelledby="map-removed"><div role="alert">
        <h3 id="map-removed">Este mapa foi apagado em outra sessão</h3>
        <p>O seu desenho não salvo continua nesta tela. Descartar apaga o desenho e não pode ser desfeito.</p>
        </div>
        <div className={styles.row}>
          <button type="button" className={`${styles.tool} ${styles.primary}`} onClick={() => removed.onSaveCopy({ name: editor.map.name, document })}>Salvar meu desenho como mapa novo</button>
          <button type="button" className={`${styles.tool} ${styles.danger}`} onClick={removed.onDiscard}>Descartar meu desenho</button>
        </div>
      </section> : conflict && <section className={styles.conflict} aria-labelledby="map-conflict"><div role="alert">
        <h3 id="map-conflict">O mapa mudou em outra sessão</h3>
        <p>{conflict.theirs.length ? `Na outra sessão: ${list(conflict.theirs)}.` : "A outra sessão gravou o mapa sem mudar o desenho."}</p>
        <p>{conflict.mine.length ? `Carregar o mapa novo apaga do seu desenho: ${list(conflict.mine)}. Isso não pode ser desfeito.` : "Carregar o mapa novo apaga os passos que você ainda pode refazer."}</p>
        <p>{conflict.overwritten.length ? `Continuar com o meu desenho: ao salvar, você desfaz da outra sessão: ${list(conflict.overwritten)}.` : "Continuar com o meu desenho não desfaz nada do que a outra sessão gravou."}{conflict.newBackground ? " A imagem de fundo nova continua no mapa." : ""}</p>
        </div>
        <div className={styles.row}>
          <button type="button" className={`${styles.tool} ${styles.primary}`} onClick={editor.keepMine}>Continuar com o meu desenho</button>
          <button type="button" className={`${styles.tool} ${styles.danger}`} onClick={editor.loadTheirs}>Carregar o mapa novo</button>
        </div>
      </section>}
      <div className={styles.toolbar} role="toolbar" aria-label="Ferramentas do mapa">
        <div className={styles.toolGroup}>{TOOLS.map((item) => <button key={item.id} type="button" className={styles.tool} aria-pressed={tool === item.id} disabled={view.previewPlayers} title={item.hint} onClick={() => editor.changeTool(item.id)}>{item.label}</button>)}</div>
        <div className={styles.toolGroup}>
          <button type="button" className={styles.tool} disabled={history.past.length === 0} onClick={editor.undo} title="Ctrl+Z">Desfazer</button>
          <button type="button" className={styles.tool} disabled={history.future.length === 0} onClick={editor.redo} title="Ctrl+Y">Refazer</button>
          {editor.draftPoints.length > 0 && <button type="button" className={styles.tool} onClick={editor.finishPolyline}>Concluir traço</button>}
          <button type="button" className={styles.tool} aria-pressed={selection.multiSelectMode} onClick={selection.toggleMultiSelect} title="Ative e toque nos elementos para formar um conjunto">Seleção múltipla</button>
          {document.terrain && <button type="button" className={styles.tool} aria-pressed={terrain.show3d} onClick={() => terrain.setShow3d(!terrain.show3d)}>Vista 3D</button>}
        </div>
      </div>
      <p className={styles.hint}>{view.previewPlayers ? "Prévia do que os jogadores veem: pins e sombras só do Mestre ficam ocultos, e a névoa e a linha de visão valem para o jogador escolhido." : TOOLS.find((item) => item.id === tool)?.hint ?? ""}</p>
      {terrain.show3d && document.terrain ? (
        <Suspense fallback={<p className={styles.hint}>Carregando prévia 3D…</p>}>
          <Terrain3DPreview document={view.preview?.shown ?? document} onClose={() => terrain.setShow3d(false)} />
        </Suspense>
      ) : (
        <div className={styles.stage} ref={editor.stageRef}>
          <MapCanvas document={view.preview?.shown ?? document} kit={kit} portraitUrls={pins.portraitUrls} portraitPaths={pins.portraitPaths} mode={view.previewPlayers ? "player" : "editor"}
            backgroundUrl={view.previewPlayers && (fog.enabled || fog.line_of_sight) ? null : backgroundUrl}
            selectedId={view.previewPlayers ? null : selection.selectedId} draft={editor.draft} layers={view.layers} label={`Mapa ${editor.map.name}, visto de cima`}
            onPointer={editor.onPointer} panMode={tool === "pan"} vision={view.preview?.vision ?? null}
            sheetStates={sheetStates} fogOutlines={!view.previewPlayers && (tool === "fog" || fog.enabled) ? fog.regions : null} />
        </div>
      )}
      <MapStatesList pins={(view.preview?.shown ?? document).pins} states={sheetStates} />
      {backgroundUrl && (fog.enabled || fog.line_of_sight) && <p className={styles.hint}>Com névoa ou linha de visão ligada, os jogadores não recebem a imagem de fundo.</p>}
      <p className={styles.status} role="status" aria-live="polite">{editor.message || (editor.edited ? "Alterações ainda não salvas." : "")}</p>
    </div>

    <aside className={styles.side}>
      <MapSettingsCard {...panelProps} onDelete={onDelete} blocked={Boolean(conflict || removed)} />
      {!pins.pinDraft && tool === "terrain" && <TerrainCard {...panelProps} />}
      {!pins.pinDraft && tool === "fog" && <FogCard {...panelProps} />}
      {pins.pinDraft && <PinCreator key={pins.pinDraft.pin.id} kit={kit} pin={pins.pinDraft.pin} isNew={pins.pinDraft.isNew} sheets={pins.sheets} entities={pins.entities}
        portraitUrls={pins.portraitUrls} placedSheetIds={placedSheetIds} onSubmit={pins.submitPin} onCancel={() => pins.setPinDraft(null)} onCreateEntity={pins.createEntity} />}
      {!pins.pinDraft && <ToolOptionsCard editor={editor} />}
      {!pins.pinDraft && selected && <SelectedStructureCard {...panelProps} selected={selected} />}
      {!pins.pinDraft && selectedPin && <SelectedPinCard editor={editor} pin={selectedPin} />}
      {!pins.pinDraft && !view.previewPlayers && <ClipboardCard editor={editor} />}
      <LayersCard {...panelProps} />
    </aside>
  </div>;
}
