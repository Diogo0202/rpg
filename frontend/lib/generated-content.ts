/**
 * Details the generators write only for the narrator. world_entities is read by
 * every campaign member, so these keys never reach the saved body. The hooks
 * repeat the secret or the weakness in their text, so they go too.
 */
export const NARRATOR_ONLY_DETAILS = ["secret", "story_hook", "weakness", "encounter_hook", "hook", "combat_block"] as const;

/** GER-05: situação de um número do bloco. */
export type FieldProvenance = { status: "conferido" | "pendente"; source: string | null; page: number | null; reason: string | null; unofficial?: boolean };

/** GER-05: bloco de combate devolvido pela API. Blocos antigos não têm `provenance`. */
export type CombatBlock = {
  system: string; system_label: string; tier: string; tier_label: string; seed: number;
  initiative: number; initiative_rule: string; health: number; health_label: string;
  defense: number; defense_label: string; attack: string; damage: string;
  stats: Record<string, number | string | boolean>; abilities: string[];
  needs_book_check: boolean; review_note: string; provenance?: Record<string, FieldProvenance>;
};

export function combatBlockOf(details: Record<string, unknown>): CombatBlock | null {
  const block = details.combat_block;
  if (!block || typeof block !== "object" || Array.isArray(block)) return null;
  const value = block as Partial<CombatBlock>;
  return typeof value.initiative === "number" && typeof value.health === "number" && typeof value.system === "string" ? value as CombatBlock : null;
}

export function narratorOnlyDetails(details: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(NARRATOR_ONLY_DETAILS.filter((key) => key in details).map((key) => [key, details[key]]));
}

export function publicGeneratedEntry<T extends { details: Record<string, unknown> }>(entry: T): T {
  const details = Object.fromEntries(Object.entries(entry.details).filter(([key]) => !(NARRATOR_ONLY_DETAILS as readonly string[]).includes(key)));
  return { ...entry, details };
}

// Chaves do gerador (content_generator.py) e dos rascunhos de IA (DRAFT_MODELS).
const DETAIL_LABELS: Record<string, string> = {
  role: "Função", goal: "Objetivo", secret: "Segredo", mannerism: "Maneirismo", first_impression: "Primeira impressão",
  story_hook: "Gancho", threat_level: "Ameaça (escala própria do gerador, 1 a 5)", tactic: "Tática", weakness: "Fraqueza",
  durability: "Durabilidade", pressure: "Pressão", mobility: "Mobilidade", encounter_hook: "Gancho do encontro",
  item_type: "Tipo", quality: "Qualidade", effect: "Efeito", cost_or_limit: "Custo ou limite", appearance: "Aparência",
  motivation: "Motivação", voice: "Voz", hook: "Gancho", threat: "Ameaça", tactics: "Táticas", origin: "Origem",
  narrative_effect: "Efeito narrativo",
};

export type DetailRow = { key: string; label: string; value: string };

/** Linhas da prévia: abre combat_profile e deixa o bloco de combate para o quadro dele. */
export function detailRows(details: Record<string, unknown>, kind: string): DetailRow[] {
  return Object.entries(details).flatMap(([key, value]): DetailRow[] => {
    if (key === "combat_block" || value === null || value === undefined) return [];
    if (typeof value === "object") return detailRows(value as Record<string, unknown>, kind);
    const label = key === "role" && kind === "npc" ? "Ofício" : DETAIL_LABELS[key] ?? key;
    return [{ key, label, value: String(value) }];
  });
}
