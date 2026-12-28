"""Advancing a Mutants & Masterminds sheet: earned power points pay the purchases and the power level."""

from __future__ import annotations

from typing import Any

from app.domain.creation_rules import CreationRule, LinearCheck, LinearLimits, linear_check_total


POINTS_PER_LEVEL = 15
BUDGET_RULE = ("pp_orcamento", "total")
LIMIT_RULES = ("np_pericias", "np_defesas", "np_ataques")


def validate_mm_advance(rules: list[CreationRule], before: dict[str, Any], after: dict[str, Any]) -> None:
    """Refuse only what the change makes worse, so a sheet already out of bounds can still be played and fixed.

    Earned points come from `before`: the request never grants them to itself.
    """
    if after.get("np_inicial") != before.get("np_inicial"):
        raise ValueError("o nível de poder inicial não muda depois da criação")
    experience = before.get("experiencia") or 0
    _check_level(experience, before, after)
    linear = {rule.id: rule for rule in rules if isinstance(rule, LinearLimits)}
    budget_id, total_id = BUDGET_RULE
    if budget_id in linear:
        for check in linear[budget_id].checks:
            if check.id == total_id:
                # The budget is counted in half points, because 1 PP buys 2 skill ranks.
                over = _added_excess(check, 2 * experience, before, after)
                if over:
                    raise ValueError(f"faltam {f'{over / 2:g}'.replace('.', ',')} pontos de poder para essa compra")
    for rule_id in LIMIT_RULES:
        if rule_id in linear:
            for check in linear[rule_id].checks:
                over = _added_excess(check, 0, before, after)
                if over:
                    raise ValueError(f"{check.label}: passou {over} do limite do nível de poder")


def _check_level(experience: int | float, before: dict[str, Any], after: dict[str, Any]) -> None:
    level = after.get("nivel_poder")
    if level != before.get("nivel_poder") and level is not None and level != int(level):
        raise ValueError("o nível de poder precisa ser um número inteiro")

    def gained(values: dict[str, Any]) -> int | float:
        return (values.get("nivel_poder") or 0) - (values.get("np_inicial") or 0)

    old, new = gained(before), gained(after)
    if new < 0 and new < old:
        raise ValueError("o nível de poder não pode ficar abaixo do inicial")
    if POINTS_PER_LEVEL * new > experience and new > old:
        needed = f"{POINTS_PER_LEVEL * new:g}"
        raise ValueError(f"esse nível de poder pede {needed} pontos de poder ganhos")


def _added_excess(check: LinearCheck, allowance: int | float, before: dict[str, Any], after: dict[str, Any]) -> int | float:
    """By how much the change pushes the check further past its limit; 0 when it does not."""
    old_total, old_problems = linear_check_total(check, before)
    new_total, problems = linear_check_total(check, after)
    # A term with a problem adds nothing to the total, so it cannot be let through as a saving.
    added = [problem for problem in problems if problem not in old_problems]
    for term in check.terms:
        if term.field is not None and before.get(term.field) != after.get(term.field):
            added += linear_check_total(check.model_copy(update={"terms": [term]}), after)[1]
    if added:
        raise ValueError(f"{check.label}: {'; '.join(dict.fromkeys(added))}")
    limit = check.constant + allowance
    over = max(0, new_total - limit)
    return over if over > max(0, old_total - limit) else 0
