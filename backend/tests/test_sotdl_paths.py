"""Benefícios de trilha do SotDL: mesmos casos do TypeScript."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from uuid import UUID

import pytest

from app.application.sheets.service import SheetService
from app.domain.sotdl_paths import PATH_ROWS, advance_sotdl

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "sotdl_paths.json").read_text(encoding="utf-8"))


def test_python_table_matches_the_shared_cases() -> None:
    rows = [{**row._asdict(), "talents": None if row.talents is None else list(row.talents)} for row in PATH_ROWS]
    assert rows == FIXTURE["table"]


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda case: case["name"])
def test_advance(case: dict) -> None:
    values, reminders = advance_sotdl(case["before"], case["after"])
    assert values == case["expected"]
    assert reminders == case["reminders"]
    assert advance_sotdl(case["before"], values)[0] == case["expected"]


def test_update_sheet_stores_the_path_numbers() -> None:
    """A API grava os números do nível, e não só devolve o que o cliente mandou."""
    fields = [{"id": "nivel", "label": "Nível", "kind": "number"},
              {"id": "trilha_novato", "label": "Novato", "kind": "text"},
              {"id": "trilha_especialista", "label": "Trilha", "kind": "text"},
              {"id": "bonus_saude", "label": "Bônus de Saúde", "kind": "number"},
              {"id": "poder", "label": "Poder", "kind": "number"},
              {"id": "talentos", "label": "Talentos", "kind": "collection"}]
    stored = {"nivel": 2, "trilha_novato": "Guerreiro", "trilha_especialista": "Elementalist", "bonus_saude": 4, "poder": 0, "talentos": []}
    saved: dict = {}

    class Identity:
        async def current_user_id(self) -> UUID:
            return UUID(int=1)

    class Sheets:
        async def sheet(self, sheet_id):
            return {"campaign_id": str(UUID(int=2)), "template_id": str(UUID(int=3)), "values": stored}

        async def approved_template(self, campaign_id, template_id):
            return {"schema": {"system_key": "shadow-demon-lord", "fields": fields}}

        async def update_sheet(self, sheet_id, expected_version, changes):
            saved.update(changes)
            return {"id": str(sheet_id), **changes}

    service = SheetService(Identity(), Sheets())
    asyncio.run(service.update_sheet(UUID(int=4), 1, {"values": {**stored, "nivel": 3}}))
    assert saved["values"]["bonus_saude"] == 6
    assert saved["values"]["poder"] == 1
    assert saved["values"]["talentos"] == ["Elemental Attunement"]
