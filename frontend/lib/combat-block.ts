import type { CombatBlock, FieldProvenance } from "./generated-content.ts";

export type CombatBlockRow = { key: string; label: string; value: string; status: string; reason: string };

const LEGACY_REASON = "Bloco salvo sem procedência.";

export function provenanceText(item: FieldProvenance | undefined): string {
  if (item?.status !== "conferido") return "pendente";
  return `${item.unofficial ? "conferido em tradução não oficial" : "conferido"}, ${item.source} p. ${item.page}`;
}

export function combatBlockRow(block: CombatBlock, key: string, label: string, value: string | number | boolean): CombatBlockRow {
  const item = block.provenance?.[key];
  return { key, label, value: String(value), status: provenanceText(item), reason: item ? item.reason ?? "" : LEGACY_REASON };
}

/**
 * Uma linha por número exibido. A iniciativa 0 de Shadowlords e de O Um Anel é marcador do projeto
 * e fica oculta; a ficha sem valor de Bloqueio aparece com "—".
 */
export function combatBlockRows(block: CombatBlock): CombatBlockRow[] {
  const marker = block.system === "shadowlords" || (block.system === "one_ring" && block.initiative === 0);
  const noParry = block.system === "one_ring" && block.defense === 0 && block.provenance?.defense?.status === "conferido";
  return [
    ...(marker ? [] : [combatBlockRow(block, "initiative", "Iniciativa", block.initiative)]),
    combatBlockRow(block, "health", block.health_label, block.health),
    combatBlockRow(block, "defense", block.defense_label, noParry ? "—" : block.defense),
    combatBlockRow(block, "attack", "Ataque", block.attack),
    combatBlockRow(block, "damage", "Dano", block.damage),
    ...Object.entries(block.stats).map(([key, value]) => combatBlockRow(block, `stats.${key}`, key.replaceAll("_", " "), value)),
  ];
}
