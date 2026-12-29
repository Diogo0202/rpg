"use client";

import { linearCheckStatus, linearLimitRules } from "../../../shared/rules/linear-limits";
import type { FieldValue, LinearCheck, SheetTemplate } from "../../../shared/rules/sheet-template";
import styles from "./mm-editors.module.css";

const SHOWN = 4;
// O rótulo pode explicar a escala interna entre parênteses; aqui a conta já sai em pontos reais.
const format = (value: number) => value.toLocaleString("pt-BR");

/** Orçamento é a checagem de igualdade que soma listas; o peso delas diz quanto vale 1 ponto na conta. */
function budgetUnit(check: LinearCheck): number {
  return check.relation === "equal" ? Math.abs(check.terms.find((term) => term.collection)?.weight ?? 0) : 0;
}

/** Resumo fixo das regras `linear_limits`: pontos gastos, total e limites estourados. */
export function LinearBudget({ template, values }: { template: SheetTemplate; values: Record<string, FieldValue> }) {
  const rules = linearLimitRules(template);
  if (!rules.length) return null;
  const labels = new Map(template.fields.map((field) => [field.id, field.label]));
  const checks = rules.flatMap((rule) => rule.checks);
  const budgets = checks.filter((check) => budgetUnit(check) > 0).map((check) => {
    const unit = budgetUnit(check);
    const spent = linearCheckStatus({ ...check, terms: check.terms.filter((term) => term.weight > 0) }, values, labels);
    const income = linearCheckStatus({ ...check, terms: check.terms.filter((term) => term.weight < 0) }, values, labels);
    return { check, spent: spent.total / unit, total: (check.constant - income.total) / unit, problems: spent.problems };
  });
  const broken = [
    ...budgets.flatMap((budget) => budget.problems),
    ...checks.filter((check) => !budgetUnit(check)).flatMap((check) => {
      const status = linearCheckStatus(check, values, labels);
      if (status.ok) return [];
      if (status.problems.length) return status.problems;
      return [check.relation === "max" ? `${check.label}: ${format(status.excess)} acima do limite` : `${check.label}: não confere`];
    }),
  ];
  const unique = [...new Set(broken)];
  return <div className={styles.budget} role="status" aria-live="polite">
    {budgets.map(({ check, spent, total }) => <p className={`${styles.total} ${spent > total ? styles.over : ""}`} key={check.id}>
      <span>{check.label.replace(/\s*\([^)]*\)$/, "")}</span>
      <span><strong>{format(spent)} / {format(total)}</strong> {spent > total ? `passou ${format(spent - total)}` : spent < total ? `restam ${format(total - spent)}` : "completo"}</span>
    </p>)}
    {unique.length > 0 && <ul aria-label="Limites estourados">
      {unique.slice(0, SHOWN).map((problem) => <li key={problem}>{problem}</li>)}
      {unique.length > SHOWN && <li>e mais {unique.length - SHOWN}</li>}
    </ul>}
  </div>;
}
