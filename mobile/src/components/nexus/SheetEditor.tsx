import { oneRingReminders } from "../../../../shared/one-ring/reminders.ts";
import { useState } from "react";
import { Download, Save } from "lucide-react";
import { toast } from "sonner";
import { computeFormulas, exportSheet, focusSheetError, prepareSheetValues, slug, starterById, templateFor, type InventoryData, type SheetData } from "@/lib/nexus/sheets";
import { downloadPdf } from "@/lib/download-json";
import { characterNameField, reconcileDependentValues } from "@/lib/sheet-creation.ts";
import type { FieldValue } from "@/lib/sheet-template.ts";
import { useNexus, type Entity } from "@/lib/nexus/store";
import { FieldInput } from "./FieldInput";
import { XP_FIELD } from "@/lib/game/table-rules";
import { InventoryEditor } from "./InventoryEditor";
import { CprShop } from "./CprShop";
import { SheetPortrait } from "./SheetPortrait";
import { useSheetPortrait } from "@/lib/nexus/portraits";
import { Btn, Panel } from "./ui";

export function SheetEditor({ sheet }: { sheet: Entity<SheetData> }) {
  const { update, list, mode } = useNexus();
  const portrait = useSheetPortrait(sheet.data);
  // Connected: XP only changes through increment_xp / advances on the server (Mesa tab).
  const xpLocked = mode === "connected";
  const template = templateFor(sheet.data);
  // Local sheets follow the newest starter; number fields it added later (Cyberpunk RED v2 cor_implantes) start at
  // the starter's value so formulas keep working.
  const [values, setValues] = useState(() => {
    const defaults = starterById(sheet.data.system_key)?.values ?? {};
    const filled: Record<string, FieldValue> = { ...sheet.data.values };
    for (const field of template.fields) {
      if (field.kind === "number" && filled[field.id] === undefined && typeof defaults[field.id] === "number") filled[field.id] = defaults[field.id] as number;
    }
    return filled;
  });
  const [name, setName] = useState(sheet.data.name);
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formulas = computeFormulas(template, values);
  const prepared = () => {
    const result = prepareSheetValues(template, values, name);
    setErrors(result.errors); focusSheetError("edit", result.errors);
    return Object.keys(result.errors).length ? null : result;
  };
  return <div className="space-y-4">
    <form onSubmit={async (event) => {
      event.preventDefault(); const result = prepared(); if (!result) return;
      setBusy(true);
      // XP only changes through increment_xp / advances on the server: always send the stored value.
      if (xpLocked) {
        if (XP_FIELD in sheet.data.values) result.values[XP_FIELD] = sheet.data.values[XP_FIELD]!;
        else delete result.values[XP_FIELD];
      }
      try {
        await update("character_sheets", sheet.id, [{ path: ["name"], value: result.name }, { path: ["values"], value: result.values }]);
        setValues(result.values); setName(result.name); toast.success("Ficha salva neste aparelho.");
      } catch(e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); }
      finally { setBusy(false); }
    }}>
      <Panel title={sheet.data.template_name} actions={<><Btn variant="outline" onClick={async () => {
        const result = prepared(); if (!result) return;
        try { await downloadPdf(`${slug(result.name)}.pdf`, exportSheet({ ...sheet.data, ...result }, list<InventoryData>("character_inventory").filter((i) => i.data.sheet_id === sheet.id).map((i) => i.data))); }
        catch(e) { toast.error(e instanceof Error ? e.message : "Exportação inválida."); }
      }}><Download className="size-4" aria-hidden />Exportar PDF</Btn><Btn type="submit" disabled={busy}><Save className="size-4" aria-hidden />{busy ? "Salvando…" : "Salvar ficha"}</Btn></>}>
        <SheetPortrait src={portrait} hasPortrait={Boolean(sheet.data.portrait_data === undefined ? sheet.data.portrait_path : sheet.data.portrait_data)} disabled={busy} onChange={async (data) => {
          await update("character_sheets", sheet.id, [{ path: ["portrait_data"], value: data }]);
          toast.success(data ? "Retrato salvo neste aparelho." : "Retrato removido neste aparelho.");
        }} />
        {removed.length > 0 && <p role="status" className="mb-3 text-sm text-ink">Escolhas incompatíveis removidas: {removed.join(", ")}. Revise.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {!characterNameField(template) && <label className="text-sm font-semibold text-ink">Nome da ficha<input id="edit-__name" className="field-input mt-1" value={name} maxLength={120} aria-invalid={!!errors.__name} onChange={(e) => setName(e.target.value)} />{errors.__name && <span className="text-destructive">{errors.__name}</span>}</label>}
          {template.fields.map((field) => <FieldInput key={field.id} template={template} field={field} values={values} formula={formulas[field.id]} error={errors[field.id]} idPrefix="edit"
            {...(xpLocked && field.id === XP_FIELD && field.kind === "number" ? { fixed: typeof sheet.data.values[XP_FIELD] === "number" ? sheet.data.values[XP_FIELD] as number : 0, fixedNote: "Muda só pela compra ou concessão de XP (aba Mesa)" } : {})}
            onChange={(id, value: FieldValue | undefined) => {
            const next = { ...values }; if (value === undefined) delete next[id]; else next[id] = value;
            const result = reconcileDependentValues(template, next);
            setRemoved(result.removedIds.filter((key) => values[key] !== undefined && result.values[key] === undefined));
            setValues(result.values); setErrors({});
          }} />)}
        </div>
      </Panel>
    </form>
    {sheet.data.system_key==="one-ring" && <Panel title="Lembretes de combate e Sombra"><ul>{oneRingReminders(values).map(note=><li key={note.id}>{note.text} (p. {note.page})</li>)}</ul></Panel>}
    <CprShop sheetId={sheet.id} onValues={(patch) => setValues((current) => ({ ...current, ...patch }))} />
    <InventoryEditor sheetId={sheet.id} />
  </div>;
}
