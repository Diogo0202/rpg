import { activeRangeCase, selectRangeRules } from "./creation-checks.ts";
import type { FieldValue, PriorityPoints, PriorityPool, SheetTemplate } from "./sheet-template.ts";

/**
 * Local mirror of backend/app/services/creation_rules.py (priority_points): the
 * wizard shows what is left while the API stays the authority. Free budgets can
 * be matched to groups in any order, so spending sorted high to low must cover
 * the budgets sorted high to low; freebies spent = sum of
 * (points spent - sum of budgets) x cost over the pools.
 */

type Values = Record<string, FieldValue>;

export function priorityRules(template: SheetTemplate): PriorityPoints[] {
  return (template.creation_rules ?? []).filter((rule): rule is PriorityPoints => rule.type === "priority_points");
}

const numeric = (value: FieldValue | undefined) => typeof value === "number" && Number.isFinite(value) ? value : 0;

export function poolBase(pool: PriorityPool, values: Values): number {
  const highest = (pool.base_from_highest ?? []).map((id) => numeric(values[id])).sort((a, b) => b - a);
  return (pool.base ?? 0) + (pool.base_from ?? []).reduce((sum, id) => sum + numeric(values[id]), 0)
    + highest.slice(0, pool.highest_count ?? 0).reduce((sum, value) => sum + value, 0);
}

function fieldBase(pool: PriorityPool, id: string, values: Values): number {
  const overrides = pool.base_overrides;
  const selected = overrides ? values[overrides.field] : undefined;
  return (overrides && typeof selected === "string" ? overrides.cases[selected]?.[id] : undefined) ?? poolBase(pool, values);
}

function permittedFields(pool: PriorityPool, values: Values): Set<string> {
  const allowed = pool.allowed;
  const primary = allowed ? values[allowed.field] : undefined;
  const extra = allowed?.extra;
  const secondary = extra ? values[extra.field] : undefined;
  return new Set([
    ...(allowed && typeof primary === "string" ? allowed.cases[primary] ?? [] : []),
    ...(extra && typeof secondary === "string" ? extra.cases[secondary] ?? [] : []),
  ]);
}

/** Fields the select's current value does not let rise above base; all of them while nothing is chosen. */
export function lockedFieldIds(template: SheetTemplate, values: Values): Set<string> {
  const locked = new Set<string>();
  for (const rule of priorityRules(template)) for (const pool of rule.pools) {
    if (!pool.allowed || pool.allowed.initial_only) continue;
    const permitted = permittedFields(pool, values);
    for (const group of pool.groups) for (const id of group.fields) if (!permitted.has(id)) locked.add(id);
  }
  if (template.system_key === "vampire-v20") for (const rule of selectRangeRules(template)) {
    for (const [id, range] of Object.entries(activeRangeCase(rule, values)?.ranges ?? {})) {
      if (range.min === 0 && range.max === 0) locked.add(id);
    }
  }
  return locked;
}

export type GroupTally = { label: string; spent: number; free: number; fieldIds: string[] };
export type PoolTally = { pool: PriorityPool; base: number; groups: GroupTally[]; shortfall: number; bonus: number; problems: string[] };
export type PriorityTally = { rule: PriorityPoints; pools: PoolTally[]; bonus: number; remaining: number; complete: boolean; problems: string[] };

export type PriorityChoices = Partial<Record<string, number[]>>;

export function choosePriority(current: number[], groupIndex: number, points: number): number[] {
  const next = [...current];
  const previousGroup = next.indexOf(points);
  if (previousGroup < 0 || next[groupIndex] === undefined) return next;
  next[previousGroup] = next[groupIndex];
  next[groupIndex] = points;
  return next;
}

export function tallyPriority(template: SheetTemplate, rule: PriorityPoints, values: Values, choices: PriorityChoices = {}): PriorityTally {
  const labels = new Map(template.fields.map((field) => [field.id, field.label]));
  const locked = lockedFieldIds(template, values);
  const pools: PoolTally[] = rule.pools.map((pool) => {
    const base = poolBase(pool, values);
    const problems: string[] = [];
    const spent = pool.groups.map((group) => group.fields.reduce((sum, id) => {
      const value = numeric(values[id]);
      const base = fieldBase(pool, id, values);
      if (!Number.isInteger(value)) problems.push(`${labels.get(id) ?? id} precisa ser inteiro`);
      else if (value < base) problems.push(`${labels.get(id) ?? id} fica abaixo de ${base}`);
      else if (locked.has(id) && value !== base) problems.push(`${labels.get(id) ?? id} não está disponível para esta escolha`);
      return sum + (value - base);
    }, 0));
    const allowed = pool.allowed;
    const initialFields = allowed?.initial_only ? permittedFields(pool, values) : null;
    const eligible = pool.initial_max == null && !allowed?.initial_only ? spent : pool.groups.map((group) => group.fields.reduce((sum, id) => {
      if (allowed?.initial_only && !initialFields?.has(id)) return sum;
      return sum + Math.max(0, Math.min(numeric(values[id]), pool.initial_max ?? Infinity) - fieldBase(pool, id, values));
    }, 0));
    if (pool.primary_choice) {
      const choice = pool.primary_choice;
      const selected = values[choice.field];
      const primary = typeof selected === "string" ? choice.options[selected] : undefined;
      const ratings = pool.groups.flatMap((group) => group.fields.map((id) => numeric(values[id])));
      if (!primary || locked.has(primary) || numeric(values[primary]) <= 0
          || numeric(values[primary]) < Math.max(0, ...ratings)) {
        problems.push(`${pool.label}: escolha um campo principal permitido com pontuação máxima`);
      }
    }
    // The i-th largest spending takes the i-th largest budget.
    const order = eligible.map((_, index) => index).sort((a, b) => eligible[b] - eligible[a]);
    const budgets = [...pool.budgets].sort((a, b) => b - a);
    const free = new Array<number>(spent.length).fill(0);
    order.forEach((groupIndex, rank) => { free[groupIndex] = budgets[rank] ?? 0; });
    const selected = choices[pool.id];
    if (selected) free.splice(0, free.length, ...selected);
    const shortfall = free.reduce((sum, need, index) => sum + Math.max(0, need - eligible[index]), 0);
    const total = spent.reduce((sum, value) => sum + value, 0);
    // Clamped: a pool still short of its budgets has bought nothing yet (the shortfall is reported on its own).
    const bonus = Math.max(0, total - pool.budgets.reduce((sum, value) => sum + value, 0)) * pool.cost;
    return {
      pool, base, shortfall, bonus, problems: [...new Set(problems)],
      groups: pool.groups.map((group, index) => ({ label: group.label, spent: spent[index], free: free[index], fieldIds: group.fields })),
    };
  });
  // V3 Merits cost freebies and Flaws add them, up to their cap (freebie_items).
  const items = freebieItemPoints(rule, values);
  const bonus = pools.reduce((sum, item) => sum + item.bonus, 0) + items.spent;
  const available = rule.freebies + items.earned;
  const exact = rule.exact !== false;
  const problems = pools.flatMap((item) => [
    ...item.problems,
    ...(item.shortfall ? [`${item.pool.label}: faltam ${item.shortfall} ${item.shortfall === 1 ? "ponto" : "pontos"} da distribuição inicial`] : []),
  ]);
  if (exact && bonus !== available) problems.push(bonus < available ? `Bônus: restam ${available - bonus} de ${available}` : `Bônus: ${bonus - available} a mais que os ${available} disponíveis`);
  else if (!exact && bonus > available) problems.push(`Bônus: ${bonus - available} a mais que os ${available} disponíveis`);
  for (const pair of rule.initial_equal ?? []) {
    if (numeric(values[pair.field]) !== numeric(values[pair.source])) {
      const message = `${labels.get(pair.field) ?? pair.field} deve começar igual a ${labels.get(pair.source) ?? pair.source}`;
      problems.push(message);
      pools.find((item) => item.pool.groups.some((group) => group.fields.includes(pair.source)))?.problems.push(message);
    }
  }
  return { rule, pools, bonus, remaining: available - bonus, complete: problems.length === 0, problems };
}

/** Same pattern as item_points in backend/app/services/creation_rules.py: "••" or a trailing number. */
const TRAILING_POINTS = /(?:^|[ (])([0-9]{1,2})\)? *$/;
function itemWorth(item: string): number {
  const dots = [...item].filter((char) => char === "•").length;
  if (dots) return dots;
  const match = TRAILING_POINTS.exec(item);
  return match ? Number(match[1]) : 0;
}
const collectionPoints = (value: FieldValue | undefined) => Array.isArray(value)
  ? value.reduce((sum, item) => sum + (typeof item === "string" ? itemWorth(item) : 0), 0) : 0;

/** Freebies the `spend` collections cost and the ones the `earn` collection adds (capped). */
export function freebieItemPoints(rule: PriorityPoints, values: Values): { spent: number; earned: number } {
  const spec = rule.freebie_items;
  if (!spec) return { spent: 0, earned: 0 };
  const spent = (spec.spend ?? []).reduce((sum, id) => sum + collectionPoints(values[id]), 0);
  const earned = spec.earn ? Math.min(spec.earn.max, collectionPoints(values[spec.earn.collection])) : 0;
  return { spent, earned };
}

/**
 * Field updates after a controlling value changed: fields whose base comes from
 * other fields keep the points bought above it (humanity follows virtues), and
 * fields the new selection locks fall back to their base.
 */
export function priorityPatch(template: SheetTemplate, before: Values, after: Values): Values {
  const patch: Values = {};
  const merged = { ...after };
  const locked = lockedFieldIds(template, after);
  for (const rule of priorityRules(template)) for (const pool of rule.pools) {
    for (const group of pool.groups) for (const id of group.fields) {
      const oldBase = fieldBase(pool, id, before);
      const newBase = fieldBase(pool, id, merged);
      const value = merged[id];
      if (locked.has(id)) {
        if (numeric(value) !== newBase) merged[id] = patch[id] = newBase;
      } else if (oldBase !== newBase && typeof value === "number") {
        merged[id] = patch[id] = Math.max(newBase, newBase + value - oldBase);
      }
    }
  }
  for (const rule of priorityRules(template)) for (const pair of rule.initial_equal ?? []) {
    if (numeric(before[pair.source]) !== numeric(merged[pair.source])) {
      patch[pair.field] = numeric(merged[pair.source]);
    }
  }
  return patch;
}
