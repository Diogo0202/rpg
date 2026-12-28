import type { FieldValue, LinearCheck, LinearLimitsRule, SheetTemplate } from "../../../../../shared/rules/sheet-template.ts";
import { linearCheckStatus, linearCheckTotal, linearLimitProblems, linearLimitRules } from "../../../../../shared/rules/linear-limits.ts";

type Values = Record<string, FieldValue>;

const amount = (value: number) => String(value).replace(".", ",");
const termId = (term: LinearCheck["terms"][number]) => term.collection ?? term.field;

/** An exact total over collections with a negative side is a budget: spent against available. */
function isBudget(check: LinearCheck) {
  return check.relation === "equal" && check.terms.some((term) => term.collection !== undefined) && check.terms.some((term) => term.weight < 0);
}

function budgetLine(check: LinearCheck, values: Values): string {
  // M&M doubles every term so half points stay whole; the collection weight is the price of 1 point.
  const unit = Math.abs(check.terms.find((term) => term.collection !== undefined)?.weight ?? 1) || 1;
  const sum = (sign: 1 | -1) => linearCheckTotal({ ...check, terms: check.terms.filter((term) => Math.sign(term.weight) === sign) }, values).total;
  const spent = sum(1) / unit;
  const available = (check.constant - sum(-1)) / unit;
  const left = available - spent;
  const state = left === 0 ? "fechado" : left > 0 ? `restam ${amount(left)}` : `passou ${amount(-left)}`;
  // A note about the doubled count does not fit a line told in real points.
  const label = unit > 1 ? check.label.replace(/ \([^)]*\)$/, "") : check.label;
  return `${label}: ${amount(spent)} de ${amount(available)} · ${state}`;
}

function checkMessages(rule: LinearLimitsRule, check: LinearCheck, values: Values, labels: Map<string, string>): string[] {
  const status = linearCheckStatus(check, values, labels);
  if (status.ok) return [];
  if (isBudget(check) && !status.problems.length) return [`${budgetLine(check, values)}.`];
  return linearLimitProblems({ ...rule, checks: [check] }, values, labels);
}

/** The whole rule for review and save, with budgets told in real points. */
export function linearBudgetProblems(template: SheetTemplate, values: Values): string[] {
  const labels = new Map(template.fields.map((field) => [field.id, field.label]));
  return linearLimitRules(template).flatMap((rule) => rule.checks.flatMap((check) => checkMessages(rule, check, values, labels)));
}

/** Budgets and broken limits of the fields on this step; without `fieldIds`, of the whole sheet. */
export function LinearBudget({ template, values, fieldIds }: { template: SheetTemplate; values: Values; fieldIds?: string[] | undefined }) {
  const labels = new Map(template.fields.map((field) => [field.id, field.label]));
  const ids = fieldIds && new Set(fieldIds);
  const budgets: Array<{ key: string; text: string; over: boolean }> = [];
  const broken: string[] = [];
  for (const rule of linearLimitRules(template)) {
    for (const check of rule.checks) {
      const here = ids ? check.terms.filter((term) => ids.has(termId(term))).length : check.terms.length;
      if (!here) continue;
      const status = linearCheckStatus(check, values, labels);
      if (isBudget(check)) {
        budgets.push({ key: `${rule.id}-${check.id}`, text: budgetLine(check, values), over: status.excess > 0 });
        if (status.problems.length) broken.push(...checkMessages(rule, check, values, labels));
      } else if (check.relation === "max" || here === check.terms.length) {
        broken.push(...checkMessages(rule, check, values, labels));
      }
    }
  }
  if (!budgets.length && !broken.length) return null;
  return (
    <div className="parchment-inset mb-3 min-w-0 break-words p-3 text-sm text-ink" role="status" aria-live="polite" aria-label="Orçamento e limites">
      {budgets.map((line) => <p key={line.key} className={`font-semibold ${line.over ? "text-destructive" : ""}`}>{line.text}</p>)}
      {broken.length > 0 && <ul className="mt-1 list-disc pl-5 text-destructive">{broken.map((message) => <li key={message}>{message}</li>)}</ul>}
    </div>
  );
}
