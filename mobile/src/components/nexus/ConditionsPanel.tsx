import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { STATE_FX_LIST } from "../../../../shared/state-fx/catalog.ts";
import { publicStateId, stateFxForLabel } from "../../../../shared/state-fx/match.ts";
import type { JsonValue } from "@/lib/mobile-sync/index.ts";
import { addCondition, assertEffectsFit, endScene, hasTimedCondition, MAX_CONDITIONS, readConditions, syncsEffects } from "@/lib/nexus/conditions";
import { STALE_RECORD } from "@/lib/nexus/live-draft";
import type { SheetData } from "@/lib/nexus/sheets";
import { useNexus, type Entity } from "@/lib/nexus/store";
import type { BackupEffect } from "@/lib/sheet-backup.ts";
import { StateFxIcon } from "./StateFx";
import { Btn, Panel } from "./ui";

/** Só os nomes que a mesa reconhece no mapa para este sistema. */
const namesFor = (system: string | null | undefined) => [...new Set(STATE_FX_LIST.map((fx) => fx.label).filter((label) => publicStateId(system, label)))];

const EMPTY = { label: "", delta: "0", scenes: "", source: "" };

function readEffects(stored: unknown): BackupEffect[] | null {
  try { return readConditions(stored); } catch { return null; }
}

/** Condições da ficha: marcar, desligar, encerrar cena e remover. Cada toque grava a lista e entra na fila. */
export function ConditionsPanel({ sheet }: { sheet: Entity<SheetData> }) {
  const { update, mode, capabilities } = useNexus();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const effects = readEffects(sheet.data.effects);
  const allowed = syncsEffects(mode, capabilities);
  const locked = busy || !allowed;

  if (!effects) return <Panel title="Condições"><p role="status" className="text-sm text-ink">As condições desta ficha estão num formato que o aplicativo não edita. Abra a ficha na versão web.</p></Panel>;

  const save = async (next: () => BackupEffect[]) => {
    setBusy(true);
    try {
      const value = next();
      assertEffectsFit(value);
      await update("character_sheets", sheet.id, [{ path: ["effects"], value: JSON.parse(JSON.stringify(value)) as JsonValue, from: sheet.data.effects }]);
      return true;
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "Não foi possível salvar a condição.";
      toast.error(text === STALE_RECORD ? "As condições mudaram em outra tela. Atualizei a lista: confira e faça de novo." : text);
      return false;
    } finally { setBusy(false); }
  };

  return <Panel title="Condições">
    {!allowed && <p role="status" className="mb-3 text-sm text-ink">O servidor desta campanha ainda não recebe condições pelo aplicativo. Marque pela versão web.</p>}
    {effects.length === 0 ? <p className="text-sm text-ink-muted">Nenhuma condição marcada.</p> : <ul className="space-y-2">{effects.map((effect) => {
      const active = effect.enabled && effect.remaining_scenes !== 0;
      const state = active ? publicStateId(sheet.data.system_key, effect.label) ?? stateFxForLabel(effect.label) : null;
      return <li key={effect.id} className="parchment-inset flex flex-wrap items-center gap-2 p-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" className="size-5 shrink-0" checked={active} disabled={locked || effect.remaining_scenes === 0}
            onChange={(event) => { const enabled = event.target.checked; void save(() => effects.map((item) => item.id === effect.id ? { ...item, enabled } : item)); }} />
          {state && <StateFxIcon id={state} />}
          <span className="min-w-0 break-words">{effect.label}{effect.delta !== 0 && ` (${effect.delta > 0 ? "+" : ""}${effect.delta})`}</span>
        </label>
        <Btn type="button" size="sm" variant="outline" disabled={locked} aria-label={`Remover ${effect.label}`} onClick={() => void save(() => effects.filter((item) => item.id !== effect.id))}><Trash2 className="size-4" aria-hidden /></Btn>
        <p className="w-full text-xs text-ink-muted">{effect.remaining_scenes === null ? "Até remover" : effect.remaining_scenes === 0 ? "Encerrada" : `${effect.remaining_scenes} cena(s)`}{effect.source_note && ` · ${effect.source_note}`}</p>
      </li>;
    })}</ul>}
    {hasTimedCondition(effects) && <Btn type="button" className="mt-3" variant="outline" disabled={locked} onClick={() => void save(() => endScene(effects))}>Encerrar uma cena</Btn>}
    <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      void save(() => addCondition(effects, { ...form, delta: form.delta.trim() === "" ? 0 : Number(form.delta) }, crypto.randomUUID())).then((saved) => { if (saved) setForm(EMPTY); });
    }}>
      <label className="text-sm font-semibold text-ink sm:col-span-2">Nome da condição
        <input className="field-input mt-1" list={`${id}-names`} value={form.label} maxLength={120} required disabled={locked} onChange={(event) => setForm({ ...form, label: event.target.value })} />
        <span className="mt-1 block text-xs font-normal text-ink-muted">A mesa vê no mapa só os nomes da lista. Um nome livre fica na ficha.</span>
      </label>
      <datalist id={`${id}-names`}>{namesFor(sheet.data.system_key).map((name) => <option key={name} value={name} />)}</datalist>
      <label className="text-sm font-semibold text-ink">Modificador em dados
        <input className="field-input mt-1" type="number" min={-10} max={10} value={form.delta} disabled={locked} onChange={(event) => setForm({ ...form, delta: event.target.value })} />
      </label>
      <label className="text-sm font-semibold text-ink">Duração em cenas (opcional)
        <input className="field-input mt-1" type="number" min={1} max={1000} value={form.scenes} disabled={locked} onChange={(event) => setForm({ ...form, scenes: event.target.value })} />
      </label>
      <label className="text-sm font-semibold text-ink sm:col-span-2">Origem da regra (opcional)
        <input className="field-input mt-1" value={form.source} maxLength={500} disabled={locked} onChange={(event) => setForm({ ...form, source: event.target.value })} />
      </label>
      <Btn type="submit" disabled={locked || effects.length >= MAX_CONDITIONS || !form.label.trim()}><Plus className="size-4" aria-hidden />Marcar condição</Btn>
    </form>
  </Panel>;
}
