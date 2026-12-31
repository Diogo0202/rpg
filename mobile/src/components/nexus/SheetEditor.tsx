import { oneRingReminders } from "../../../../shared/one-ring/reminders.ts";
import { useState } from "react";
import { Download, Save } from "lucide-react";
import { toast } from "sonner";
import { computeFormulas, downloadJson, exportSheet, focusSheetError, prepareSheetValues, slug, templateFor, type InventoryData, type SheetData } from "@/lib/nexus/sheets";
import { characterNameField, reconcileDependentValues } from "../../../../shared/rules/sheet-creation.ts";
import { mmAdvanceProblem } from "../../../../shared/rules/mm-advance.ts";
import { SOTDL_SYSTEM_KEY, sotdlAdvance } from "../../../../shared/rules/sotdl-advance.ts";
import { MM_SYSTEM_KEY } from "../../../../shared/rules/mm-types.ts";
import type { FieldValue } from "../../../../shared/rules/sheet-template.ts";
import { useNexus, type Entity } from "@/lib/nexus/store";
import { useLiveDraft } from "@/lib/nexus/live-draft";
import { DraftConflicts, focusDraftConflicts } from "./DraftConflicts";
import { FieldInput } from "./FieldInput";
import { XP_FIELD } from "@/lib/game/table-rules";
import { ConditionsPanel } from "./ConditionsPanel";
import { InventoryEditor } from "./InventoryEditor";
import { SystemCredit } from "./SystemCredit";
import { PortraitField, PortraitImage } from "./PortraitField";
import { portraitOptional, useSheetPortraits } from "@/lib/nexus/portraits";
import { storePortrait } from "@/lib/nexus/portrait-store";
import { sheetStatesOf, StateFxList, StateFxPortrait } from "./StateFx";
import { Btn, Panel } from "./ui";

const NAME_KEY = "__name";

export function SheetEditor({ sheet }: { sheet: Entity<SheetData> }) {
  const { update, list, mode, accountId, campaignId } = useNexus();
  const portrait = useSheetPortraits()(sheet.id);
  const needsPortrait = portrait.status === "missing" && !portraitOptional(sheet.data);
  // Connected: XP only changes through increment_xp / advances on the server (Mesa tab).
  const xpLocked = mode === "connected";
  const template = templateFor(sheet.data);
  const source: Record<string, FieldValue> = { ...sheet.data.values, [NAME_KEY]: sheet.data.name };
  const live = useLiveDraft(source, source);
  const { [NAME_KEY]: draftName, ...values } = live.draft!;
  const name = String(draftName ?? "");
  const setValues = (next: Record<string, FieldValue>) => live.edit({ ...next, [NAME_KEY]: name });
  const setName = (next: string) => live.edit((current) => ({ ...current, [NAME_KEY]: next }));
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [advanceNotes, setAdvanceNotes] = useState<string[]>([]);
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
    <div className="parchment space-y-2 p-3">
      <PortraitField onPick={async (photo) => {
        await storePortrait({ accountId, campaignId }, sheet.id, photo);
        toast.success(mode === "connected" ? "Foto guardada. Ela sobe quando o servidor confirmar a ficha." : "Foto salva neste aparelho.");
      }}>
        <StateFxPortrait states={states} size={96}><PortraitImage url={portrait.url} name={sheet.data.name} /></StateFxPortrait>
      </PortraitField>
      {portrait.status === "pending" && <p role="status" className="text-sm text-ink-muted">A foto está neste aparelho e ainda não subiu.</p>}
      {needsPortrait && <p role="status" className="text-sm text-ink">Esta ficha está sem foto. Envie uma foto para voltar a salvar.</p>}
      {states.length > 0 && <StateFxList states={states} label="Estados do personagem" />}
    </div>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (needsPortrait) { toast.error("Envie a foto do personagem acima antes de salvar a ficha."); return; }
      if (live.conflicts.length) { toast.error("Escolha um valor em cada campo em conflito antes de salvar."); focusDraftConflicts(); return; }
      const result = prepared(); if (!result) return;
      setBusy(true);
      // XP only changes through increment_xp / advances on the server: always send the stored value.
      if (xpLocked) {
        if (XP_FIELD in sheet.data.values) result.values[XP_FIELD] = sheet.data.values[XP_FIELD]!;
        else delete result.values[XP_FIELD];
      }
      try {
        const refusal = template.system_key === MM_SYSTEM_KEY ? mmAdvanceProblem(template, sheet.data.values, result.values) : null;
        if (refusal) throw new Error(refusal);
        const advanced = sheet.data.system_key === SOTDL_SYSTEM_KEY ? sotdlAdvance(sheet.data.values, result.values) : null;
        if (advanced) result.values = advanced.values;
        await update("character_sheets", sheet.id, [{ path: ["name"], value: result.name, from: sheet.data.name }, { path: ["values"], value: result.values, from: sheet.data.values }]);
        live.saved({ ...result.values, [NAME_KEY]: result.name }); setAdvanceNotes(advanced?.reminders ?? []); toast.success("Ficha salva neste aparelho.");
      } catch(e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); }
      finally { setBusy(false); }
    }}>
      <Panel title={sheet.data.template_name} actions={<><Btn variant="outline" onClick={() => {
        const result = prepared(); if (!result) return;
        try { downloadJson(`${slug(result.name)}.json`, exportSheet({ ...sheet.data, ...result }, list<InventoryData>("character_inventory").filter((i) => i.data.sheet_id === sheet.id).map((i) => i.data))); }
        catch(e) { toast.error(e instanceof Error ? e.message : "Exportação inválida."); }
      }}><Download className="size-4" aria-hidden />Exportar JSON</Btn><Btn type="submit" disabled={busy}><Save className="size-4" aria-hidden />{busy ? "Salvando…" : "Salvar ficha"}</Btn></>}>
        {advanceNotes.length > 0 && <div role="status" className="mb-3 text-sm text-ink"><ul aria-label="Avisos do avanço">{advanceNotes.map((note) => <li key={note}>{note}</li>)}</ul></div>}
        <div className="mb-3 empty:hidden"><DraftConflicts conflicts={live.conflicts} onResolve={live.resolve} label={(key) => key === NAME_KEY ? "Nome da ficha" : template.fields.find((field) => field.id === key)?.label ?? key} /></div>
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
    <ConditionsPanel sheet={sheet} />
    <InventoryEditor sheetId={sheet.id} />
    <SystemCredit systemKey={sheet.data.system_key} />
  </div>;
}
