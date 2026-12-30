import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { parseBackupText, type SheetBackup } from "@/lib/sheet-backup.ts";
import { importedSheetInput } from "@/lib/nexus/sheet-import";
import { useNexus } from "@/lib/nexus/store";
import { portraitOptional } from "@/lib/nexus/portraits";
import { deletePortrait, storePortrait } from "@/lib/nexus/portrait-store";
import { PortraitField, PortraitImage, useObjectUrl } from "./PortraitField";
import type { JsonValue } from "@/lib/mobile-sync/index.ts";
import { Btn } from "./ui";

type Entry = { key: string; doc: SheetBackup; optional: boolean; photo?: Blob };

function EntryRow({ entry, disabled, onPick, onRemove }: { entry: Entry; disabled: boolean; onPick: (photo: Blob) => void; onRemove: () => void }) {
  const url = useObjectUrl(entry.photo);
  return <li className="parchment-inset space-y-2 p-3">
    <PortraitField label={`Foto de ${entry.doc.name}${entry.optional ? " (opcional)" : ""}`} disabled={disabled} onPick={onPick}>
      <PortraitImage url={url} name={entry.doc.name} />
    </PortraitField>
    <Btn variant="outline" size="sm" disabled={disabled} onClick={onRemove}>Remover {entry.doc.name} da lista</Btn>
  </li>;
}

export function SheetImport({ onImported }: { onImported: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { create, remove, mode, list, accountId, campaignId, capabilities } = useNexus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const canRestore = capabilities?.entity_fields?.character_sheets?.includes("restore") ?? false;
  const prepare = (doc: SheetBackup) => importedSheetInput(doc, mode, list<Record<string, JsonValue>>("system_templates"), canRestore);
  // No modo conectado a ficha leva só o ID; sistema e versão vêm do modelo da campanha.
  const optionalPortrait = (doc: SheetBackup) => {
    const sheet = prepare(doc);
    const model = list<Record<string, JsonValue>>("system_templates").find((item) => item.id === sheet.template_id)?.data;
    return portraitOptional(model ? { system_key: (model.schema as Record<string, JsonValue>).system_key, template_version: model.version } : sheet);
  };
  const ready = entries.length > 0 && entries.every((entry) => entry.optional || entry.photo);

  const importDocs = async () => {
    // Validate every document and normalize before creating anything.
    const prepared = entries.map((entry) => ({ ...entry, sheet: prepare(entry.doc) }));
    const scope = { accountId, campaignId };
    const created: [string, string][] = [];
    const stored: string[] = [];
    try {
      let first = "";
      for (const { doc, sheet, photo } of prepared) {
        const sheetId = crypto.randomUUID();
        if (photo) { await storePortrait(scope, sheetId, photo); stored.push(sheetId); }
        const id = await create("character_sheets", JSON.parse(JSON.stringify(sheet)) as Record<string, JsonValue>, { id: sheetId, restore: true });
        created.push(["character_sheets", id]); first ||= id;
        for (const item of doc.inventory ?? []) {
          const itemId = await create("character_inventory", { ...item, sheet_id: id }, { dependsOnEntities: [["character_sheets", id]] });
          created.push(["character_inventory", itemId]);
        }
      }
      setEntries([]);
      toast.success(`${prepared.length} ficha(s) importada(s) neste aparelho.`);
      if (first) onImported(first);
    } catch (e) {
      for (const [type, id] of created.reverse()) await remove(type, id).catch(() => undefined);
      for (const id of stored) await deletePortrait(scope, id).catch(() => undefined);
      throw e;
    }
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await task(); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível importar."); }
    finally { setBusy(false); }
  };

  return <div>
    <Btn variant="outline" disabled={busy} onClick={() => input.current?.click()}><Upload className="size-4" aria-hidden />{busy ? "Importando…" : "Importar JSON"}</Btn>
    <input ref={input} type="file" accept="application/json,.json" className="sr-only" aria-label="Arquivo JSON de fichas" onChange={(event) => {
      const file = event.target.files?.[0]; event.target.value = "";
      if (!file) return;
      setEntries([]);
      void run(async () => {
        if (file.size > 50 * 1048576) throw new Error("O arquivo ultrapassa 50 MB.");
        setEntries(parseBackupText(await file.text()).map((doc) => ({ key: crypto.randomUUID(), doc, optional: optionalPortrait(doc) })));
      });
    }} />
    {entries.length > 0 && <section aria-label="Fichas a importar" className="mt-2 max-w-sm space-y-2">
      <p className="text-sm text-ink-muted">Escolha a foto de cada ficha antes de importar.</p>
      <ul className="space-y-2">{entries.map((entry) => <EntryRow key={entry.key} entry={entry} disabled={busy}
        onPick={(photo) => setEntries((current) => current.map((item) => item.key === entry.key ? { ...item, photo } : item))}
        onRemove={() => setEntries((current) => current.filter((item) => item.key !== entry.key))} />)}</ul>
      <div className="flex flex-wrap gap-2">
        <Btn disabled={busy || !ready} onClick={() => void run(importDocs)}>Importar {entries.length} ficha(s)</Btn>
        <Btn variant="outline" disabled={busy} onClick={() => { setEntries([]); setError(""); }}>Cancelar</Btn>
      </div>
    </section>}
    {error && <p role="alert" className="mt-2 max-w-sm text-sm text-destructive">{error}</p>}
  </div>;
}
