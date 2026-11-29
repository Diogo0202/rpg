import { useMemo, useState } from "react";
import { CYBERWARE_CATEGORY_LABELS, CYBERWARE_INSTALL_LABELS, cyberwareStatus, formatHomebrewImplant, implantEntry } from "@/lib/cyberware.ts";
import { cyberwareCategories, type CyberwareCategory, type CyberwareEntry, type CyberwarePicksRule, type FieldValue, type SheetField } from "@/lib/sheet-template.ts";
import { Btn } from "./ui";

type Props = {
  field: SheetField;
  rule: CyberwarePicksRule;
  values: Record<string, FieldValue>;
  granted: string[];
  error?: string;
  onChange: (id: string, value: FieldValue | undefined) => void;
};

function describe(entry: CyberwareEntry): string {
  const parts = [`PH ${entry.humanity_loss}`, `${entry.cost}eb`, CYBERWARE_INSTALL_LABELS[entry.install]];
  if (entry.slots) parts.push(`${entry.slots} espaços`);
  if (entry.requires) parts.push(`pede ${entry.requires}`);
  return parts.join(" · ");
}

/** Mobile implant picker: role suggestions, catalog by category, Humanity and eurobucks, homebrew implants. */
export function CyberwarePicker({ field, rule, values, granted, error, onChange }: Props) {
  const raw = values[rule.collection];
  const items = useMemo(() => Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [], [raw]);
  const status = cyberwareStatus(rule, values, granted);
  const [category, setCategory] = useState<CyberwareCategory>("neural");
  const [name, setName] = useState("");
  const [loss, setLoss] = useState("7");
  const [cost, setCost] = useState("500");
  const [kind, setKind] = useState<CyberwareCategory>("membros");
  const [requires, setRequires] = useState("");
  const [draftError, setDraftError] = useState("");
  const owned = new Set(items.map((item) => item.trim().toLowerCase()));
  const foundations = new Set(status.items.filter((item) => item.entry?.slots).map((item) => item.entry!.name.trim().toLowerCase()));
  const selected = rule.suggested_field ? values[rule.suggested_field] : undefined;
  const suggested = typeof selected === "string" ? rule.suggested?.[selected] ?? [] : [];
  const freeLeft = [...granted];
  const set = (next: string[]) => onChange(field.id, next);

  const create = () => {
    const humanity = Number(loss); const price = Number(cost);
    if (!name.trim() || /[(),]/.test(name) || /[(),]/.test(requires)) { setDraftError("Use um nome sem vírgulas ou parênteses."); return; }
    if (!Number.isInteger(humanity) || humanity < 0 || humanity > 100 || !Number.isInteger(price) || price < 0 || price > 1000000) { setDraftError("PH de 0 a 100 e preço de 0 a 1.000.000 eb."); return; }
    setDraftError("");
    set([...items, formatHomebrewImplant({ name: name.trim(), humanity_loss: humanity, cost: price, category: kind, requires: requires.trim() || null })]);
    setName("");
  };

  return (
    <fieldset className="space-y-3 sm:col-span-2" id={`nova-field-${field.id}`} tabIndex={-1}>
      <legend className="text-sm font-semibold text-ink">{field.label}</legend>
      <div className="parchment-inset flex flex-wrap gap-3 p-3 text-sm text-ink" role="status" aria-live="polite">
        <span>Humanidade <strong>{status.expectedHumanity}</strong> (perda {status.humanityLoss})</span>
        <span>Comprados <strong>{status.cost}eb</strong>{typeof rule.budget === "number" ? ` de ${rule.budget}eb` : ""}</span>
        {status.slots.map((slot) => <span key={slot.foundation}>{slot.foundation} <strong>{slot.used}/{slot.available}</strong></span>)}
      </div>
      {suggested.length > 0 && <div className="space-y-1">
        <p className="text-sm font-semibold text-ink">Implantes do papel {String(selected)}</p>
        <div className="flex flex-wrap gap-2">{suggested.map((item) => owned.has(item.toLowerCase())
          ? <span key={item} className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{item} ✓</span>
          : <Btn key={item} variant="outline" size="sm" onClick={() => set([...items, item])}>+ {item}</Btn>)}</div>
      </div>}
      <ul className="space-y-1">{items.map((item, index) => {
        const entry = implantEntry(rule, item);
        const at = freeLeft.indexOf(item);
        if (at >= 0) freeLeft.splice(at, 1);
        return <li key={`${item}-${index}`} className="flex items-center justify-between gap-2 rounded-lg border border-ink/20 px-3 py-2 text-sm text-ink">
          <span className="min-w-0"><strong>{entry?.name ?? item}</strong><br /><small className="text-ink-muted">{entry ? describe(entry) : "fora do catálogo"}</small></span>
          {at >= 0 ? <small className="font-semibold">Pacote</small> : <Btn variant="ghost" size="sm" aria-label={`Remover ${item}`} onClick={() => set(items.filter((_, position) => position !== index))}>Remover</Btn>}
        </li>;
      })}</ul>
      {status.problems.length > 0 && <ul className="list-disc pl-5 text-xs font-semibold text-destructive">{status.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
      <label className="block text-sm text-ink">Categoria
        <select className="field-input mt-1" value={category} onChange={(event) => setCategory(event.target.value as CyberwareCategory)}>
          {cyberwareCategories.map((item) => <option key={item} value={item}>{CYBERWARE_CATEGORY_LABELS[item]}</option>)}
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-2">{rule.catalog.filter((entry) => entry.category === category).map((entry) => {
        const blocked = Boolean(entry.requires) && !foundations.has(entry.requires!.toLowerCase());
        return <button type="button" key={entry.name} disabled={blocked} onClick={() => set([...items, entry.name])}
          className="tap rounded-lg border border-ink/20 px-3 py-2 text-left text-sm text-ink disabled:opacity-50">
          <strong>{entry.name}</strong><br /><small className="text-ink-muted">{describe(entry)}</small>
        </button>;
      })}</div>
      {rule.allow_homebrew && <details className="parchment-inset p-3 text-sm text-ink">
        <summary className="font-semibold">Criar implante</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label>Nome<input className="field-input mt-1" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} /></label>
          <label>Categoria<select className="field-input mt-1" value={kind} onChange={(event) => setKind(event.target.value as CyberwareCategory)}>
            {cyberwareCategories.map((item) => <option key={item} value={item}>{CYBERWARE_CATEGORY_LABELS[item]}</option>)}</select></label>
          <label>Perda de Humanidade (média)<input className="field-input mt-1" inputMode="numeric" value={loss} onChange={(event) => setLoss(event.target.value)} /></label>
          <label>Preço (eb)<input className="field-input mt-1" inputMode="numeric" value={cost} onChange={(event) => setCost(event.target.value)} /></label>
          <label className="sm:col-span-2">Requer (fundação)<input className="field-input mt-1" value={requires} maxLength={80} onChange={(event) => setRequires(event.target.value)} placeholder="Ciberbraço" /></label>
        </div>
        {draftError && <p className="mt-1 text-xs font-semibold text-destructive" role="alert">{draftError}</p>}
        <Btn className="mt-2" size="sm" onClick={create}>Adicionar à ficha</Btn>
      </details>}
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
    </fieldset>
  );
}
