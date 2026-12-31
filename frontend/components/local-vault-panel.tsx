"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";

import { convertAtlasText, type AtlasRecord } from "../lib/atlas-import";
import { AtlasImportReport } from "./atlas-import-report";
import { UniversalPreservedList, type PreservedRow } from "./universal-preserved-list";
import { fromUniversalText, isNexusSystem, readDocument, toUniversal, toUniversalVault, type UniversalDocument, type UniversalSystem } from "../lib/universal-sheet";
import { browserDb } from "../lib/data/browser";
import { listBackupItems } from "../lib/data/inventory";
import { listApprovedTemplates, listBackupSheets, restoreSheetBackup, updateSheetPortrait } from "../lib/data/sheets";
import { validatePortraitFile, type PortraitFraming } from "../lib/portraits";
import { PortraitCropper } from "./portrait-cropper";
import { removePortrait, uploadPortrait } from "../lib/portrait-upload";
import { printableSheetHtml } from "../lib/printable-sheet";
import { SheetSharePanel } from "./sheet-share-panel";
import { gzipText, readBackupFile } from "../lib/gzip";
import { downloadGzip } from "../lib/download";
import {
  createSheetBackup,
  createVaultBackup,
  mechanicallyEquivalentFields,
  MAX_VAULT_DOCUMENTS,
  parseBackupText,
  toBackupFields,
  validateBackup,
  type SheetBackup,
} from "../lib/sheet-backup";
import styles from "./local-vault-panel.module.css";
import { EMPTY_VAULT_METADATA, filterAndSortVault, parseTagsInput, validateNamedVaultFilters, validateVaultFilter, validateVaultMetadata, type NamedVaultFilter, type VaultMetadata, type VaultSort } from "../lib/vault-metadata";

type Props = {
  campaignId: string;
  viewerId: string;
  canEditSheets: boolean;
  canManageTemplates: boolean;
};

type StoredCopy = { id: string; createdAt: string; updatedAt: string; backup: SheetBackup; metadata?: VaultMetadata; origin?: UniversalSystem };
type RemoteTemplate = { id: string; name: string; version: number; schema: unknown };
type RemoteSheet = { id: string; name: string; template_id: string; values: unknown; effects: unknown; version?: number };
type RemoteInventory = {
  custom_values?: unknown;
  companion?: unknown;
  sheet_id: string; name: string; category: string; quantity: number; resource_cost: number;
  damage_bonus: number; damage_type?: string; protection: number; notes: string; acquired: boolean; equipped: boolean; sort_order: number;
};

/** O Um Anel v3 é o único modelo com retrato opcional. */
function portraitOptional(template: RemoteTemplate): boolean {
  const schema = template.schema as { system_key?: unknown; rules_profile_version?: unknown } | null;
  return schema?.system_key === "one-ring" && schema.rules_profile_version === 3;
}

function vaultKey(viewerId: string): string {
  return `rpg-nexus:vault:v1:${encodeURIComponent(viewerId)}`;
}
function preservedKey(viewerId: string): string { return `rpg-nexus:vault-universal:v1:${encodeURIComponent(viewerId)}`; }
function fileName(name: string): string { return `${name.replace(/[^\p{L}\p{N}_-]+/gu, "-")}.universal.json`; }

function preservedRow(document: unknown, id: string = crypto.randomUUID()): PreservedRow {
  const result = readDocument(document);
  return result.kind === "preserved"
    ? { id, document: result.document, reason: result.reason, warnings: result.warnings }
    // Guardada por uma versão que não lia o bloco; o arquivo continua o mesmo.
    : { id, document: document as UniversalDocument, reason: "Exporte e importe de novo para abrir como ficha.", warnings: [] };
}

/** Sistema e perfil de regras que o backup v1 não guarda. */
function storedSystem(value: unknown): UniversalSystem | undefined {
  if (value === undefined) return undefined;
  const row = value as { id?: unknown; rulesProfileVersion?: unknown } | null;
  if (!row || typeof row.id !== "string" || !isNexusSystem(row.id) || (row.rulesProfileVersion !== undefined && !Number.isSafeInteger(row.rulesProfileVersion))) throw new Error("O cofre local contém metadados inválidos.");
  return { id: row.id, ...(row.rulesProfileVersion === undefined ? {} : { rulesProfileVersion: row.rulesProfileVersion as number }) };
}

function templateSystem(template: RemoteTemplate): UniversalSystem | undefined {
  const schema = template.schema as { system_key?: unknown; rules_profile_version?: unknown } | null;
  if (typeof schema?.system_key !== "string" || !isNexusSystem(schema.system_key)) return undefined;
  return { id: schema.system_key, ...(Number.isSafeInteger(schema.rules_profile_version) ? { rulesProfileVersion: schema.rules_profile_version as number } : {}) };
}

function filtersKey(viewerId: string): string { return `rpg-nexus:vault-filters:v1:${encodeURIComponent(viewerId)}`; }

function downloadJson(name: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function makeRemoteBackup(sheet: RemoteSheet, template: RemoteTemplate, inventory: RemoteInventory[]): SheetBackup {
  const rawTemplate = template.schema as { fields?: unknown } | null;
  const fields = Array.isArray(rawTemplate?.fields)
    ? rawTemplate.fields.map((field) => field && typeof field === "object" ? toBackupFields([field])[0] : field)
    : rawTemplate?.fields;
  const effects = Array.isArray(sheet.effects) ? sheet.effects.map((effect) => {
    if (!effect || typeof effect !== "object") return effect;
    const row = effect as Record<string, unknown>;
    return {
      id: row.id, label: row.label, delta: row.delta, enabled: row.enabled ?? true,
      applies_to_tags: row.applies_to_tags ?? [], exempt_tags: row.exempt_tags ?? [],
      remaining_scenes: row.remaining_scenes ?? null, source_note: row.source_note ?? null,
    };
  }) : sheet.effects;
  return createSheetBackup({
    name: sheet.name,
    template: { name: template.name, version: template.version, fields },
    values: sheet.values,
    effects,
    inventory: inventory.map((item) => ({
      name: item.name, category: item.category, quantity: item.quantity,
      resource_cost: item.resource_cost, damage_bonus: item.damage_bonus, damage_type: item.damage_type ?? "superficial",
      protection: item.protection, notes: item.notes, acquired: item.acquired,
      equipped: item.equipped, sort_order: item.sort_order, ...(item.custom_values===undefined?{}:{custom_values:item.custom_values}), ...(item.companion?{companion:item.companion}:{}),
    })),
  });
}

/** Retrato do Atlas (data URL já validado pelo adaptador) como arquivo para o envio na restauração. */
function portraitFile(dataUrl: string): File {
  const [head, body] = dataUrl.split(",");
  const type = head.slice(5, head.indexOf(";"));
  return new File([Uint8Array.from(atob(body), (char) => char.charCodeAt(0))], `retrato-atlas.${type.split("/")[1]}`, { type });
}

function makeStoredCopy(backup: SheetBackup, name = backup.name): StoredCopy {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    backup: validateBackup({ ...backup, name }),
    metadata: { ...EMPTY_VAULT_METADATA },
  };
}

export function LocalVaultPanel({ campaignId, viewerId, canEditSheets, canManageTemplates }: Props) {
  const [copies, setCopies] = useState<StoredCopy[]>([]);
  const [templates, setTemplates] = useState<RemoteTemplate[]>([]);
  const [sheets, setSheets] = useState<RemoteSheet[]>([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<VaultSort>("updated");
  const [levelFilter, setLevelFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [savedFilters, setSavedFilters] = useState<NamedVaultFilter[]>([]);
  const [filtersReady, setFiltersReady] = useState(false);
  const [filterName, setFilterName] = useState("");
  const [metadataDrafts, setMetadataDrafts] = useState<Record<string, VaultMetadata>>({});
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [importText, setImportText] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [atlasSource, setAtlasSource] = useState("");
  // Fotos escolhidas por cópia; só existem em memória e não entram no cofre nem no backup.
  const [photos, setPhotos] = useState<Record<string, { file: File; framing?: PortraitFraming }>>({});
  const [framingCopy, setFramingCopy] = useState<{ copyId: string; file: File; framing?: PortraitFraming } | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const mayCopy = canEditSheets || canManageTemplates;
  const key = vaultKey(viewerId);
  const copiesRef=useRef(copies);copiesRef.current=copies;
  const [preserved, setPreserved] = useState<PreservedRow[]>([]);
  const preservedRef=useRef(preserved);preservedRef.current=preserved;
  const total = copies.length + preserved.length;
  const liveContext=useRef({key,campaignId});liveContext.current={key,campaignId};

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setMetadataDrafts({});
    setTagDrafts({});
    setRenameDrafts({});
    setPhotos({});
    setFramingCopy(null);
    setSharing(null);
    setAtlasSource("");
    setCopies([]);
    copiesRef.current=[];
    setPreserved([]);
    preservedRef.current=[];
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        if (new TextEncoder().encode(raw).byteLength > MAX_VAULT_DOCUMENTS * 1_048_576) throw new Error("O cofre local excede o limite de 50 MB.");
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length > MAX_VAULT_DOCUMENTS) throw new Error("O cofre local está inválido ou excede 50 fichas.");
        const recovered = parsed.map((item): StoredCopy => {
          if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("O cofre local contém um registro inválido.");
          const row = item as Record<string, unknown>;
          if (typeof row.id !== "string" || typeof row.createdAt !== "string" || typeof row.updatedAt !== "string") throw new Error("O cofre local contém metadados inválidos.");
          return { id: row.id, createdAt: row.createdAt, updatedAt: row.updatedAt, backup: validateBackup(row.backup), metadata: row.metadata === undefined ? { ...EMPTY_VAULT_METADATA } : validateVaultMetadata(row.metadata), ...(row.origin === undefined ? {} : { origin: storedSystem(row.origin) }) };
        });
        if (active) { setCopies(recovered);copiesRef.current=recovered; }
      }
      const rawPreserved = window.localStorage.getItem(preservedKey(viewerId));
      if (rawPreserved) {
        const parsed: unknown = JSON.parse(rawPreserved);
        if (!Array.isArray(parsed) || parsed.length > MAX_VAULT_DOCUMENTS) throw new Error("A lista de fichas guardadas está inválida.");
        const recovered = parsed.map((item) => {
          const row = item as { id?: unknown; document?: unknown } | null;
          if (!row || typeof row.id !== "string") throw new Error("A lista de fichas guardadas está inválida.");
          return preservedRow(row.document, row.id);
        });
        if (active) { setPreserved(recovered);preservedRef.current=recovered; }
      }
      if (active) setNotice("");
      if (active) setLoaded(true);
    } catch (error) {
      if (active) setNotice(`Não foi possível ler o cofre local: ${error instanceof Error ? error.message : "acesso ao armazenamento recusado"}`);
    }
    return () => { active = false; };
  }, [key, viewerId]);

  const namedFiltersKey = filtersKey(viewerId);
  useEffect(() => {
    let active = true;
    setFiltersReady(false);
    setSavedFilters([]);
    try {
      const raw = window.localStorage.getItem(namedFiltersKey);
      if (raw) {
        if (new TextEncoder().encode(raw).byteLength > 256_000) throw new Error("O arquivo de filtros excede o limite local.");
        const parsed = validateNamedVaultFilters(JSON.parse(raw));
        if (active) setSavedFilters(parsed);
      }
      if (active) setFiltersReady(true);
    } catch (error) { if (active) setNotice(`N\u00e3o foi poss\u00edvel ler filtros salvos: ${error instanceof Error ? error.message : "dados inv\u00e1lidos"}`); }
    return () => { active = false; };
  }, [namedFiltersKey]);

  useEffect(() => {
    let active = true;
    setTemplates([]);
    setSheets([]);
    async function loadRemote() {
      setBusy(true);
      try {
        const db = browserDb();
        const [templateResult, sheetResult] = await Promise.all([
          listApprovedTemplates(db, campaignId),
          listBackupSheets(db, campaignId),
        ]);
        if (templateResult.error || sheetResult.error) throw new Error("O Supabase recusou a leitura conforme as permissões da campanha.");
        if (!active) return;
        setTemplates((templateResult.data ?? []) as RemoteTemplate[]);
        setSheets((sheetResult.data ?? []) as RemoteSheet[]);
      } catch (error) {
        if (active) { setTemplates([]); setSheets([]); setNotice(error instanceof Error ? error.message : "Falha ao carregar dados remotos."); }
      } finally {
        if (active) setBusy(false);
      }
    }
    void loadRemote();
    return () => { active = false; };
  }, [campaignId, viewerId]);

  function commit(next: StoredCopy[], successMessage: string, nextPreserved = preservedRef.current) {
    if (!loaded) {
      setNotice("Aguarde a leitura do cofre local antes de alterá-lo.");
      return false;
    }
    if (next.length + nextPreserved.length > MAX_VAULT_DOCUMENTS) {
      setNotice("O cofre aceita até 50 fichas.");
      return false;
    }
    try {
      // As duas listas são gravadas juntas: se a segunda falhar, a primeira volta.
      const previous = window.localStorage.getItem(preservedKey(viewerId));
      if (nextPreserved !== preservedRef.current) window.localStorage.setItem(preservedKey(viewerId), JSON.stringify(nextPreserved.map(({ id, document }) => ({ id, document }))));
      try { window.localStorage.setItem(key, JSON.stringify(next)); }
      catch (error) {
        if (previous === null) window.localStorage.removeItem(preservedKey(viewerId));
        else window.localStorage.setItem(preservedKey(viewerId), previous);
        throw error;
      }
      copiesRef.current=next;
      setCopies(next);
      preservedRef.current=nextPreserved;
      setPreserved(nextPreserved);
      setNotice(successMessage);
      return true;
    } catch (error) {
      setNotice(error instanceof DOMException && error.name === "QuotaExceededError"
        ? "O armazenamento local está sem espaço. Nenhuma alteração foi salva."
        : "O navegador recusou o acesso ao armazenamento. Nenhuma alteração foi salva.");
      return false;
    }
  }

  async function copyRemote(sheet: RemoteSheet) {
    const requestedKey=key;
    const template = templates.find((item) => item.id === sheet.template_id);
    if (!template) { setNotice("O modelo aprovado desta ficha não está disponível nesta campanha."); return; }
    try {
      const inventoryResult = await listBackupItems(browserDb(), sheet.id, campaignId);
      if(liveContext.current.key!==requestedKey||liveContext.current.campaignId!==campaignId)return;
      if (inventoryResult.error) throw new Error("Não foi possível ler o equipamento conforme as permissões da campanha.");
      const backup = makeRemoteBackup(sheet, template, (inventoryResult.data ?? []) as RemoteInventory[]);
      const row = { ...makeStoredCopy(backup), origin: templateSystem(template) };
      commit([...copiesRef.current, row], `Cópia local de “${row.backup.name}” salva.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "A ficha não pôde ser copiada.");
    }
  }

  function renameCopy(row: StoredCopy) {
    const name = (renameDrafts[row.id] ?? row.backup.name).trim();
    if (!name || name.length > 120) { setNotice("O nome deve ter entre 1 e 120 caracteres."); return; }
    const next = copiesRef.current.map((item) => item.id === row.id ? { ...item, updatedAt: new Date().toISOString(), backup: validateBackup({ ...item.backup, name }) } : item);
    if (commit(next, "Cópia renomeada no cofre local.")) setRenameDrafts((current) => { const copy = { ...current }; delete copy[row.id]; return copy; });
  }

  function duplicateCopy(row: StoredCopy) {
    const duplicate = makeStoredCopy(row.backup, `${row.backup.name.slice(0,112)} (cópia)`);
    duplicate.metadata = validateVaultMetadata(row.metadata ?? EMPTY_VAULT_METADATA);
    duplicate.origin = row.origin;
    commit([...copiesRef.current, duplicate], "Cópia duplicada no cofre local.");
  }

  function saveMetadata(row: StoredCopy) {
    try {
      const draft = metadataDrafts[row.id] ?? row.metadata ?? EMPTY_VAULT_METADATA;
      const metadata = validateVaultMetadata({ ...draft, tags: tagDrafts[row.id] === undefined ? draft.tags : parseTagsInput(tagDrafts[row.id]) });
      const next = copiesRef.current.map((item) => item.id === row.id ? { ...item, metadata, updatedAt: new Date().toISOString() } : item);
      if (!commit(next, "Metadados guardados neste navegador.")) return;
      // Sem rascunho, os campos voltam a ler a cópia gravada. Um rascunho antigo traria as tags anteriores.
      const drop = <T,>(current: Record<string, T>) => { const rest = { ...current }; delete rest[row.id]; return rest; };
      setMetadataDrafts(drop);
      setTagDrafts(drop);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Metadados inválidos."); }
  }

  function saveNamedFilter() {
    if (!filtersReady) { setNotice("Filtros salvos indispon\u00edveis enquanto os dados locais s\u00e3o lidos ou est\u00e3o inv\u00e1lidos."); return; }
    const name = filterName.trim();
    if (!name || name.length > 48) { setNotice("O nome do filtro deve ter entre 1 e 48 caracteres."); return; }
    if (savedFilters.length >= 20) { setNotice("O limite de filtros salvos por conta é 20."); return; }
    const next = [...savedFilters, { id: crypto.randomUUID(), name, query, level: levelFilter, tag: tagFilter, sort }];
    try { window.localStorage.setItem(namedFiltersKey, JSON.stringify(next)); setSavedFilters(next); setFilterName(""); setNotice("Filtro salvo nesta conta e neste navegador."); }
    catch { setNotice("O navegador recusou o armazenamento do filtro."); }
  }

  function deleteNamedFilter(id: string) {
    if (!filtersReady) return;
    const next = savedFilters.filter((filter) => filter.id !== id);
    try { window.localStorage.setItem(namedFiltersKey, JSON.stringify(next)); setSavedFilters(next); setNotice("Filtro salvo removido."); }
    catch { setNotice("O navegador recusou a remoção do filtro."); }
  }

  function compatibleTemplate(backup:SheetBackup){
    return templates.find(template=>{
      const schema=template.schema as {fields?:unknown}|null;
      if(!Array.isArray(schema?.fields))return false;
      return mechanicallyEquivalentFields(schema.fields, backup.template.fields);
    });
  }

  function choosePhoto(copyId: string, file: File | undefined) {
    if (!file) return;
    const problem = validatePortraitFile(file);
    if (problem) { setNotice(problem); return; }
    setFramingCopy({ copyId, file });
    setNotice("Ajuste o enquadramento e confirme. A foto só é enviada ao restaurar a cópia.");
  }

  async function restoreRemote(row:StoredCopy){
    if(!mayCopy||busy)return;
    const requestedKey=key;
    const current=()=>liveContext.current.key===requestedKey&&liveContext.current.campaignId===campaignId;
    const photo=photos[row.id];
    setBusy(true);
    let uploaded:string|null=null;
    try{
      const backup=validateBackup(row.backup);
      const template=compatibleTemplate(backup);
      if(!template)throw new Error("A campanha precisa ter um modelo aprovado com os mesmos campos antes de restaurar esta cópia.");
      if(!photo&&!portraitOptional(template))throw new Error("Escolha a foto do personagem antes de restaurar esta cópia.");
      if(photo)uploaded=await uploadPortrait(campaignId,viewerId,photo.file,photo.framing);
      if(!current()){if(uploaded)await removePortrait(uploaded);return;}
      const {data,error}=await restoreSheetBackup(browserDb(),campaignId,template.id,backup);
      if(error||!data){
        if(uploaded)await removePortrait(uploaded);
        uploaded=null;
        throw new Error("A restauração foi recusada. Confira o modelo, as permissões e a migration de restauração.");
      }
      const sheet=(Array.isArray(data)?data[0]:data)as RemoteSheet;
      // A ficha já existe: daqui em diante, uma falha não pode parecer uma restauração recusada.
      let linked=true;
      if(uploaded){
        try{
          const result=await updateSheetPortrait(browserDb(),{id:sheet.id,campaignId,version:sheet.version??1},uploaded);
          linked=!result.error&&Boolean(result.data);
        }catch{linked=false;}
        // O banco recusa apagar se a ficha afinal ficou apontando para a foto.
        if(!linked)await removePortrait(uploaded);
      }
      if(!current())return;
      setSheets(list=>[...list,sheet]);
      setPhotos(list=>{const next={...list};delete next[row.id];return next;});
      setNotice(linked
        ?"Nova ficha restaurada na campanha, com efeitos e inventário. Selecione-a na barra da sessão para editar."
        :`A ficha “${sheet.name}” foi criada na campanha, mas ficou sem foto. Não restaure de novo: abra a ficha no editor e envie a foto.`);
    }catch(error){if(current())setNotice(error instanceof Error?error.message:"Falha ao restaurar a ficha.");}
    finally{if(current())setBusy(false);}
  }

  function importAtlas(records: AtlasRecord[]) {
    if (copiesRef.current.length + preservedRef.current.length + records.length > MAX_VAULT_DOCUMENTS) { setNotice("O cofre não tem espaço para todas as fichas do arquivo. Nada foi importado."); return; }
    try {
      const chosen: Record<string, { file: File }> = {};
      const rows = records.map((record) => {
        const row = { ...makeStoredCopy(record.backup!), metadata: record.metadata };
        // O adaptador só devolve retrato que passa em validatePortraitFile.
        if (record.portrait) chosen[row.id] = { file: portraitFile(record.portrait) };
        return row;
      });
      if (commit([...copiesRef.current, ...rows], `${rows.length} ficha(s) do Atlas importada(s) para o cofre local.`)) {
        setPhotos((current) => ({ ...current, ...chosen }));
        setAtlasSource("");
        setImportText("");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "O arquivo do Atlas não pôde ser importado.");
    }
  }

  function importCopies() {
    try {
      // Arquivo do Atlas: primeiro o relatório; só o botão dele grava no cofre.
      if (convertAtlasText(importText)) {
        setAtlasSource(importText);
        setNotice("Arquivo do RPG Atlas reconhecido. Confira o relatório antes de importar.");
        return;
      }
      const universal = fromUniversalText(importText);
      if (universal) {
        const rows: StoredCopy[] = [];
        const kept: PreservedRow[] = [];
        for (const result of universal) {
          if (result.kind === "sheet") rows.push({ ...makeStoredCopy(result.backup), origin: result.system });
          else kept.push({ id: crypto.randomUUID(), document: result.document, reason: result.reason, warnings: result.warnings });
        }
        const warnings = kept.flatMap((row) => row.warnings.map((warning) => `${row.document.name}: ${warning}`));
        const message = [
          `Formato universal: ${rows.length} ficha(s) aberta(s) e ${kept.length} guardada(s) sem alteração, só neste cofre local.`,
          ...warnings,
        ].join(" ");
        if (commit([...copiesRef.current, ...rows], message, [...preservedRef.current, ...kept])) setImportText("");
        return;
      }
      const backups = parseBackupText(importText);
      if (backups.length === 0) throw new Error("O arquivo não contém fichas.");
      if (total + backups.length > MAX_VAULT_DOCUMENTS) throw new Error("A importação ultrapassa o limite de 50 fichas.");
      const imported = backups.map((backup) => makeStoredCopy(backup));
      if (commit([...copies, ...imported], `${imported.length} ficha(s) importada(s) apenas para este cofre local.`)) setImportText("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "A importação foi recusada.");
    }
  }

  async function readImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    // O limite vale para os bytes descomprimidos e é conferido durante a leitura.
    try { setImportText(await readBackupFile(file)); setAtlasSource(""); setNotice("Arquivo carregado. Revise e importe para o cofre local."); }
    catch (error) { setImportText(""); setNotice(error instanceof Error ? error.message : "Não foi possível ler o arquivo selecionado."); }
  }

  async function downloadCompressed(name: string, build: () => unknown) {
    try { downloadGzip(name, await gzipText(JSON.stringify(build()))); setNotice("Arquivo compactado preparado para baixar."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Falha ao preparar o arquivo."); }
  }

  function openPrintable({ backup, origin }: StoredCopy) {
    const url = URL.createObjectURL(new Blob([printableSheetHtml(backup, origin)], { type: "text/html;charset=utf-8" }));
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setNotice("Solicitei a abertura da versão de impressão em uma nova aba. Use a opção Imprimir do navegador e escolha salvar como PDF; se a aba não aparecer, confira o bloqueio de pop-ups.");
  }

  const visibleCopies = useMemo(() => filterAndSortVault(copies.map((row) => ({ ...row, name: row.backup.name, system: row.backup.template.name, concept: row.metadata?.concept ?? "", tags: row.metadata?.tags ?? [], level: row.metadata?.level ?? null })), { query, level: levelFilter, tag: tagFilter, sort }), [copies, query, levelFilter, tagFilter, sort]);

  function applySavedFilter(filter: NamedVaultFilter) {
    try {
      const checked = validateVaultFilter(filter);
      setQuery(checked.query); setLevelFilter(checked.level); setTagFilter(checked.tag); setSort(checked.sort);
      setNotice(`Filtro \u201c${filter.name}\u201d aplicado.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Filtro salvo inv\u00e1lido."); }
  }

  return <section className={styles.panel} aria-labelledby="local-vault-title">
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>DADOS DESTE NAVEGADOR</p><h2 id="local-vault-title">Cofre local de fichas</h2>
        <p>As cópias ficam isoladas pela conta atual. Nível, conceito, tags e filtros ficam somente neste navegador e não são exportados no backup JSON v1. Restaurar uma cópia na campanha cria uma nova ficha usando um modelo aprovado com os mesmos campos.</p></div>
      <span className={styles.count}>{total}/{MAX_VAULT_DOCUMENTS}</span>
    </header>
    <p className={styles.notice} role="status" aria-live="polite">{notice || (!loaded ? "Lendo cofre local…" : busy ? "Consultando fichas permitidas nesta campanha…" : "")}</p>

    <section className={styles.remote} aria-labelledby="remote-vault-title">
      <div className={styles.sectionHeading}><h3 id="remote-vault-title">Fichas visíveis nesta campanha</h3><span>Templates aprovados pela campanha</span></div>
      {sheets.length === 0 ? <p className={styles.muted}>{busy ? "Carregando…" : "Nenhuma ficha visível pelas permissões atuais."}</p> : <ul className={styles.remoteList}>
        {sheets.map((sheet) => <li key={sheet.id}><span><strong>{sheet.name}</strong><small>{templates.find((item) => item.id === sheet.template_id)?.name ?? "Modelo não disponível"}</small></span>
          <button type="button" disabled={!mayCopy || !loaded || total >= MAX_VAULT_DOCUMENTS} onClick={() => copyRemote(sheet)}>Copiar para cofre local</button>
          <button type="button" aria-expanded={sharing === sheet.id} onClick={() => setSharing((current) => current === sheet.id ? null : sheet.id)}>Link de leitura</button>
          {sharing === sheet.id ? <SheetSharePanel sheetId={sheet.id} sheetName={sheet.name} onClose={() => setSharing(null)} /> : null}</li>)}
      </ul>}
    </section>

    <section className={styles.local} aria-labelledby="local-copies-title">
      <div className={styles.sectionHeading}><h3 id="local-copies-title">Minhas cópias</h3><label>Buscar<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome, modelo, conceito ou tag" maxLength={120} disabled={busy} /></label>
        <label>Nível<select disabled={busy} value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}><option value="">Todos</option>{Array.from({ length: 100 }, (_, index) => <option key={index + 1} value={String(index + 1)}>{index + 1}</option>)}</select></label>
        <label>Tag<input disabled={busy} value={tagFilter} maxLength={32} onChange={(event) => setTagFilter(event.target.value)} placeholder="Filtrar tag" /></label>
        <label>Ordenar<select disabled={busy} value={sort} onChange={(event) => setSort(event.target.value as VaultSort)}><option value="updated">Atualização</option><option value="created">Criação</option><option value="name">Nome</option><option value="system">Sistema/modelo</option></select></label>
        <label>Nome do filtro<input disabled={busy || !filtersReady} value={filterName} maxLength={48} onChange={(event) => setFilterName(event.target.value)} placeholder="Salvar filtro atual" /></label><button type="button" disabled={busy || !filtersReady || savedFilters.length >= 20} onClick={saveNamedFilter}>Salvar filtro</button>
        {savedFilters.map((filter) => <span key={filter.id}><button type="button" disabled={busy || !filtersReady} onClick={() => applySavedFilter(filter)}>{filter.name}</button><button type="button" disabled={!filtersReady} aria-label={`Excluir filtro ${filter.name}`} onClick={() => deleteNamedFilter(filter.id)}>Excluir</button></span>)}</div>
      {visibleCopies.length === 0 ? <p className={styles.muted}>{copies.length === 0 ? "O cofre ainda não tem cópias." : "Nenhuma cópia corresponde aos filtros."}</p> : <ul className={styles.copyList}>{visibleCopies.map((row) => <li key={row.id}>
        <div className={styles.copyTitle}><strong>{row.backup.name}</strong><small>{row.backup.template.name} · atualizado {new Date(row.updatedAt).toLocaleString("pt-BR")}</small></div>
        <label className={styles.rename}>Renomear<input disabled={busy} value={renameDrafts[row.id] ?? row.backup.name} maxLength={120} onChange={(event) => setRenameDrafts((current) => ({ ...current, [row.id]: event.target.value }))} /></label>
        <fieldset className={styles.metadata} disabled={busy || !loaded}>
          <legend>Metadados locais, fora do backup JSON v1</legend>
          <label>Nível opcional<input type="number" min={1} max={100} value={(metadataDrafts[row.id] ?? row.metadata ?? EMPTY_VAULT_METADATA).level ?? ""} onChange={(event) => setMetadataDrafts((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? row.metadata ?? EMPTY_VAULT_METADATA), level: event.target.value ? Number(event.target.value) : null } }))} /></label>
          <label>Conceito<textarea maxLength={500} value={(metadataDrafts[row.id] ?? row.metadata ?? EMPTY_VAULT_METADATA).concept} onChange={(event) => setMetadataDrafts((current) => ({ ...current, [row.id]: { ...(current[row.id] ?? row.metadata ?? EMPTY_VAULT_METADATA), concept: event.target.value } }))} /></label>
          <label>Tags, separadas por vírgula<input maxLength={700} value={tagDrafts[row.id] ?? (metadataDrafts[row.id] ?? row.metadata ?? EMPTY_VAULT_METADATA).tags.join(", ")} onChange={(event) => setTagDrafts((current) => ({ ...current, [row.id]: event.target.value }))} /></label>
          <button type="button" disabled={busy} onClick={() => saveMetadata(row)}>Salvar metadados</button>
        </fieldset>
        {mayCopy && compatibleTemplate(row.backup) ? <><label className={styles.rename}>
          {portraitOptional(compatibleTemplate(row.backup)!) ? "Foto para restaurar (opcional)" : "Foto para restaurar (obrigatória)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { choosePhoto(row.id, event.target.files?.[0]); event.target.value = ""; }} />
          <small>{photos[row.id] ? `Foto escolhida: ${photos[row.id].file.name}` : "Nenhuma foto escolhida."}</small>
        </label>
          {photos[row.id] && framingCopy?.copyId !== row.id ? <button type="button" disabled={busy} onClick={() => setFramingCopy({ copyId: row.id, ...photos[row.id] })}>Ajustar enquadramento</button> : null}
          {framingCopy?.copyId === row.id ? <PortraitCropper file={framingCopy.file} initial={framingCopy.framing} busy={busy}
            onConfirm={(framing) => { setPhotos((current) => ({ ...current, [row.id]: { file: framingCopy.file, framing } })); setFramingCopy(null); setNotice("Foto escolhida. Ela será enviada ao restaurar a cópia."); }}
            onCancel={() => { setFramingCopy(null); setNotice("Enquadramento cancelado."); }} /> : null}</> : null}
        <div className={styles.actions}><button type="button" disabled={busy || !loaded} onClick={() => renameCopy(row)}>Salvar nome</button><button type="button" onClick={() => duplicateCopy(row)} disabled={busy || !loaded || total >= MAX_VAULT_DOCUMENTS}>Duplicar</button>
          <button type="button" disabled={busy} onClick={() => downloadJson(`${row.backup.name.replace(/[^\p{L}\p{N}_-]+/gu, "-")}.json`, row.backup)}>Exportar JSON</button><button type="button" disabled={busy} onClick={() => void downloadCompressed(`${row.backup.name.replace(/[^\p{L}\p{N}_-]+/gu, "-")}.json.gz`, () => row.backup)}>Exportar .json.gz</button><button type="button" disabled={busy} onClick={() => {
            try { downloadJson(fileName(row.backup.name), toUniversal(row.backup, row.origin)); setNotice("Arquivo no formato universal preparado para baixar."); }
            catch (error) { setNotice(error instanceof Error ? error.message : "Falha ao preparar o arquivo."); }
          }}>Exportar formato universal</button><button type="button" disabled={busy} onClick={() => openPrintable(row)}>Abrir versão de impressão / salvar PDF</button>
          <button type="button" disabled={busy||!mayCopy||!compatibleTemplate(row.backup)||(!photos[row.id]&&!portraitOptional(compatibleTemplate(row.backup)!))} onClick={()=>void restoreRemote(row)}>Restaurar cópia na campanha</button>
          <button type="button" className={styles.danger} disabled={busy || !loaded} onClick={() => commit(copies.filter((item) => item.id !== row.id), "Cópia removida apenas do cofre local.")}>Excluir</button></div>
      </li>)}</ul>}
    </section>

    <UniversalPreservedList rows={preserved} busy={busy || !loaded}
      onExport={(document) => downloadJson(fileName(document.name), document)}
      onDelete={(id) => commit(copiesRef.current, "Ficha guardada removida apenas do cofre local.", preservedRef.current.filter((row) => row.id !== id))} />

    <section className={styles.portability} aria-labelledby="vault-transfer-title">
      <h3 id="vault-transfer-title">Portabilidade JSON</h3>
      <div className={styles.actions}><button type="button" disabled={copies.length === 0} onClick={() => {
        try { downloadJson("rpg-nexus-cofre.json", createVaultBackup(copies.map((row) => row.backup))); setNotice("Backup completo do cofre preparado para baixar."); }
        catch (error) { setNotice(error instanceof Error ? error.message : "Falha ao preparar o backup."); }
      }}>Exportar cofre completo</button><button type="button" disabled={copies.length === 0} onClick={() => void downloadCompressed("rpg-nexus-cofre.json.gz", () => createVaultBackup(copies.map((row) => row.backup)))}>Exportar cofre completo (.json.gz)</button><button type="button" disabled={total === 0} onClick={() => {
        try { downloadJson("rpg-nexus-cofre.universal.json", toUniversalVault([...copies.map((row) => toUniversal(row.backup, row.origin)), ...preserved.map((row) => row.document)])); setNotice("Cofre no formato universal preparado para baixar."); }
        catch (error) { setNotice(error instanceof Error ? error.message : "Falha ao preparar o arquivo."); }
      }}>Exportar cofre no formato universal</button></div>
      <label className={styles.fileInput}>Selecionar arquivo JSON<input disabled={busy} type="file" accept="application/json,application/gzip,.json,.gz" onChange={(event) => void readImportFile(event)} /></label>
      <label className={styles.importLabel}>Ou cole o conteúdo JSON<textarea disabled={busy} value={importText} onChange={(event) => { setImportText(event.target.value); setAtlasSource(""); }} rows={6} maxLength={50 * 1_048_576} placeholder="Backup de uma ficha ou do cofre completo" /></label>
      <div className={styles.actions}><button type="button" onClick={importCopies} disabled={busy || !loaded || !importText.trim() || total >= MAX_VAULT_DOCUMENTS}>Validar e importar para cofre local</button></div>
      {atlasSource && <AtlasImportReport key={atlasSource} source={atlasSource} busy={busy || !loaded} onImport={importAtlas} onCancel={() => { setAtlasSource(""); setNotice("Importação do Atlas cancelada. Nada foi salvo."); }} />}
      <p className={styles.muted}>Aceita backups do RPG Nexus, arquivos no formato universal e arquivos JSON do RPG Atlas (Vampiro V5, Caçador e O Um Anel). O arquivo selecionado pode estar em .json.gz.</p>
      <p className={styles.muted}>O arquivo individual aceita até 1 MB. O backup completo aceita até 50 fichas e 50 MB. Expressões de fórmula e rolagem são texto, nunca executado durante a importação.</p>
    </section>
  </section>;
}
