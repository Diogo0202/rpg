"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { browserDb } from "../lib/data/browser";
import * as mapRepo from "../lib/data/maps";
import { listApprovedTemplateSchemas } from "../lib/data/sheets";
import { listEntityIds } from "../lib/data/world";
import { listMemberIds } from "../lib/data/campaign";
import { downloadText } from "../lib/download";
import { createEmptyDocument, parseMapDocument, type MapDocumentV2 } from "../lib/map-document";
import { useImageUrls } from "../lib/campaign-images";
import { listImagePaths } from "../lib/data/images";
import { webMapRpc } from "../lib/map-interactions-rpc";
import { MAX_IMPORT_BYTES, prepareMapImport } from "../lib/map-transfer";
import { generateWorldDocument, worldProfileForSystem, WORLD_SYSTEM_OPTIONS } from "../lib/map-world";
import { MapInteractionsPanel } from "./map-interactions-panel";
import { draftedMaps, draftKey, dropDraft, readDraft } from "./map-editor/draft-store";
import { MapEditor, type EditableMap } from "./map-editor/map-editor";
import { campaignFilter, useTableChannel } from "../lib/realtime/hooks";
import styles from "./saved-maps-panel.module.css";

const SYSTEM_OPTIONS: Array<{ id: string; label: string }> = [...WORLD_SYSTEM_OPTIONS, { id: "shadowlords", label: "Shadowlords (medieval)" }];

function mapFilePart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "mapa";
}

/** The master's map library: create, open in the top-down editor, export and delete. */
export function SavedMapsPanel({ campaignId, viewerId, canManage }: { campaignId: string; viewerId: string; canManage: boolean }) {
  const uid = useId();
  const campaignRef = useRef(campaignId);
  campaignRef.current = campaignId;
  const [maps, setMaps] = useState<EditableMap[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [newName, setNewName] = useState("");
  const [newSystem, setNewSystem] = useState("vampire-v5");
  const [newBiome, setNewBiome] = useState("");
  const [revision, setRevision] = useState(0);
  const loadedCampaign = useRef<string | null>(null);
  /** Linhas que sumiram do banco e ainda têm desenho guardado nesta aba. */
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(new Set());
  const reload = () => setRevision((value) => value + 1);

  // Só um aviso de mudança trafega aqui; o conteúdo é relido pela tabela.
  useTableChannel({
    topic: canManage ? `master-maps-${campaignId}` : null,
    listeners: [{ table: "map_notifications", filter: campaignFilter(campaignId) }],
    onChange: reload,
  });

  useEffect(() => {
    let active = true;
    // Reler não desmonta o editor: a tela de carregamento é só da primeira vez.
    if (loadedCampaign.current !== campaignId) { setLoading(true); setMessage(""); }
    if (!canManage) { setMaps([]); setLoading(false); return; }
    const db = browserDb();
    void Promise.all([
      mapRepo.listMaps(db, campaignId),
      listApprovedTemplateSchemas(db, campaignId),
    ]).then(([mapResult, templateResult]) => {
      if (!active) return;
      if (mapResult.error) { setMessage("Não foi possível carregar os mapas salvos desta campanha."); setLoading(false); return; }
      const fresh = (mapResult.data ?? []) as EditableMap[];
      const gone = draftedMaps(viewerId, campaignId).filter((draft) => !fresh.some((item) => item.id === draft.id));
      const rows = [...fresh, ...gone];
      loadedCampaign.current = campaignId;
      setRemovedIds(new Set(gone.map((item) => item.id)));
      setMaps(rows);
      setSelectedId((current) => rows.some((item) => item.id === current) ? current : rows[0]?.id ?? null);
      const systemKey = (templateResult.data ?? []).map((row) => (row.schema as { system_key?: string } | null)?.system_key)
        .find((key) => SYSTEM_OPTIONS.some((option) => option.id === key));
      if (systemKey) setNewSystem(systemKey);
      setLoading(false);
    });
    return () => { active = false; };
  }, [campaignId, viewerId, canManage, revision]);

  async function createMap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name || name.length > 160) { setMessage("Dê ao mapa um nome de até 160 caracteres."); return; }
    setBusy(true);
    const requestCampaign = campaignId;
    try {
      const document = newBiome
        ? generateWorldDocument({
            systemKey: newSystem,
            biomeId: newBiome,
            seed: String(crypto.getRandomValues(new Uint32Array(1))[0]),
            includeStarterStructures: true,
          })
        : createEmptyDocument(newSystem);
      const { data, error } = await mapRepo.createMap(browserDb(), { campaignId, name, createdBy: viewerId, systemKey: newSystem, document });
      if (campaignRef.current !== requestCampaign) return;
      if (error || !data) throw error ?? new Error("insert failed");
      setMaps((items) => [data as EditableMap, ...items]);
      setSelectedId((data as EditableMap).id);
      setNewName("");
      setMessage(newBiome ? "Mundo gerado com terreno e estruturas iniciais." : "Mapa criado. Desenhe muros, casas e coloque pins.");
    } catch {
      if (campaignRef.current === requestCampaign) setMessage("Não foi possível criar o mapa.");
    } finally { setBusy(false); }
  }

  function forget(mapId: string) {
    dropDraft(draftKey(viewerId, campaignId, mapId));
    setMaps((items) => items.filter((item) => item.id !== mapId));
    setSelectedId(null);
  }

  async function saveCopy(mapId: string, copy: { name: string; document: MapDocumentV2 }) {
    setBusy(true);
    try {
      const { data, error } = await mapRepo.createMap(browserDb(), { campaignId, name: copy.name, createdBy: viewerId, systemKey: copy.document.system_key, document: copy.document });
      if (error || !data) throw error ?? new Error("insert failed");
      forget(mapId);
      setMaps((items) => [data as EditableMap, ...items]);
      setSelectedId((data as EditableMap).id);
      setMessage("Desenho salvo como mapa novo.");
    } catch {
      setMessage("Não foi possível salvar o desenho como mapa novo. Ele continua nesta tela.");
    } finally { setBusy(false); }
  }

  async function deleteMap(map: EditableMap) {
    const unsaved = readDraft(draftKey(viewerId, campaignId, map.id)) ? " O desenho não salvo também se perde." : "";
    if (!window.confirm(`Excluir o mapa ${map.name}? Esta ação não pode ser desfeita.${unsaved}`)) return;
    setBusy(true);
    try {
      const { data, error } = await mapRepo.deleteMap(browserDb(), map, campaignId);
      if (error || !data) throw error ?? new Error("stale map");
      forget(map.id);
      setMessage("Mapa excluído.");
    } catch {
      setMessage("Não foi possível excluir. O mapa pode ter sido alterado em outra sessão; atualize a lista.");
    } finally { setBusy(false); }
  }

  async function importJson(file: File) {
    if (file.size > MAX_IMPORT_BYTES) { setMessage("O arquivo passa de 5 MB."); return; }
    setBusy(true);
    const requestCampaign = campaignId;
    try {
      const db = browserDb();
      const [text, sheetResult, entityResult, memberResult] = await Promise.all([
        file.text(),
        mapRepo.listSheetOwners(db, campaignId),
        listEntityIds(db, campaignId),
        listMemberIds(db, campaignId),
      ]);
      if (sheetResult.error || entityResult.error) throw new Error("Não foi possível conferir fichas e entidades da campanha.");
      const sheets = (sheetResult.data ?? []) as { id: string; owner_id: string }[];
      const prepared = prepareMapImport(text, file.name.replace(/\.json$/i, ""), {
        sheetIds: new Set(sheets.map((row) => row.id)),
        entityIds: new Set((entityResult.data ?? []).map((row) => row.id as string)),
        playerIds: new Set([...sheets.map((row) => row.owner_id), ...((memberResult.data ?? []) as { user_id: string }[]).map((row) => row.user_id)]),
      });
      if (!prepared.ok) throw new Error(prepared.error);
      const { data, error } = await mapRepo.createMap(db, { campaignId, name: prepared.name, createdBy: viewerId, systemKey: prepared.system_key, document: prepared.document });
      if (campaignRef.current !== requestCampaign) return;
      if (error || !data) throw new Error("O banco recusou o mapa importado. Confira estruturas, pins e névoa.");
      setMaps((items) => [data as EditableMap, ...items]);
      setSelectedId((data as EditableMap).id);
      setMessage(["Mapa importado.", ...prepared.warnings].join(" "));
    } catch (problem) {
      if (campaignRef.current === requestCampaign) setMessage(problem instanceof Error ? problem.message : "Não foi possível importar o mapa.");
    } finally { setBusy(false); }
  }

  function exportJson(map: EditableMap) {
    try {
      downloadText(`${mapFilePart(map.name)}.json`, JSON.stringify({ name: map.name, system_key: map.system_key, document: map.document }, null, 2));
      setMessage("JSON do mapa salvo.");
    } catch { setMessage("Não foi possível exportar o JSON do mapa."); }
  }

  const selected = maps.find((item) => item.id === selectedId) ?? null;
  const [backgroundPath, setBackgroundPath] = useState<string | null>(null);
  const backgroundId = selected?.background_image_id ?? null;
  useEffect(() => {
    let active = true;
    setBackgroundPath(null);
    if (!backgroundId) return;
    void listImagePaths(browserDb(), campaignId, backgroundId).then(({ data }) => { if (active) setBackgroundPath(data?.storage_path ?? null); });
    return () => { active = false; };
  }, [campaignId, backgroundId]);
  const backgroundUrls = useImageUrls([backgroundPath]);
  const titleId = `${uid}-title`;
  return <section className={styles.panel} aria-labelledby={titleId} aria-busy={loading || busy}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>CARTOGRAFIA DA CAMPANHA</p><h2 id={titleId}>Mapas</h2>
        <p className={styles.intro}>Mapas vistos de cima: muros, casas, portas, sombras, objetos e pins com as fotos das fichas. O tema segue o sistema: medieval no Um Anel, cidade moderna no Vampiro e no Caçador.</p></div>
      {canManage && <button type="button" className={styles.secondaryButton} disabled={loading || busy} onClick={reload}>Atualizar</button>}
    </header>
    <p className={styles.message} role="status" aria-live="polite">{message}</p>

    {!canManage ? <p className={styles.empty}>O editor de mapas é do narrador desta campanha.</p> : loading ? <p className={styles.empty}>Carregando mapas…</p> : <>
      <div className={styles.toolbar}>
        {maps.length > 0 && <label className={styles.mapSelectLabel} htmlFor={`${uid}-select`}>Mapa
          <select id={`${uid}-select`} value={selectedId ?? ""} onChange={(event) => setSelectedId(event.target.value)}>
            {maps.map((item) => <option key={item.id} value={item.id}>{item.name}{item.shared_with_players ? " · compartilhado" : ""}</option>)}
          </select></label>}
        {selected && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => exportJson(selected)}>Exportar JSON</button>}
        <label className={styles.secondaryButton} htmlFor={`${uid}-import`}>Importar JSON
          <input id={`${uid}-import`} type="file" accept="application/json,.json" disabled={busy} hidden
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importJson(file); }} />
        </label>
      </div>
      <form className={styles.toolbar} onSubmit={createMap} aria-label="Novo mapa">
        <label htmlFor={`${uid}-new-name`}>Novo mapa<input id={`${uid}-new-name`} value={newName} maxLength={160} placeholder="Ex.: Taverna do Pônei" onChange={(event) => setNewName(event.target.value)} /></label>
        <label htmlFor={`${uid}-new-system`}>Sistema<select id={`${uid}-new-system`} value={newSystem} onChange={(event) => { setNewSystem(event.target.value); setNewBiome(""); }}>
          {SYSTEM_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select></label>
        <label htmlFor={`${uid}-new-biome`}>Bioma inicial<select id={`${uid}-new-biome`} value={newBiome} onChange={(event) => setNewBiome(event.target.value)}>
          <option value="">Mapa vazio</option>
          {worldProfileForSystem(newSystem).biomes.map((biome) => <option key={biome.id} value={biome.id}>{biome.label}</option>)}
        </select></label>
        <button type="submit" className={styles.primaryButton} disabled={busy || !newName.trim()}>Criar mapa</button>
      </form>
      {selected ? <MapEditor key={selected.id} campaignId={campaignId} viewerId={viewerId} map={selected}
        backgroundUrl={backgroundPath ? backgroundUrls[backgroundPath] ?? null : null}
        onSaved={(saved) => setMaps((items) => items.map((item) => item.id === saved.id ? saved : item))}
        onStale={reload}
        removed={removedIds.has(selected.id) ? { onSaveCopy: (copy) => void saveCopy(selected.id, copy), onDiscard: () => forget(selected.id) } : undefined}
        onDelete={() => void deleteMap(selected)} />
        : <p className={styles.empty}>Nenhum mapa ainda. Crie um acima ou use o gerador procedural na aba Geração.</p>}
      {selected && !removedIds.has(selected.id) && (() => {
        const parsed = parseMapDocument(selected.document, selected.system_key);
        return parsed.document ? <MapInteractionsPanel key={`${campaignId}/${viewerId}/${selected.id}`} mapId={selected.id} campaignId={campaignId}
          viewerId={viewerId} canManage document={parsed.document} rpc={webMapRpc} sheets={[]} onChanged={reload} /> : null;
      })()}
    </>}
  </section>;
}
