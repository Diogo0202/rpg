import type { CyberwareCategory, CyberwareEntry, CyberwarePicksRule, CyberwareInstall, FieldValue, SheetTemplate, WeightedBudgetRule } from "./sheet-template.ts";
import { cyberwareCategories } from "./sheet-template.ts";

// Same verdicts as backend/app/services/creation_rules.py (_cyberware_problems, weighted budget) and
// private.cyberware_violations / private.weighted_budget_violations in
// supabase/migrations/20261120120000_cyberware_picks.sql. Copied byte for byte to mobile/src/lib.

type Values = Record<string, FieldValue | undefined>;

export const CYBERWARE_CATEGORY_LABELS: Record<CyberwareCategory, string> = {
  moda: "Moda", neural: "Neural", optico: "Ciberóptica", audio: "Ciberaudição", interno: "Corpo interno",
  externo: "Corpo externo", membros: "Membros", borgware: "Borgware",
};
export const CYBERWARE_INSTALL_LABELS: Record<CyberwareInstall, string> = { shopping: "Shopping", clinica: "Clínica", hospital: "Hospital" };

/** "Remendo-19 (PH 7, 500eb, membros)" or "... (PH 7, 500eb, membros, requer Ciberbraço)". */
const HOMEBREW = /^(.+?) \(PH (\d{1,3}), (\d{1,7}) ?eb, ([a-z]+)(?:, requer ([^,()]+))?\)$/;

export function formatHomebrewImplant(entry: Pick<CyberwareEntry, "name" | "humanity_loss" | "cost" | "category" | "requires">): string {
  const requires = entry.requires?.trim() ? `, requer ${entry.requires.trim()}` : "";
  return `${entry.name.trim()} (PH ${entry.humanity_loss}, ${entry.cost}eb, ${entry.category}${requires})`;
}

export function parseHomebrewImplant(item: string): CyberwareEntry | null {
  const match = HOMEBREW.exec(item.trim());
  if (!match || !(cyberwareCategories as readonly string[]).includes(match[4]!)) return null;
  return {
    name: match[1]!.trim(), humanity_loss: Number(match[2]), cost: Number(match[3]), category: match[4] as CyberwareCategory,
    install: "clinica", requires: match[5]?.trim() || null,
  };
}

const key = (name: string) => name.trim().toLowerCase();

/** Where an implant sits on the body map: "Ciberbraço @ braco_esq". Items without a suffix have no place yet. */
const PLACEMENT = / @ ([a-z_]{2,40})$/;

export function splitPlacement(item: string): { name: string; region: string | null } {
  const match = PLACEMENT.exec(item.trim());
  return match ? { name: item.trim().slice(0, match.index).trim(), region: match[1]! } : { name: item.trim(), region: null };
}

/** Catalog entry for an item, or the homebrew it describes when the rule allows homebrew. The place suffix is ignored. */
export function implantEntry(rule: CyberwarePicksRule, item: string): CyberwareEntry | null {
  const { name } = splitPlacement(item);
  const listed = rule.catalog.find((entry) => key(entry.name) === key(name));
  if (listed) return listed;
  return rule.allow_homebrew ? parseHomebrewImplant(name) : null;
}

function number(value: FieldValue | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export type CyberwareStatus = {
  items: Array<{ item: string; entry: CyberwareEntry | null; granted: boolean }>;
  humanityLoss: number;
  expectedHumanity: number;
  cost: number;
  slots: Array<{ foundation: string; used: number; available: number }>;
  problems: string[];
};

/**
 * Humanity, price and slots of the implants in the rule's collection. `granted` are the items a package
 * puts on the sheet: they cost no eurobucks but still cost Humanity. Duplicates are allowed (two cybereyes).
 */
export function cyberwareStatus(rule: CyberwarePicksRule, values: Values, granted: string[] = []): CyberwareStatus {
  const raw = values[rule.collection];
  const list = Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  const freebies = [...granted];
  const items = list.map((item) => {
    const index = freebies.indexOf(splitPlacement(item).name);
    if (index >= 0) freebies.splice(index, 1);
    return { item, entry: implantEntry(rule, item), granted: index >= 0 };
  });
  const problems: string[] = [];
  const unknown = items.filter((entry) => !entry.entry).map((entry) => entry.item);
  if (unknown.length) {
    problems.push(`${unknown.join(", ")} fora do catálogo${rule.allow_homebrew ? " (implante criado usa o formato Nome (PH 7, 500eb, categoria))" : ""}`);
  }
  const known = items.filter((entry): entry is typeof entry & { entry: CyberwareEntry } => entry.entry !== null);
  const humanityLoss = known.reduce((sum, entry) => sum + entry.entry.humanity_loss, 0);
  const cost = known.filter((entry) => !entry.granted).reduce((sum, entry) => sum + entry.entry.cost, 0);
  const foundations = new Map<string, { available: number; used: number; label: string }>();
  for (const { entry } of known) {
    if (!entry.slots) continue;
    const current = foundations.get(key(entry.name)) ?? { available: 0, used: 0, label: entry.name };
    current.available += entry.slots;
    foundations.set(key(entry.name), current);
  }
  const missing = new Set<string>();
  for (const { entry } of known) {
    if (!entry.requires) continue;
    const foundation = foundations.get(key(entry.requires));
    if (!foundation) { missing.add(`${entry.name} pede ${entry.requires}`); continue; }
    foundation.used += entry.slot_cost ?? 1;
  }
  problems.push(...missing);
  for (const foundation of foundations.values()) {
    if (foundation.used > foundation.available) problems.push(`${foundation.label}: ${foundation.used} de ${foundation.available} espaços`);
  }
  const expectedHumanity = number(values[rule.humanity_from]) * rule.humanity_per_point - humanityLoss;
  if (values[rule.humanity_field] !== expectedHumanity) problems.push(`Humanidade deve ser ${expectedHumanity}`);
  if (typeof rule.budget === "number" && cost > rule.budget) problems.push(`os implantes custam ${cost}eb, o orçamento é ${rule.budget}eb`);
  return {
    items, humanityLoss, expectedHumanity, cost, problems,
    slots: [...foundations.values()].map((item) => ({ foundation: item.label, used: item.used, available: item.available })),
  };
}

/** Humanity each cyberware rule expects after a change; the wizards write it so the player never computes it. */
export function cyberwarePatch(template: SheetTemplate, values: Values, granted: Map<string, string[]> = new Map()): Record<string, number> {
  const patch: Record<string, number> = {};
  for (const rule of cyberwareRules(template)) {
    const expected = cyberwareStatus(rule, values, granted.get(rule.collection) ?? []).expectedHumanity;
    if (values[rule.humanity_field] !== expected) patch[rule.humanity_field] = expected;
  }
  return patch;
}

export function weightedBudgetSpent(rule: WeightedBudgetRule, values: Values): number | null {
  let spent = 0;
  for (const id of rule.fields) {
    const value = values[id] ?? 0;
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    spent += value * (rule.weights[id] ?? 1);
  }
  return spent;
}

export function weightedBudgetProblem(rule: WeightedBudgetRule, values: Values): string | null {
  const spent = weightedBudgetSpent(rule, values);
  if (spent === null) return "preencha todos os campos com números";
  if (spent > rule.budget || ((rule.exact ?? true) && spent !== rule.budget)) return `${spent} de ${rule.budget} pontos gastos`;
  return null;
}

export function cyberwareRules(template: SheetTemplate): CyberwarePicksRule[] {
  return (template.creation_rules ?? []).filter((rule): rule is CyberwarePicksRule => rule.type === "cyberware_picks");
}

export function weightedBudgetRules(template: SheetTemplate): WeightedBudgetRule[] {
  return (template.creation_rules ?? []).filter((rule): rule is WeightedBudgetRule => rule.type === "weighted_budget");
}
