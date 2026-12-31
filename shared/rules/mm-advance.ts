/**
 * The client side of backend/app/domain/mm_progression.py, for editors that write a sheet
 * without going through the API. Returns why the change is refused, or null. The database
 * repeats the check (20270115100600_mm_advance_guard.sql); mm-advance-cases.json covers all three.
 */
import { linearCheckTotal, linearLimitRules } from "./linear-limits.ts";
import type { FieldValue, LinearCheck, SheetTemplate } from "./sheet-template.ts";

type Values = Record<string, FieldValue>;

const POINTS_PER_LEVEL = 15;
const LIMIT_RULES = ["np_pericias", "np_defesas", "np_ataques"];

const numberOf = (value: FieldValue | undefined) => (typeof value === "number" ? value : 0);
const blank = (value: FieldValue | undefined) => (value === "" ? undefined : value);

/** By how much the change pushes the check further past its limit, or the new input problems it brings. */
function addedExcess(check: LinearCheck, allowance: number, before: Values, after: Values): number | string {
  const old = linearCheckTotal(check, before);
  const next = linearCheckTotal(check, after);
  // A term with a problem adds nothing to the total, so it cannot be let through as a saving.
  const added = next.problems.filter((problem) => !old.problems.includes(problem));
  for (const term of check.terms) {
    if (term.field !== undefined && blank(before[term.field]) !== blank(after[term.field])) {
      added.push(...linearCheckTotal({ ...check, terms: [term] }, after).problems);
    }
  }
  if (added.length) return `${check.label}: ${[...new Set(added)].join("; ")}.`;
  const limit = check.constant + allowance;
  const over = Math.max(0, next.total - limit);
  return over > Math.max(0, old.total - limit) ? over : 0;
}

function levelProblem(experience: number, before: Values, after: Values): string | null {
  const level = after.nivel_poder;
  if (level !== before.nivel_poder && typeof level === "number" && !Number.isInteger(level)) {
    return "O nível de poder precisa ser um número inteiro.";
  }
  const gained = (values: Values) => numberOf(values.nivel_poder) - numberOf(values.np_inicial);
  const [old, next] = [gained(before), gained(after)];
  if (next < 0 && next < old) return "O nível de poder não pode ficar abaixo do inicial.";
  if (POINTS_PER_LEVEL * next > experience && next > old) {
    return `Esse nível de poder pede ${POINTS_PER_LEVEL * next} pontos de poder ganhos.`;
  }
  return null;
}

/** `before` is the stored sheet: earned points come from it, never from the edit. */
export function mmAdvanceProblem(template: SheetTemplate, before: Values, after: Values): string | null {
  if (blank(before.np_inicial) !== blank(after.np_inicial)) return "O nível de poder inicial não muda depois da criação.";
  const experience = numberOf(before.experiencia);
  const level = levelProblem(experience, before, after);
  if (level) return level;
  const rules = new Map(linearLimitRules(template).map((rule) => [rule.id, rule]));
  const budget = rules.get("pp_orcamento")?.checks.find((check) => check.id === "total");
  if (budget) {
    // The budget is counted in half points, because 1 PP buys 2 skill ranks.
    const over = addedExcess(budget, 2 * experience, before, after);
    if (typeof over === "string") return over;
    if (over) return `Faltam ${String(over / 2).replace(".", ",")} pontos de poder para essa compra.`;
  }
  for (const check of LIMIT_RULES.flatMap((id) => rules.get(id)?.checks ?? [])) {
    const over = addedExcess(check, 0, before, after);
    if (typeof over === "string") return over;
    if (over) return `${check.label}: passou ${over} do limite do nível de poder.`;
  }
  return null;
}
