"""`min_filled`: texto mínimo na criação (Convicção do V5, Companion, p. 66)."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from uuid import uuid4

import pytest
from pydantic import TypeAdapter, ValidationError

from app.application.sheets.service import SheetService
from app.domain.creation_rules import CreationRule, evaluate_creation_rules
from app.domain.models import TemplateDraft

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "min_filled.json").read_text(encoding="utf-8"))
RULES = TypeAdapter(list[CreationRule]).validate_python(FIXTURE["rules"])
TARGETS = ["conviccao_1", "conviccao_2", "conviccao_3", "pedra_toque_1", "pedra_toque_2"]


def _schema(rules: list[dict]) -> dict:
    fields = [{"id": field_id, "label": field_id, "kind": "text"} for field_id in TARGETS]
    fields.append({"id": "geracao", "label": "geracao", "kind": "number"})
    return {"name": "V5 teste", "version": 1, "fields": fields, "creation_rules": rules}


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda case: case["name"])
def test_cases(case: dict) -> None:
    violations = evaluate_creation_rules(RULES, case["values"])
    assert [item.rule_id for item in violations] == case["violated"]
    for item in violations:
        rule = next(rule for rule in FIXTURE["rules"] if rule["id"] == item.rule_id)
        assert item.fields == rule["targets"]
        assert item.message == f"{rule['label']}: preencha ao menos {rule['min']}"


def test_the_fixture_rules_are_accepted_by_a_template() -> None:
    dumped = [rule.model_dump(mode="json") for rule in TemplateDraft.model_validate(_schema(FIXTURE["rules"])).creation_rules]
    assert dumped == FIXTURE["rules"]


@pytest.mark.parametrize("change", [
    {"targets": ["conviccao_1", "nao_existe"]},
    {"targets": ["conviccao_1", "geracao"]},
    {"targets": ["conviccao_1", "conviccao_1"]},
    {"targets": []},
    {"min": 0},
    {"min": 4},
    {"fields": ["geracao"]},
])
def test_invalid_rules_are_refused(change: dict) -> None:
    with pytest.raises(ValidationError):
        TemplateDraft.model_validate(_schema([{**FIXTURE["rules"][0], **change}]))


class _Identity:
    async def current_user_id(self):
        return uuid4()


class _Sheets:
    """Uma ficha gravada antes da regra, sem Convicção."""

    def __init__(self) -> None:
        self.row = {"id": str(uuid4()), "campaign_id": str(uuid4()), "template_id": str(uuid4()), "version": 1, "values": {"geracao": 13}}

    async def sheet(self, _sheet_id):
        return self.row

    async def approved_template(self, _campaign_id, _template_id):
        return {"name": "V5 teste", "version": 1, "schema": _schema(FIXTURE["rules"])}

    async def update_sheet(self, _sheet_id, _expected_version, changes):
        self.row = {**self.row, **changes, "version": 2}
        return self.row


def test_a_saved_sheet_without_convictions_still_opens_and_saves() -> None:
    service = SheetService(_Identity(), _Sheets())
    sheet_id = uuid4()

    async def run() -> dict:
        assert (await service.get_sheet(sheet_id))["values"] == {"geracao": 13}
        return await service.update_sheet(sheet_id, 1, {"values": {"geracao": 12}})

    assert asyncio.run(run())["values"] == {"geracao": 12}
