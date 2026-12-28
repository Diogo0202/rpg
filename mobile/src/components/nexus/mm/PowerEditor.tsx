import { useState } from "react";
import { X } from "lucide-react";
import type { SheetField } from "../../../../../shared/rules/sheet-template.ts";
import type { MmComponent, MmModifier, MmPickedModifier, MmPower } from "../../../../../shared/rules/mm-types.ts";
import { emptyPower, formatPower, parsePower, powerCost } from "../../../../../shared/rules/mm-powers.ts";
import { MM_EFFECTS, MM_MODIFIERS } from "../../../../../shared/rules/mm-power-data.ts";
import { Btn } from "../ui";

type Props = { id: string; field: SheetField; value: string[]; onChange: (id: string, value: string[]) => void; error?: string | undefined };
/** `index` is the item being edited; null is a new power. */
type Draft = { power: MmPower; index: number | null };

const number = (text: string) => (text === "" ? 0 : Number(text));
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const modifierKey = (modifier: { kind: string; name: string }) => `${modifier.kind}:${modifier.name}`;

export function PowerEditor({ id, field, value, onChange, error }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const full = typeof field.max_items === "number" && value.length >= field.max_items;
  // The list cannot change under an open form, so the edited index stays valid.
  const locked = draft !== null;
  const save = (text: string) => {
    onChange(field.id, draft?.index === null ? [...value, text] : value.map((item, index) => (index === draft?.index ? text : item)));
    setDraft(null);
  };
  return (
    <div className="min-w-0 space-y-2 sm:col-span-2">
      <p id={`${id}-label`} className="text-sm font-semibold text-ink">{field.label}</p>
      {value.length > 0 && (
        <ul className="space-y-2" aria-labelledby={`${id}-label`}>
          {value.map((item, index) => {
            const power = parsePower(item);
            return (
              <li key={`${index}-${item}`} className="parchment-inset flex min-w-0 flex-wrap items-center justify-between gap-2 p-2 text-sm text-ink">
                <span className="min-w-0 flex-1 basis-40 break-words">{item}</span>
                <span className="flex gap-2">
                  {power && <Btn variant="outline" size="sm" disabled={locked} aria-label={`Editar ${power.name}`} onClick={() => setDraft({ power, index })}>Editar</Btn>}
                  <Btn variant="ghost" size="icon" className="w-11" disabled={locked} aria-label={`Remover ${item}`}
                    onClick={() => onChange(field.id, value.filter((_, other) => other !== index))}><X className="size-4" aria-hidden /></Btn>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {draft
        ? <PowerForm id={id} initial={draft.power} others={value.filter((_, index) => index !== draft.index)} onSave={save} onCancel={() => setDraft(null)} />
        : <Btn id={id} variant="ink" disabled={full} onClick={() => setDraft({ power: emptyPower(), index: null })}>Adicionar poder</Btn>}
      {error && <p id={`${id}-err`} className="text-xs font-semibold text-destructive">{error}</p>}
    </div>
  );
}

function PowerForm({ id, initial, others, onSave, onCancel }: { id: string; initial: MmPower; others: string[]; onSave: (text: string) => void; onCancel: () => void }) {
  const [power, setPower] = useState<MmPower>(initial);
  const named = { ...power, name: power.name.trim() };
  const result = powerCost(named);
  const text = formatPower(named);
  const problems = others.includes(text) ? [...result.problems, "Já existe um poder igual."] : result.problems;
  const setComponent = (index: number, component: MmComponent) =>
    setPower({ ...power, components: power.components.map((item, other) => (other === index ? component : item)) });
  return (
    <div role="group" aria-label="Poder" className="parchment-inset min-w-0 space-y-3 p-3">
      <label className="block text-sm font-semibold text-ink">Nome do poder
        <input id={id} className="field-input" value={power.name} maxLength={120} onChange={(e) => setPower({ ...power, name: e.target.value })} />
      </label>
      {power.components.map((component, index) => (
        <Component key={index} position={index + 1} component={component} onChange={(next) => setComponent(index, next)}
          onRemove={power.components.length > 1 ? () => setPower({ ...power, components: power.components.filter((_, other) => other !== index) }) : undefined} />
      ))}
      <Btn variant="outline" size="sm" onClick={() => setPower({ ...power, components: [...power.components, ...emptyPower().components] })}>Ligar outro efeito</Btn>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-sm text-ink">Efeito Alternativo
          <select className="field-input" value={power.alternate ?? ""} onChange={(e) => setPower({ ...power, alternate: (e.target.value || null) as NonNullable<MmPower["alternate"]> | null })}>
            <option value="">Não</option>
            <option value="static">Estático (1 PP)</option>
            <option value="dynamic">Dinâmico (2 PP)</option>
          </select>
        </label>
        <label className="block text-sm text-ink">Removível
          <select className="field-input" value={power.removable ?? ""} onChange={(e) => setPower({ ...power, removable: (e.target.value || null) as NonNullable<MmPower["removable"]> | null })}>
            <option value="">Não</option>
            <option value="removable">Removível</option>
            <option value="easily">Facilmente Removível</option>
          </select>
        </label>
      </div>
      <div aria-live="polite">
        <p className="font-semibold text-ink">Custo: {result.cost} PP{power.alternate ? ` (custo cheio ${result.fullCost})` : ""}</p>
        {problems.length > 0 && <ul className="list-disc pl-5 text-sm text-destructive">{problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn disabled={problems.length > 0} onClick={() => onSave(text)}>Salvar poder</Btn>
        <Btn variant="outline" onClick={onCancel}>Cancelar</Btn>
      </div>
    </div>
  );
}

function pick(entry: MmModifier): MmPickedModifier {
  const mode = entry.perRank ? "perRank" : "flat";
  return { name: entry.name, kind: entry.kind, mode, value: (entry.perRank ?? entry.flat ?? [0])[0] ?? 0, ...(mode === "flat" && entry.ranked ? { ranks: 1 } : {}) };
}

function Component({ position, component, onChange, onRemove }: { position: number; component: MmComponent; onChange: (next: MmComponent) => void; onRemove?: (() => void) | undefined }) {
  const [query, setQuery] = useState("");
  const effect = MM_EFFECTS.find((item) => item.name === component.effect);
  const found = MM_EFFECTS.filter((item) => item.name === component.effect || fold(item.name).includes(fold(query.trim())));
  const suffix = position > 1 ? ` ${position}` : "";
  const setModifier = (index: number, modifier: MmPickedModifier) =>
    onChange({ ...component, modifiers: component.modifiers.map((item, other) => (other === index ? modifier : item)) });
  return (
    <fieldset className="min-w-0 space-y-2 border-t border-ink/20 pt-2">
      <legend className="text-sm font-semibold text-ink">Efeito {position}</legend>
      <label className="block text-sm text-ink">Buscar efeito{suffix}
        <input className="field-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <label className="block text-sm text-ink">Efeito{suffix}
        <select className="field-input" value={component.effect}
          onChange={(e) => onChange({ ...component, effect: e.target.value, baseCost: MM_EFFECTS.find((item) => item.name === e.target.value)?.costs[0] ?? 0 })}>
          <option value="">Escolha…</option>
          {found.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block min-w-0 text-sm text-ink">Graduação{suffix}
          <input className="field-input" type="number" inputMode="numeric" min={1} max={effect?.maxRank} value={component.ranks || ""}
            onChange={(e) => onChange({ ...component, ranks: number(e.target.value) })} />
        </label>
        {effect && effect.costs.length > 1 && (
          <label className="block min-w-0 text-sm text-ink">Custo base{suffix}
            <select className="field-input" value={component.baseCost} onChange={(e) => onChange({ ...component, baseCost: Number(e.target.value) })}>
              {effect.costs.map((cost) => <option key={cost} value={cost}>{cost ? `${cost} PP por graduação` : "1 PP por 2 graduações"}</option>)}
            </select>
          </label>
        )}
      </div>
      {component.modifiers.map((modifier, index) => {
        const entry = MM_MODIFIERS.find((item) => modifierKey(item) === modifierKey(modifier));
        const values = (modifier.mode === "flat" ? entry?.flat : entry?.perRank) ?? [modifier.value];
        const sign = modifier.kind === "flaw" ? "−" : "+";
        const partial = modifier.mode === "perRank";
        return (
          <div key={modifierKey(modifier)} role="group" aria-label={modifier.name} className="min-w-0 rounded-lg border border-ink/20 p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 break-words text-sm font-semibold text-ink">{modifier.name} ({modifier.kind === "flaw" ? "falha" : "extra"}{partial ? "" : ", fixo"})</span>
              <Btn variant="ghost" size="icon" className="w-11" aria-label={`Remover ${modifier.name}`}
                onClick={() => onChange({ ...component, modifiers: component.modifiers.filter((_, other) => other !== index) })}><X className="size-4" aria-hidden /></Btn>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {values.length > 1 ? (
                <label className="block min-w-0 text-sm text-ink">Valor
                  <select className="field-input" value={modifier.value} onChange={(e) => setModifier(index, { ...modifier, value: Number(e.target.value) })}>
                    {values.map((item) => <option key={item} value={item}>{sign}{item}</option>)}
                  </select>
                </label>
              ) : <p className="self-center text-sm text-ink-muted">{sign}{modifier.value}{partial ? " por graduação" : " PP"}</p>}
              {(partial || entry?.ranked) && (
                <label className="block min-w-0 text-sm text-ink">{partial ? "Só em N graduações" : "Graduações"}
                  <input className="field-input" type="number" inputMode="numeric" min={1} placeholder={partial ? "todas" : undefined} value={modifier.ranks ?? ""}
                    onChange={(e) => {
                      const next = { ...modifier };
                      if (partial && e.target.value === "") delete next.ranks; else next.ranks = number(e.target.value);
                      setModifier(index, next);
                    }} />
                </label>
              )}
            </div>
          </div>
        );
      })}
      <label className="block text-sm text-ink">Extra ou falha{suffix}
        <select className="field-input" value="" onChange={(e) => {
          const entry = MM_MODIFIERS.find((item) => modifierKey(item) === e.target.value);
          if (entry) onChange({ ...component, modifiers: [...component.modifiers, pick(entry)] });
        }}>
          <option value="">Adicionar…</option>
          {(["extra", "flaw"] as const).map((kind) => (
            <optgroup key={kind} label={kind === "extra" ? "Extras" : "Falhas"}>
              {MM_MODIFIERS.filter((item) => item.kind === kind && !component.modifiers.some((picked) => modifierKey(picked) === modifierKey(item)))
                .map((item) => <option key={item.name} value={modifierKey(item)}>{item.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {onRemove && <Btn variant="ghost" size="sm" onClick={onRemove}>Remover efeito {position}</Btn>}
    </fieldset>
  );
}
