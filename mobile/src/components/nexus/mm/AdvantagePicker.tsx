import { useState } from "react";
import { X } from "lucide-react";
import type { SheetField } from "../../../../../shared/rules/sheet-template.ts";
import { MM_ADVANTAGES } from "../../../../../shared/rules/mm-advantages-data.ts";
import { Btn } from "../ui";

type Props = { id: string; field: SheetField; value: string[]; onChange: (id: string, value: string[]) => void; error?: string | undefined };

const GROUPS = ["Combate", "Perícia", "Sorte", "Geral"] as const;
const FREE = "__livre";
// "•" would change how the points of the item are counted.
const clean = (text: string) => text.replaceAll("•", "").trim();

export function AdvantagePicker({ id, field, value, onChange, error }: Props) {
  const [choice, setChoice] = useState("");
  const [rank, setRank] = useState("1");
  const [detail, setDetail] = useState("");
  const [freeName, setFreeName] = useState("");
  const [freeCost, setFreeCost] = useState("1");
  const advantage = MM_ADVANTAGES.find((entry) => entry.name === choice);
  const free = choice === FREE;
  const cost = free ? Number(freeCost) : advantage?.ranked ? Number(rank) : 1;
  const max = advantage?.maxRank ?? 99;
  const validCost = Number.isInteger(cost) && cost >= 1 && cost <= (free ? 99 : max);
  const name = free ? clean(freeName) : advantage?.name ?? "";
  const extra = free ? "" : clean(detail);
  const item = name && validCost ? `${name}${extra ? ` (${extra})` : ""}${advantage?.ranked ? ` ${cost}` : ""} (${cost})` : "";
  const problem = !choice ? ""
    : free && !name ? "Dê um nome à vantagem."
    : !validCost ? (free ? "O custo vai de 1 a 99." : `A graduação vai de 1 a ${max}.`)
    : item.length > 300 ? "O texto passa de 300 caracteres."
    : value.includes(item) ? "Essa vantagem já está na lista."
    : typeof field.max_items === "number" && value.length >= field.max_items ? "Limite de itens atingido."
    : "";
  const add = () => {
    if (!item || problem) return;
    onChange(field.id, [...value, item]);
    setChoice(""); setRank("1"); setDetail(""); setFreeName(""); setFreeCost("1");
  };
  return (
    <div className="min-w-0 space-y-2 sm:col-span-2">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">{field.label}</label>
      <select id={id} className="field-input" value={choice} onChange={(e) => { setChoice(e.target.value); setRank("1"); }}>
        <option value="">Escolher vantagem…</option>
        {GROUPS.map((group) => (
          <optgroup key={group} label={group}>
            {MM_ADVANTAGES.filter((entry) => entry.group === group).map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
          </optgroup>
        ))}
        <option value={FREE}>Outra vantagem (texto livre)</option>
      </select>
      {free && (
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
          <label className="text-sm text-ink">Nome
            <input className="field-input" value={freeName} maxLength={200} onChange={(e) => setFreeName(e.target.value)} />
          </label>
          <label className="text-sm text-ink">Custo (PP)
            <input className="field-input" type="number" inputMode="numeric" min={1} max={99} value={freeCost} onChange={(e) => setFreeCost(e.target.value)} />
          </label>
        </div>
      )}
      {advantage?.ranked && (
        <label className="block text-sm text-ink">Graduação
          <input className="field-input" type="number" inputMode="numeric" min={1} max={advantage.maxRank} value={rank} onChange={(e) => setRank(e.target.value)} />
        </label>
      )}
      {advantage && (
        <label className="block text-sm text-ink">Detalhe (opcional)
          <input className="field-input" value={detail} maxLength={200} onChange={(e) => setDetail(e.target.value)} />
        </label>
      )}
      {choice && (
        <div className="flex flex-wrap items-center gap-2">
          <Btn variant="ink" onClick={add} disabled={!item || !!problem}>Adicionar vantagem</Btn>
          <p className={`min-w-0 break-words text-sm ${problem ? "font-semibold text-destructive" : "text-ink-muted"}`} aria-live="polite">{problem || item}</p>
        </div>
      )}
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((entry) => (
            <li key={entry} className="inline-flex min-w-0 items-center gap-1 rounded-full bg-parchment-deep pl-3 text-sm text-ink">
              <span className="min-w-0 break-words">{entry}</span>
              <button type="button" className="tap inline-flex items-center justify-center rounded-full" aria-label={`Remover ${entry}`}
                onClick={() => onChange(field.id, value.filter((other) => other !== entry))}><X className="size-4" aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      {error && <p id={`${id}-err`} className="text-xs font-semibold text-destructive">{error}</p>}
    </div>
  );
}
