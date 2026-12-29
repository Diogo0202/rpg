import { itemPoints } from "./creation-grants.ts";
import type { FieldValue, LinearCheck, LinearLimitsRule, LinearTerm, SheetTemplate } from "./sheet-template.ts";

/**
 * linear_limits: weighted budgets and caps (M&M power level), mirroring
 * backend/app/domain/creation_rules.py and the SQL check. The import of
 * creation-grants is circular; keep it used inside functions only.
 */

type Values = Record<string, FieldValue>;
type Labels = Map<string, string>;

export type LinearCheckStatus = { total: number; constant: number; ok: boolean; excess: number; problems: string[] };

export function linearLimitRules(template: SheetTemplate): LinearLimitsRule[] {
  return (template.creation_rules ?? []).filter((rule): rule is LinearLimitsRule => rule.type === "linear_limits");
}

const termId = (term: LinearTerm) => term.collection ?? term.field;

/** Missing or null is 0; anything else that cannot be summed is a problem, never a silent 0. */
export function linearCheckTotal(check: LinearCheck, values: Values, labels: Labels = new Map()): { total: number; problems: string[] } {
  let total = 0;
  const problems: string[] = [];
  for (const term of check.terms) {
    const id = termId(term);
    const name = labels.get(id) ?? id;
    // The web form keeps a cleared number as "", which it drops before saving.
    const raw = values[id] === "" ? undefined : values[id];
    const value: unknown = raw ?? (term.collection === undefined ? 0 : []);
    if (term.collection === undefined) {
      if (Number.isInteger(value)) total += term.weight * (value as number);
      else problems.push(`${name} precisa ser um número inteiro`);
    } else if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
      problems.push(`${name} precisa ser uma lista de textos`);
    } else {
      for (const item of value as string[]) {
        const points = itemPoints(item);
        if (points) total += term.weight * points;
        else problems.push(`${name}: "${item}" está sem custo (termine com os pontos, como (2))`);
      }
    }
  }
  return { total, problems };
}

export function linearCheckStatus(check: LinearCheck, values: Values, labels?: Labels): LinearCheckStatus {
  const { total, problems } = linearCheckTotal(check, values, labels);
  const excess = total - check.constant;
  const ok = problems.length === 0 && (check.relation === "max" ? excess <= 0 : excess === 0);
  return { total, constant: check.constant, ok, excess, problems };
}

function amountMessage(check: LinearCheck, excess: number): string {
  if (excess > 0) return `${check.label}: passou ${excess} do limite.`;
  return `${check.label}: falta${excess < -1 ? "m" : ""} ${-excess}.`;
}

/** The whole rule, one message per violated check: for review and save. */
export function linearLimitProblems(rule: LinearLimitsRule, values: Values, labels: Labels): string[] {
  return rule.checks.flatMap((check) => {
    const status = linearCheckStatus(check, values, labels);
    if (status.ok) return [];
    return [status.problems.length ? `${check.label}: ${status.problems.join("; ")}.` : amountMessage(check, status.excess)];
  });
}

/**
 * What a partial wizard step may refuse. A cap blocks as soon as the step holds one of its
 * terms; an exact total waits until the step holds all of them, or a budget spread over
 * several steps would never let the player reach the later ones.
 */
export function linearStepProblems(rule: LinearLimitsRule, values: Values, labels: Labels, fieldIds: Set<string>): string[] {
  const problems = new Set<string>();
  for (const check of rule.checks) {
    const here = check.terms.filter((term) => fieldIds.has(termId(term)));
    if (!here.length) continue;
    const status = linearCheckStatus(check, values, labels);
    if (status.problems.length) {
      for (const problem of linearCheckTotal({ ...check, terms: here }, values, labels).problems) problems.add(`${rule.label}: ${problem}.`);
    } else if (!status.ok && (check.relation === "max" || here.length === check.terms.length)) {
      problems.add(amountMessage(check, status.excess));
    }
  }
  return [...problems];
}
