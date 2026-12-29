import { X } from "lucide-react";
import type { SheetField } from "../../../../../shared/rules/sheet-template.ts";
import { MM_CONDITIONS } from "../../../../../shared/rules/mm-conditions.ts";
import { Btn } from "../ui";

type Props = { id: string; field: SheetField; value: string[]; onChange: (id: string, value: string[]) => void; error?: string | undefined };

const byId = new Map(MM_CONDITIONS.map((condition) => [condition.id, condition.name]));
const sorted = [...MM_CONDITIONS].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
const same = (a: string, b: string) => a.toLocaleLowerCase("pt-BR") === b.toLocaleLowerCase("pt-BR");

export function ConditionPicker({ id, field, value, onChange, error }: Props) {
  const other = value.filter((item) => !MM_CONDITIONS.some((condition) => same(item, condition.name)));
  return (
    <div className="min-w-0 sm:col-span-2">
      <p id={`${id}-label`} className="mb-1 text-sm font-semibold text-ink">{field.label}</p>
      <div id={id} tabIndex={-1} role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
        {sorted.map((condition) => {
          const on = value.some((item) => same(item, condition.name));
          const includes = condition.includes.map((part) => byId.get(part) ?? part).join(", ");
          return (
            <Btn key={condition.id} variant={on ? "ink" : "outline"} size="sm" aria-pressed={on} title={includes ? `Inclui ${includes}` : undefined}
              onClick={() => onChange(field.id, on ? value.filter((item) => !same(item, condition.name)) : [...value, condition.name])}>
              {condition.name}
            </Btn>
          );
        })}
      </div>
      {other.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {other.map((item) => (
            <li key={item} className="inline-flex min-w-0 items-center gap-1 rounded-full bg-parchment-deep pl-3 text-sm text-ink">
              <span className="min-w-0 break-words">{item}</span>
              <button type="button" className="tap inline-flex items-center justify-center rounded-full" aria-label={`Remover ${item}`}
                onClick={() => onChange(field.id, value.filter((entry) => entry !== item))}><X className="size-4" aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      {error && <p id={`${id}-err`} className="mt-1 text-xs font-semibold text-destructive">{error}</p>}
    </div>
  );
}
