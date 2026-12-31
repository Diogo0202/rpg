"""Avanço de M&M: saldo de pontos de poder, nível de poder e limites, na função e no serviço."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any
from uuid import UUID

import httpx
import pytest

from app.adapters.outbound.supabase.errors import SHEET_RPC_ERRORS
from app.adapters.outbound.supabase.rest_client import _raise_for_table_status
from app.adapters.outbound.supabase.sheet_repository import SupabaseSheetRepository
from app.application.sheets.service import SheetService
from app.domain.errors import InvalidInput
from app.domain.mm_progression import validate_mm_advance
from app.domain.sheet_creation import approved_template_draft
from tests.support.fake_supabase import FakeSupabase


TEMPLATE = json.loads((Path(__file__).parent / "fixtures" / "mm_starter.json").read_text(encoding="utf-8"))
RULES = approved_template_draft({"schema": TEMPLATE}).creation_rules
SHEET_ID = UUID("00000000-0000-0000-0000-000000000010")

# NP 10 spending exactly 150 PP: 8 abilities at 5 (80), 10 skill ranks (5), 30 defense ranks (30),
# 5 PP of advantages and a 30 PP power.
HERO = {
    "nome": "Teste", "motivacao": "Teste", "np_inicial": 10, "nivel_poder": 10, "experiencia": 0,
    "forca": 5, "vigor": 5, "agilidade": 5, "destreza": 5, "luta": 5, "intelecto": 5, "prontidao": 5, "presenca": 5,
    "per_percepcao": 10, "esquiva": 8, "aparar": 8, "fortitude": 7, "vontade": 7,
    "vantagens": ["Iniciativa Aprimorada 5 (5)"], "poderes": ["Voo (30)"],
    "complicacoes": ["Motivacao", "Segredo"],
}


def hero(**changes: Any) -> dict[str, Any]:
    return {**HERO, **changes}


def check(before: dict[str, Any], after: dict[str, Any]) -> None:
    validate_mm_advance(RULES, before, after)


SHARED = json.loads((Path(__file__).parents[2] / "shared" / "rules" / "mm-advance-cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", SHARED["cases"], ids=[case["name"] for case in SHARED["cases"]])
def test_shared_case(case: dict[str, Any]) -> None:
    """Os mesmos casos do TypeScript e do pgTAP."""
    before = {**SHARED["base"], **case["before"]}
    after = {key: value for key, value in {**before, **case["after"]}.items() if key not in case.get("omit", [])}
    if case["refusal"] is None:
        check(before, after)
        return
    with pytest.raises(ValueError, match=f"(?i){case['refusal']}"):
        check(before, after)


def test_points_left_over_and_exact_spending_are_accepted() -> None:
    check(HERO, hero())
    check(HERO, hero(forca=4))
    check(hero(experiencia=2), hero(experiencia=2, forca=6))


def test_spending_past_the_balance_is_refused_by_half_a_point() -> None:
    with pytest.raises(ValueError, match="faltam 0,5 pontos de poder"):
        check(HERO, hero(per_percepcao=11))
    with pytest.raises(ValueError, match="faltam 1 pontos"):
        check(hero(experiencia=1), hero(experiencia=1, forca=6))


def test_initial_power_level_never_changes() -> None:
    for np_inicial in (11, 9, None):
        with pytest.raises(ValueError, match="inicial não muda"):
            check(HERO, hero(np_inicial=np_inicial))


def test_each_power_level_asks_for_15_earned_points() -> None:
    check(hero(experiencia=15), hero(experiencia=15, nivel_poder=11))
    with pytest.raises(ValueError, match="pede 15 pontos"):
        check(hero(experiencia=14), hero(experiencia=14, nivel_poder=11))
    with pytest.raises(ValueError, match="pede 30 pontos"):
        check(hero(experiencia=29), hero(experiencia=29, nivel_poder=12))
    with pytest.raises(ValueError, match="abaixo do inicial"):
        check(HERO, hero(nivel_poder=9, forca=0, vigor=0, agilidade=0, luta=0, prontidao=0))
    with pytest.raises(ValueError, match="número inteiro"):
        check(hero(experiencia=30), hero(experiencia=30, nivel_poder=10.5))


def test_the_request_does_not_grant_its_own_experience() -> None:
    with pytest.raises(ValueError, match="pontos de poder"):
        check(HERO, hero(experiencia=50, forca=6))
    with pytest.raises(ValueError, match="pede 15"):
        check(HERO, hero(experiencia=15, nivel_poder=11))


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"per_percepcao": 16}, "passou 1"),
        ({"esquiva": 11, "aparar": 5}, "passou 1"),
        ({"ataque_1_bonus": 11, "ataque_1_efeito": 10}, "passou 1"),
        ({"efeito_1_graduacao": 11}, "passou 1"),
    ],
)
def test_power_level_limits(changes: dict[str, Any], message: str) -> None:
    rich = hero(experiencia=14)
    with pytest.raises(ValueError, match=message):
        check(rich, {**rich, **changes})


def test_raising_the_power_level_opens_room_in_the_limits() -> None:
    rich = hero(experiencia=15)
    check(rich, {**rich, "nivel_poder": 11, "efeito_1_graduacao": 11})


def test_items_without_cost_and_fractions_are_not_free() -> None:
    with pytest.raises(ValueError, match="indique os pontos"):
        check(HERO, hero(poderes=["Voo"]))
    with pytest.raises(ValueError, match="número inteiro"):
        check(HERO, hero(forca=5.5))
    broken = hero(forca=5.5)
    with pytest.raises(ValueError, match="número inteiro"):
        check(broken, hero(forca=99.5))
    check(broken, hero())


def test_play_state_is_never_refused_even_when_out_of_bounds() -> None:
    broken = hero(per_percepcao=40, poderes=["Voo (90)", "Sem custo"], nivel_poder=13)
    check(broken, {**broken, "dano_penalidade": 3, "condicoes": ["Atordoado"], "notas": "x", "nome": "Outro"})


def test_an_out_of_bounds_sheet_may_improve_but_not_get_worse_elsewhere() -> None:
    broken = hero(per_percepcao=20)
    check(broken, hero(per_percepcao=18))
    with pytest.raises(ValueError):
        check(broken, hero(per_percepcao=21))
    with pytest.raises(ValueError, match="passou 1"):
        check(broken, hero(per_percepcao=10, efeito_1_graduacao=11))


def save(stored: dict[str, Any], values: dict[str, Any]) -> FakeSupabase:
    def respond(method: str, path: str, params: Any, payload: Any) -> list[dict[str, Any]]:
        if path == "character_sheets" and method == "GET":
            return [{"id": str(SHEET_ID), "campaign_id": str(SHEET_ID), "template_id": str(SHEET_ID), "values": stored}]
        if path == "system_templates":
            return [{"id": str(SHEET_ID), "schema": TEMPLATE}]
        return [{"id": str(SHEET_ID), "version": 2}]

    supabase = FakeSupabase(on_request=respond)
    service = SheetService(identity=supabase, sheets=SupabaseSheetRepository(supabase))
    asyncio.run(service.update_sheet(SHEET_ID, 1, {"values": values}))
    return supabase


def test_service_saves_an_allowed_advance_and_refuses_the_rest() -> None:
    rich = hero(experiencia=2)
    saved = save(rich, hero(experiencia=2, forca=6))
    assert saved.requests[-1].method == "PATCH"
    with pytest.raises(InvalidInput, match="faltam 1 pontos"):
        save(rich, hero(experiencia=999, forca=7, vigor=4, per_percepcao=12))


def test_a_database_refusal_keeps_the_rule_text() -> None:
    """O ajuste atômico só é conferido pelo banco; a mensagem da regra precisa chegar à pessoa."""
    refusal = {"code": "23514", "hint": "rpg.rule", "message": "esse nível de poder pede 15 pontos de poder ganhos"}
    assert SHEET_RPC_ERRORS.translate(400, refusal) == (InvalidInput, refusal["message"])
    with pytest.raises(InvalidInput, match="pede 15 pontos"):
        _raise_for_table_status(httpx.Response(400, json=refusal), has_payload=True)
    other = {"code": "23514", "message": "field x would leave its allowed range"}
    assert SHEET_RPC_ERRORS.translate(400, other) == (InvalidInput, "valor sairia do limite permitido")
