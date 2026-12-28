from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.adapters.inbound.http.auth import require_signed_in_user
from app.adapters.inbound.http.system_rolls import router
from app.domain import system_rolls
from app.domain.shadowlords import SHADOWLORDS_CURSES, shadowlords_curse
from app.domain.system_rolls import (
    ShadowlordsOracleRequest,
    ShadowlordsRollRequest,
    ShadowlordsTestRequest,
    roll_shadowlords,
    roll_shadowlords_oracle,
    roll_shadowlords_spell,
)

BANDS = [11, 13, 15, 21, 23, 25, 31, 33, 35, 41, 43, 45, 51, 53, 55, 61, 63, 65]


@pytest.fixture
def client():
    test_app = FastAPI()
    test_app.include_router(router)
    test_app.dependency_overrides[require_signed_in_user] = lambda: None
    with TestClient(test_app) as test_client:
        yield test_client


def force_faces(monkeypatch: pytest.MonkeyPatch, faces: list[int]) -> None:
    """Faces do d6 na ordem em que o servidor as sorteia; sobra ou falta de dado quebra o teste."""
    rolls = iter(faces)

    def randbelow(bound: int) -> int:
        assert bound == 6
        return next(rolls) - 1

    monkeypatch.setattr(system_rolls.secrets, "randbelow", randbelow)


@pytest.mark.parametrize(("faces", "total", "success", "missing", "verdict"), [
    ([4, 4, 4], 12, False, 1, "Falha"),
    ([5, 4, 4], 13, True, 0, "Sucesso"),
])
def test_difficulty_13_succeeds_on_a_tie(monkeypatch, faces, total, success, missing, verdict) -> None:
    force_faces(monkeypatch, faces)
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=0))
    assert result.dice == faces
    assert (result.total, result.target, result.success, result.missing, result.verdict) == (
        total, 13, success, missing, verdict)
    assert (result.damage_dice, result.damage_total, result.potential_damage) == ([], None, None)


def test_skill_boons_and_banes_add_one_each(monkeypatch) -> None:
    force_faces(monkeypatch, [3, 3, 3])
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=2, skilled=True, boons=3, banes=1))
    assert (result.skill_bonus, result.situational, result.total, result.missing) == (1, 2, 14, 0)
    force_faces(monkeypatch, [4, 4, 4])
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=1, banes=3))
    assert (result.skill_bonus, result.situational, result.total, result.success, result.missing) == (
        0, -3, 10, False, 3)


@pytest.mark.parametrize(("faces", "modifier"), [([1, 1, 1], 10), ([6, 6, 6], -6)])
def test_natural_extremes_have_no_special_effect(monkeypatch, faces, modifier) -> None:
    force_faces(monkeypatch, faces)
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=modifier))
    assert result.success is (sum(faces) + modifier >= 13)
    assert result.verdict in {"Sucesso", "Falha"}


def test_damage_has_a_minimum_of_one(monkeypatch) -> None:
    force_faces(monkeypatch, [5, 5, 5, 2])
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=0, damage_dice=1, damage_modifier=-6))
    assert (result.damage_dice, result.damage_total, result.potential_damage) == ([2], 1, 1)


def test_damage_sums_dice_and_modifier(monkeypatch) -> None:
    force_faces(monkeypatch, [5, 5, 5, 3, 4, 2])
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=0, damage_dice=3, damage_modifier=1))
    assert (result.damage_dice, result.damage_total, result.potential_damage) == ([3, 4, 2], 10, 10)


def test_failed_attack_keeps_only_the_potential_damage(monkeypatch) -> None:
    force_faces(monkeypatch, [1, 2, 3, 6, 6])
    result = roll_shadowlords(ShadowlordsRollRequest(modifier=0, damage_dice=2, damage_modifier=2))
    assert (result.success, result.missing, result.damage_total, result.potential_damage) == (False, 7, None, 14)


@pytest.mark.parametrize("low", BANDS)
def test_spell_failure_draws_every_curse_band(monkeypatch, low: int) -> None:
    for roll in (low, low + 1):
        force_faces(monkeypatch, [1, 1, 1, *divmod(roll, 10)])
        result = roll_shadowlords_spell(ShadowlordsTestRequest(modifier=0))
        band = SHADOWLORDS_CURSES[BANDS.index(low)]
        assert result.curse.model_dump() == {"roll": roll, "min": low, "max": low + 1, "effect": band["effect"]}


def test_curse_table_covers_the_36_results_of_d66() -> None:
    assert [item["min"] for item in SHADOWLORDS_CURSES] == BANDS
    assert all(item["max"] == item["min"] + 1 and item["page"] == 61 and item["effect"] for item in SHADOWLORDS_CURSES)
    for roll in (tens * 10 + units for tens in range(1, 7) for units in range(1, 7)):
        assert shadowlords_curse(roll).roll == roll


def test_curse_table_matches_the_shared_catalog() -> None:
    fixture = Path(__file__).parent / "fixtures/shadowlords_curses.json"
    assert json.loads(fixture.read_text(encoding="utf-8")) == list(SHADOWLORDS_CURSES)


def test_successful_spell_has_no_curse_and_rolls_only_three_dice(monkeypatch) -> None:
    force_faces(monkeypatch, [6, 6, 1])
    result = roll_shadowlords_spell(ShadowlordsTestRequest(modifier=0))
    assert result.success is True and result.curse is None
    assert "damage_total" not in result.model_dump()


@pytest.mark.parametrize(("die", "outcome", "verdict"), [
    (1, "yes", "Sim"), (3, "yes", "Sim"), (4, "no", "Não"), (6, "no", "Não"),
])
def test_yes_no_oracle(monkeypatch, die, outcome, verdict) -> None:
    force_faces(monkeypatch, [die])
    result = roll_shadowlords_oracle(ShadowlordsOracleRequest(kind="yes_no"))
    assert (result.die, result.outcome, result.verdict) == (die, outcome, verdict)


def test_golden_rule_reports_the_face(monkeypatch) -> None:
    force_faces(monkeypatch, [5])
    result = roll_shadowlords_oracle(ShadowlordsOracleRequest(kind="golden"))
    assert (result.die, result.outcome, result.verdict) == (5, "face", "Saiu 5")


@pytest.mark.parametrize("payload", [
    {}, {"modifier": -7}, {"modifier": 11}, {"modifier": True}, {"modifier": "1"}, {"modifier": 1.0},
    {"modifier": 0, "skilled": 1}, {"modifier": 0, "boons": 4}, {"modifier": 0, "banes": -1},
    {"modifier": 0, "target": 0}, {"modifier": 0, "target": 41}, {"modifier": 0, "extra": 1},
])
def test_test_and_spell_validation_is_strict(payload) -> None:
    for model in (ShadowlordsRollRequest, ShadowlordsTestRequest):
        with pytest.raises(ValidationError):
            model(**payload)


@pytest.mark.parametrize(("path", "payload"), [
    ("shadowlords", {"modifier": 0, "damage_dice": 7}),
    ("shadowlords", {"modifier": 0, "damage_dice": True}),
    ("shadowlords", {"modifier": 0, "damage_modifier": -7}),
    ("shadowlords", {"modifier": 0, "damage_modifier": 11}),
    ("shadowlords/spell", {"modifier": 0, "damage_dice": 1}),
    ("shadowlords/oracle", {}),
    ("shadowlords/oracle", {"kind": "tarot"}),
    ("shadowlords/oracle", {"kind": "golden", "extra": 1}),
])
def test_routes_refuse_invalid_requests(client, path, payload) -> None:
    assert client.post(f"/api/v1/system-rolls/{path}", json=payload).status_code == 422


def test_routes_return_rolls(client, monkeypatch) -> None:
    force_faces(monkeypatch, [4, 4, 5, 6])
    test = client.post("/api/v1/system-rolls/shadowlords", json={"modifier": 0, "damage_dice": 1})
    assert test.status_code == 200
    assert test.json() == {"dice": [4, 4, 5], "modifier": 0, "skill_bonus": 0, "situational": 0, "total": 13,
                           "target": 13, "success": True, "missing": 0, "verdict": "Sucesso",
                           "damage_dice": [6], "damage_total": 6, "potential_damage": 6}
    force_faces(monkeypatch, [1, 1, 1, 6, 6])
    spell = client.post("/api/v1/system-rolls/shadowlords/spell", json={"modifier": 0})
    assert spell.status_code == 200 and spell.json()["curse"]["roll"] == 66
    force_faces(monkeypatch, [2])
    oracle = client.post("/api/v1/system-rolls/shadowlords/oracle", json={"kind": "yes_no"})
    assert oracle.json() == {"die": 2, "verdict": "Sim", "outcome": "yes"}
