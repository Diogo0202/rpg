import catalog from "./catalog.json" with { type: "json" };

export function v20PowerReferences(collection: "poderes" | "rituais", values: Record<string, unknown>) {
  const kind = collection === "poderes" ? "poder" : "ritual";
  return catalog.entries.flatMap((entry) => {
    if (entry.kind !== kind || !("level" in entry) || !("discipline" in entry) || !entry.level || !entry.discipline) return [];
    const rating = values["disc_" + entry.discipline];
    if (typeof rating !== "number" || rating < entry.level) return [];
    return [`${entry.label} (${entry.summary.replace(/\.$/, "")} · V20 básico, p. ${entry.page})`];
  }).sort((a, b) => a.localeCompare(b, "pt-BR"));
}
