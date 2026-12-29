/** Listas com editor próprio no assistente. O assistente consulta este registro e nunca compara `system_key`. */
export type CollectionEditor = "mm-powers" | "mm-advantages" | "mm-conditions";

const EDITORS: Record<string, Record<string, CollectionEditor>> = {
  "mutantes-malfeitores": { poderes: "mm-powers", vantagens: "mm-advantages", condicoes: "mm-conditions" },
};

export function collectionEditor(systemKey: string | null | undefined, fieldId: string): CollectionEditor | null {
  return systemKey ? EDITORS[systemKey]?.[fieldId] ?? null : null;
}
