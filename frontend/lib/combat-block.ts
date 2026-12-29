import type { CombatBlock, FieldProvenance } from "./generated-content.ts";

export type CombatBlockRow = { key: string; label: string; value: string; status: string; reason: string };

const LEGACY_REASON = "Bloco salvo sem procedência.";

export function provenanceText(item: FieldProvenance | undefined): string {
  return item?.status === "conferido" ? `conferido, ${item.source} p. ${item.page}` : "pendente";
}

export function combatBlockRow(block: CombatBlock, key: string, label: string, value: string | number | boolean): CombatBlockRow {
  const item = block.provenance?.[key];
  return { key, label, value: String(value), status: provenanceText(item), reason: item ? item.reason ?? "" : LEGACY_REASON };
}

/** Uma linha por número exibido. Shadowlords não tem valor de iniciativa. */
export function combatBlockRows(block: CombatBlock): CombatBlockRow[] {
  return [
    ...(block.system === "shadowlords" ? [] : [combatBlockRow(block, "initiative", "Iniciativa", block.initiative)]),
    combatBlockRow(block, "health", block.health_label, block.health),
    combatBlockRow(block, "defense", block.defense_label, block.defense),
    combatBlockRow(block, "attack", "Ataque", block.attack),
    combatBlockRow(block, "damage", "Dano", block.damage),
    ...Object.entries(block.stats).map(([key, value]) => combatBlockRow(block, `stats.${key}`, key.replaceAll("_", " "), value)),
  ];
}
