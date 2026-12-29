import { oneRingReminders } from "../../../../shared/one-ring/reminders.ts";
import { useState } from "react";
import { Download, Save } from "lucide-react";
import { toast } from "sonner";
import { computeFormulas, downloadJson, exportSheet, focusSheetError, prepareSheetValues, slug, templateFor, type InventoryData, type SheetData } from "@/lib/nexus/sheets";
import { characterNameField, reconcileDependentValues } from "../../../../shared/rules/sheet-creation.ts";
import { mmAdvanceProblem } from "../../../../shared/rules/mm-advance.ts";
import { MM_SYSTEM_KEY } from "../../../../shared/rules/mm-types.ts";
import type { FieldValue } from "../../../../shared/rules/sheet-template.ts";
import { useNexus, type Entity } from "@/lib/nexus/store";
import { FieldInput } from "./FieldInput";
import { XP_FIELD } from "@/lib/game/table-rules";
import { InventoryEditor } from "./InventoryEditor";
import { SystemCredit } from "./SystemCredit";
import { sheetStatesOf, StateFxList, StateFxPortrait } from "./StateFx";
import { Btn, Panel } from "./ui";

export function SheetEditor({ sheet }: { sheet: Entity<SheetData> }) {
  const { update, list, mode } = useNexus();
  // Connected: XP only changes through increment_xp / advances on the server (Mesa tab).
  const xpLocked = mode === "connected";
  const template = templateFor(sheet.data);
  const [values, setValues] = useState({ ...sheet.data.values });
  const [name, setName] = useState(sheet.data.name);
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formulas = computeFormulas(template, values);
  // Saved data, not the draft: the block must not move the form while the person edits it.
  const states = sheetStatesOf(sheet.data);
  const prepared = () => {
    const result = prepareSheetValues(template, values, name);
    setErrors(result.errors); focusSheetError("edit", result.errors);
    return Object.keys(result.errors).length ? null : result;
  };
  return <div className="space-y-4">
    {states.length > 0 && <div className="parchment flex items-center gap-3 p-3">
      <StateFxPortrait states={states} size={96}><span aria-hidden="true" className="grid size-[52px] place-items-center rounded-full bg-secondary text-xl font-semibold text-secondary-foreground">{sheet.data.name.trim().charAt(0).toUpperCase()}</span></StateFxPortrait>
      <StateFxList states={states} label="Estados do personagem" />
    </div>}
    <form onSubmit={async (event) => {
      event.preventDefault(); const result = prepared(); if (!result) return;
      setBusy(true);
      // XP only changes through increment_xp / advances on the server: always send the stored value.
      if (xpLocked) {
        if (XP_FIELD in sheet.data.values) result.values[XP_FIELD] = sheet.data.values[XP_FIELD]!;
        else delete result.values[XP_FIELD];
      }
      try {
        const refusal = template.system_key === MM_SYSTEM_KEY ? mmAdvanceProblem(template, sheet.data.values, result.values) : null;
        if (refusal) throw new Error(refusal);
        await update("character_sheets", sheet.id, [{ path: ["name"], value: result.name }, { path: ["values"], value: result.values }]);
        setValues(result.values); setName(result.name); toast.success("Ficha salva neste aparelho.");
      } catch(e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); }
      finally { setBusy(false); }
    }}>
      <Panel title={sheet.data.template_name} actions={<><Btn variant="outline" onClick={() => {
        const result = prepared(); if (!result) return;
        try { downloadJson(`${slug(result.name)}.json`, exportSheet({ ...sheet.data, ...result }, list<InventoryData>("character_inventory").filter((i) => i.data.sheet_id === sheet.id).map((i) => i.data))); }
        catch(e) { toast.error(e instanceof Error ? e.message : "Exportação inválida."); }
      }}><Download className="size-4" aria-hidden />Exportar JSON</Btn><Btn type="submit" disabled={busy}><Save className="size-4" aria-hidden />{busy ? "Salvando…" : "Salvar ficha"}</Btn></>}>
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
    <InventoryEditor sheetId={sheet.id} />
    <SystemCredit systemKey={sheet.data.system_key} />
  </div>;
}
