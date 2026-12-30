import { useState } from "react";
import { fieldValuesEqual } from "../mobile-sync/merge.ts";
import type { JsonValue } from "../mobile-sync/types.ts";

/**
 * Rascunho de um formulário aberto sobre um registro que a sincronização pode mudar.
 * Campo sem edição acompanha o valor novo. Campo mudado dos dois lados fica com o que foi
 * digitado e vira conflito, até a pessoa escolher um dos dois.
 */
type Fields = Record<string, unknown>;
type State<T> = { seen: T; base: T; draft: T; conflicts: string[] };

const same = (a: unknown, b: unknown) => fieldValuesEqual(
  a === undefined ? { exists: false } : { exists: true, value: a as JsonValue },
  b === undefined ? { exists: false } : { exists: true, value: b as JsonValue },
);
const keysOf = (...records: Fields[]) => [...new Set(records.flatMap((record) => Object.keys(record)))];
const sameRecord = (a: Fields, b: Fields) => keysOf(a, b).every((key) => same(a[key], b[key]));
function put(record: Fields, key: string, value: unknown) {
  if (value === undefined) delete record[key]; else record[key] = value;
}

export function rebaseDraft<T extends Fields>(state: State<T>, source: T): State<T> {
  const base: Fields = { ...state.base }, draft: Fields = { ...state.draft };
  const conflicts = new Set(state.conflicts);
  for (const key of keysOf(state.base, source)) {
    const theirs = source[key], known = state.base[key], mine = state.draft[key];
    if (same(theirs, known)) continue;
    put(base, key, theirs);
    if (same(mine, known)) { put(draft, key, theirs); conflicts.delete(key); }
    else if (same(mine, theirs)) conflicts.delete(key);
    else conflicts.add(key);
  }
  return { seen: source, base: base as T, draft: draft as T, conflicts: [...conflicts] };
}

const opened = <T extends Fields>(source: T): State<T> => ({ seen: source, base: source, draft: { ...source }, conflicts: [] });

/**
 * `source` é o registro atual; `undefined` quando não há registro por trás (item novo).
 * `initial` abre o rascunho já na montagem.
 */
export function useLiveDraft<T extends Fields>(source: T | undefined, initial?: T) {
  const [state, setState] = useState<State<T> | null>(() => initial ? opened(initial) : null);
  // Ajuste durante o render: o formulário nunca mostra o valor antigo de um campo intocado.
  if (state && source && !sameRecord(state.seen, source)) setState(rebaseDraft(state, source));
  const conflicts = (state?.conflicts ?? [])
    .filter((key) => !same(state!.draft[key], state!.base[key]))
    .map((key) => ({ key, mine: state!.draft[key], theirs: state!.base[key] }));
  const resolve = (key: string, keep: "mine" | "theirs") => setState((current) => {
    if (!current) return current;
    const draft: Fields = { ...current.draft };
    if (keep === "theirs") put(draft, key, current.base[key]);
    return { ...current, draft: draft as T, conflicts: current.conflicts.filter((item) => item !== key) };
  });
  return {
    draft: state?.draft ?? null,
    conflicts,
    /** Campos que a pessoa mudou neste formulário. */
    touched: state ? keysOf(state.base, state.draft).filter((key) => !same(state.base[key], state.draft[key])) : [],
    open: (value: T) => setState(opened(value)),
    close: () => setState(null),
    edit: (next: T | ((draft: T) => T)) => setState((current) => current
      ? { ...current, draft: typeof next === "function" ? next(current.draft) : next }
      : current),
    /** Depois de salvar: o que foi enviado passa a ser o ponto de partida. */
    saved: (value: T) => setState((current) => current ? { ...current, base: value, draft: { ...value }, conflicts: [] } : current),
    resolve,
  };
}

export const STALE_RECORD = "O registro mudou enquanto você editava. Confira os dois valores e salve de novo.";

/**
 * Antes de gravar, separa o que a pessoa mudou (`from` para `value`) do que ela só leu.
 * O que ela não mudou fica como está no registro. O que mudou dos dois lados é recusado.
 */
export function applyEditorBase<S extends { path: string[]; value: unknown; from?: unknown }>(record: Fields, sets: S[]): S[] {
  const result: S[] = [];
  for (const set of sets) {
    if (!("from" in set)) { result.push(set); continue; }
    let current: unknown = record;
    for (const key of set.path) current = (current as Fields | undefined)?.[key];
    if (set.path.length === 1 && set.path[0] === "values") {
      const before = (set.from ?? {}) as Fields, after = (set.value ?? {}) as Fields;
      const next: Fields = { ...(current as Fields | undefined) };
      let changed = false;
      for (const key of keysOf(before, after)) {
        if (same(before[key], after[key])) continue;
        if (!same(next[key], before[key]) && !same(next[key], after[key])) throw new Error(STALE_RECORD);
        put(next, key, after[key]); changed = true;
      }
      if (changed) result.push({ ...set, value: next });
      continue;
    }
    if (same(set.from, set.value)) continue;
    if (!same(current, set.from) && !same(current, set.value)) throw new Error(STALE_RECORD);
    result.push(set);
  }
  return result;
}
