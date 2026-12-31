import { Btn } from "./ui";

type Conflict = { key: string; mine: unknown; theirs: unknown };

export function shown(value: unknown): string {
  if (value === undefined || value === null || value === "") return "(vazio)";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) return value.length ? value.map(shown).join(", ") : "(vazio)";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Campos que outra pessoa mudou enquanto este formulário estava sendo editado. */
export function DraftConflicts({ conflicts, label, onResolve, format = shown }: {
  conflicts: Conflict[];
  label: (key: string) => string;
  onResolve: (key: string, keep: "mine" | "theirs") => void;
  format?: (value: unknown, key: string) => string;
}) {
  if (!conflicts.length) return null;
  return <div role="alert" tabIndex={-1} id="draft-conflicts" className="space-y-2 rounded-lg border border-destructive p-3 text-sm text-ink">
    <p className="font-semibold">Outra pessoa mudou o que você está editando. Escolha um valor em cada campo antes de salvar.</p>
    <ul className="space-y-2">
      {conflicts.map((conflict) => <li key={conflict.key} className="space-y-1">
        <p className="font-semibold">{label(conflict.key)}</p>
        <p className="break-words">O seu: {format(conflict.mine, conflict.key)}</p>
        <p className="break-words">O novo: {format(conflict.theirs, conflict.key)}</p>
        <div className="flex flex-wrap gap-2">
          <Btn type="button" size="sm" variant="outline" aria-label={`Manter o meu em ${label(conflict.key)}`} onClick={() => onResolve(conflict.key, "mine")}>Manter o meu</Btn>
          <Btn type="button" size="sm" variant="outline" aria-label={`Usar o novo em ${label(conflict.key)}`} onClick={() => onResolve(conflict.key, "theirs")}>Usar o novo</Btn>
        </div>
      </li>)}
    </ul>
  </div>;
}

export function focusDraftConflicts() {
  document.getElementById("draft-conflicts")?.focus();
}
