import { useState } from "react";
import type { SheetField, FieldValue } from "@/lib/sheet-template.ts";
import { Pencil, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { createSheetBackup, type BackupInventoryItem } from "@/lib/sheet-backup.ts";
import { INVENTORY_CATEGORIES, type InventoryData } from "@/lib/nexus/sheets";
import { useNexus } from "@/lib/nexus/store";
import { CPR_VEHICLES } from "@/lib/cpr-creation-data.ts";
import { inventoryFieldFor } from "@/lib/cpr-shop-data.ts";
import { SYSTEM_STARTERS } from "@/lib/system-starters.ts";
import { Btn, Empty, Panel } from "./ui";

const blank: BackupInventoryItem = { name: "", category: "equipment", quantity: 1, resource_cost: 0, damage_bonus: 0, damage_type: "superficial", protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0 };

export function InventoryEditor({ sheetId }: { sheetId: string }) {
  const { list, get, create, update, remove } = useNexus();
  const sheet = get("character_sheets",sheetId);
  const templateId = sheet?.data.template_id;
  const template = typeof templateId==="string"?get("system_templates",templateId):undefined;
  // Local sheets have no stored template; they keep system_key, so fall back to the matching starter.
  const localStarter = typeof sheet?.data.system_key==="string"?SYSTEM_STARTERS.find((item)=>item.id===sheet.data.system_key):undefined;
  const schema = (template?.data.schema ?? localStarter?.template) as {inventory_schema?:SheetField[];system_key?:string|null}|undefined;
  const customFields = Array.isArray(schema?.inventory_schema)?schema.inventory_schema:[];
  const items = list<InventoryData>("character_inventory").filter((item) => item.data.sheet_id === sheetId).sort((a,b) => a.data.sort_order - b.data.sort_order);
  const [draft, setDraft] = useState<BackupInventoryItem | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof BackupInventoryItem>(key: K, value: BackupInventoryItem[K]) => setDraft((d) => d ? { ...d, [key]: value } : null);
  const save = async () => {
    if (!draft) return;
    setBusy(true); setError("");
    try {
      const candidate = { ...draft, name: draft.name.trim() };
      const all = items.filter((item) => item.id !== editing).map(({data: {sheet_id, ...item}}) => item);
      // Reuse the exact inventory contract without implementing parallel validation.
      createSheetBackup({ name: "Inventário", template: { name: "Validação", version: 1, fields: [{ id: "nome", label: "Nome", kind: "text", required: false, options: [], expression: null }] }, values: {}, effects: [], inventory: [...all, candidate] });
      if (editing) await update("character_inventory", editing, Object.entries(candidate).map(([key, value]) => ({ path: [key], value })));
      else await create("character_inventory", { ...candidate, sheet_id: sheetId }, { dependsOnEntities: [["character_sheets", sheetId]] });
      setDraft(null); setEditing(null); toast.success("Item salvo neste aparelho.");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  };
  return <Panel title="Inventário" actions={<Btn variant="outline" onClick={() => { setEditing(null); setError(""); setDraft({ ...blank, sort_order: items.length }); }}><Plus className="size-4" aria-hidden />Adicionar item</Btn>}>
    {items.length === 0 ? <Empty>Nenhum item.</Empty> : <ul className="divide-y divide-border">
      {items.map((item) => <li key={item.id} className="flex items-center justify-between gap-2 py-3">
        <div className="min-w-0"><p className="break-words font-semibold text-ink">{item.data.name} × {item.data.quantity}</p><p className="text-xs text-ink-muted">{INVENTORY_CATEGORIES.find((c) => c.id === item.data.category)?.label} · {item.data.equipped ? "Equipado" : item.data.acquired ? "Adquirido" : "Não adquirido"}{item.data.category === "weapon" ? ` · Dano ${item.data.damage_type === "aggravated" ? "agravado" : "superficial"}` : ""}</p>
          {Object.entries(item.data.custom_values??{}).filter(([key])=>inventoryFieldFor(key,item.data.category)).map(([key,value])=><p className="break-words text-xs text-ink-muted" key={key}>{customFields.find(field=>field.id===key)?.label??key}: {Array.isArray(value)?value.join(", "):typeof value==="boolean"?(value?"Sim":"Não"):String(value)}</p>)}
        </div>
        <div className="flex shrink-0"><Btn size="icon" variant="ghost" className="w-11" aria-label={`Editar ${item.data.name}`} title="Editar item" onClick={() => { const {sheet_id, ...data} = item.data; setDraft(data); setEditing(item.id); setError(""); }}><Pencil className="size-4" /></Btn>
        <Btn size="icon" variant="ghost" className="w-11" aria-label={`Excluir ${item.data.name}`} title="Excluir item" onClick={async () => { if (!window.confirm(`Excluir ${item.data.name}?`)) return; try { await remove("character_inventory", item.id); } catch(e) { toast.error(e instanceof Error ? e.message : "Falha ao excluir."); } }}><Trash2 className="size-4" /></Btn></div>
      </li>)}
    </ul>}
    {draft && <form className="mt-4 space-y-3 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-ink">Nome do item<input autoFocus className="field-input mt-1" value={draft.name} maxLength={160} required onChange={(e) => set("name", e.target.value)} /></label>
        <label className="text-sm font-semibold text-ink">Categoria<select className="field-input mt-1" value={draft.category} onChange={(e) => { set("category", e.target.value as BackupInventoryItem["category"]); set("equipped", false); }}>{INVENTORY_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        {([ ["quantity", "Quantidade", 1, 999], ["resource_cost", "Custo em recursos", 0, 10], ["damage_bonus", "Bônus de dano", 0, 10], ["protection", "Proteção", 0, 10], ["sort_order", "Ordem", 0, 9999] ] as const).map(([key, label, min, max]) => <label key={key} className="text-sm font-semibold text-ink">{label}<input type="number" className="field-input mt-1" min={min} max={max} step={1} required value={draft[key]} onChange={(e) => set(key, Number(e.target.value))} /></label>)}
        {draft.category === "weapon" && <label className="text-sm font-semibold text-ink">Tipo de dano<select className="field-input mt-1" value={draft.damage_type ?? "superficial"} onChange={(e) => set("damage_type", e.target.value as NonNullable<BackupInventoryItem["damage_type"]>)}><option value="superficial">Superficial</option><option value="aggravated">Agravado</option></select></label>}
      </div>
      {draft.category === "vehicle" && schema?.system_key?.startsWith("cyberpunk-red") && <label className="block text-sm font-semibold text-ink">Partir de um veículo do livro
        <select className="field-input mt-1" value="" onChange={(event) => {
          const vehicle = CPR_VEHICLES.find((item) => item.name === event.target.value);
          if (!vehicle) return;
          setDraft((current) => current ? { ...current, name: vehicle.name, notes: current.notes || `Veículo ${vehicle.kind}.`, custom_values: { ...current.custom_values,
            cp_sdp: vehicle.sdp, cp_sdp_max: vehicle.sdp, cp_assentos: vehicle.seats, cp_vel_combate: vehicle.speed_combat, cp_vel_narrativa: vehicle.speed_narrative, cp_custo_eb: vehicle.cost } } : null);
        }}><option value="">Criar do zero (preencha abaixo)</option>{CPR_VEHICLES.map((vehicle) => <option key={vehicle.name} value={vehicle.name}>{vehicle.name} · SDP {vehicle.sdp} · {vehicle.cost}eb</option>)}</select>
      </label>}
      {customFields.filter(field=>inventoryFieldFor(field.id,draft.category)).map(field=><label key={field.id} className="block text-sm font-semibold text-ink">{field.label}{field.required?" (obrigatório)":""}
        {field.kind==="select"?<select className="field-input mt-1" required={field.required} value={String(draft.custom_values?.[field.id]??"")} onChange={event=>set("custom_values",{...draft.custom_values,[field.id]:event.target.value})}><option value="">Escolha</option>{field.options.map(option=><option key={option}>{option}</option>)}</select>
          :field.kind==="checkbox"?<input type="checkbox" required={field.required} checked={draft.custom_values?.[field.id]===true} onChange={event=>set("custom_values",{...draft.custom_values,[field.id]:event.target.checked})}/>
          :<input className="field-input mt-1" type={field.kind==="number"?"number":"text"} required={field.required} min={field.min??-1000000} max={field.max??1000000} step="any" maxLength={10000} value={Array.isArray(draft.custom_values?.[field.id])?(draft.custom_values?.[field.id] as string[]).join(", "):String(draft.custom_values?.[field.id]??"")} onChange={event=>{
            const custom:Record<string,FieldValue>={...draft.custom_values};
            if(event.target.value==="")delete custom[field.id];else custom[field.id]=field.kind==="number"?Number(event.target.value):field.kind==="collection"?event.target.value.split(",").map(value=>value.trim()).filter(Boolean):event.target.value;
            set("custom_values",custom);
          }}/>}</label>)}
      <label className="block text-sm font-semibold text-ink">Observações<textarea className="field-input mt-1" value={draft.notes} maxLength={4000} onChange={(e) => set("notes", e.target.value)} /></label>
      <div className="flex flex-wrap gap-4">
        <label className="tap flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={draft.acquired} onChange={(e) => { set("acquired", e.target.checked); if (!e.target.checked) set("equipped", false); }} />Adquirido</label>
        <label className="tap flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={draft.equipped} disabled={!draft.acquired || !["weapon", "armor"].includes(draft.category)} onChange={(e) => set("equipped", e.target.checked)} />Equipado</label>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2"><Btn type="submit" disabled={busy}>Salvar item</Btn><Btn variant="ghost" disabled={busy} onClick={() => setDraft(null)}>Cancelar</Btn></div>
    </form>}
  </Panel>;
}
