"""Ancilla e Sangue-Ralo (Companion, p. 66): `points_by` e `set_aside` em collection_points."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import TypeAdapter, ValidationError

from app.domain.creation_rules import CreationRule, evaluate_creation_rules
from app.domain.models import TemplateDraft

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "v5_companion_points.json").read_text(encoding="utf-8"))
RULES = TypeAdapter(list[CreationRule]).validate_python(FIXTURE["rules"])


def _field(field_id: str, kind: str, **extra: object) -> dict:
    return {"id": field_id, "label": field_id, "kind": kind, **extra}


def _draft(rules: list[dict]) -> TemplateDraft:
    fields = [_field("cla", "select", options=["Brujah", "Sangue-Ralo"]), _field("geracao", "number"),
              _field("recursos", "number"), _field("vantagens", "collection"), _field("defeitos", "collection")]
    return TemplateDraft.model_validate({"name": "V5 teste", "version": 1, "fields": fields, "creation_rules": rules})


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda case: case["name"])
def test_cases(case: dict) -> None:
    assert [item.rule_id for item in evaluate_creation_rules(RULES, case["values"])] == case["violated"]


def test_optional_keys_do_not_change_templates_saved_without_them() -> None:
    plain = [{key: value for key, value in rule.items() if key not in ("points_by", "set_aside")} for rule in FIXTURE["rules"]]
    dumped = [rule.model_dump(mode="json") for rule in _draft(plain).creation_rules]
    assert all("points_by" not in rule and "set_aside" not in rule for rule in dumped)
    kept = [rule.model_dump(mode="json") for rule in _draft(FIXTURE["rules"]).creation_rules]
    assert [(rule["points_by"], rule["set_aside"]) for rule in kept] == [(rule["points_by"], rule["set_aside"]) for rule in FIXTURE["rules"]]


@pytest.mark.parametrize("change", [
    {"points_by": {"field": "geracao", "bands": [{"min": 10, "max": 11, "add": {"recursos": 2}}]}},
    {"points_by": {"field": "geracao", "bands": [{"min": 10, "max": 11, "add": {"points": -2}}]}},
    {"points_by": {"field": "cla", "bands": [{"min": 10, "max": 11, "add": {"points": 2}}]}},
    {"set_aside": {"field": "geracao", "equals": ["x"], "names": ["y"], "min": 1, "max": 3}},
    {"set_aside": {"field": "cla", "equals": ["x"], "names": ["y"], "min": 3, "max": 1}},
    {"set_aside": {"field": "cla", "equals": ["x"], "names": ["y"], "min": 1, "max": 3, "same_count_as": "nenhuma"}},
])
def test_invalid_keys_are_refused(change: dict) -> None:
    with pytest.raises(ValidationError):
        _draft([{**FIXTURE["rules"][0], **change}, FIXTURE["rules"][1]])
