from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.adapters.inbound.http.auth import require_signed_in_user
from app.adapters.inbound.http.dependencies import roll_activity_recorder, supabase_session
from app.adapters.inbound.http.system_rolls import router
from app.domain import mm_rolls
from app.domain.mm_rolls import (
    MmAttackRequest,
    MmCheckRequest,
    MmResistanceRequest,
    resolve_attack,
    resolve_check,
    resolve_resistance,
)
from app.domain.roll_activity import RollActivityResult

VECTORS = json.loads((Path(__file__).parents[2] / "shared/rules/mm-roll-vectors.json").read_text(encoding="utf-8"))
RESOLVERS = {
    "check": (MmCheckRequest, resolve_check),
    "attack": (MmAttackRequest, resolve_attack),
    "resistance": (MmResistanceRequest, resolve_resistance),
}


@pytest.mark.parametrize("case", VECTORS, ids=[case["name"] for case in VECTORS])
def test_shared_vector(case: dict) -> None:
    request, resolve = RESOLVERS[case["kind"]]
    assert resolve(request(**case["request"]), case["d20"]).model_dump() == case["expected"]


def test_vectors_cover_every_kind() -> None:
    assert len(VECTORS) >= 40
    assert {case["kind"] for case in VECTORS} == set(RESOLVERS)


@pytest.mark.parametrize("d20", range(1, 21))
def test_check_over_every_die(d20: int) -> None:
    result = resolve_check(MmCheckRequest(bonus=0, dc=11), d20)
    if d20 == 20:
        assert (result.success, result.degrees) == (True, 3)
    elif d20 >= 16:
        assert (result.success, result.degrees) == (True, 2)
    elif d20 >= 11:
        assert (result.success, result.degrees) == (True, 1)
    elif d20 >= 6:
        assert (result.success, result.degrees) == (False, 1)
    else:
        assert (result.success, result.degrees) == (False, 2)


@pytest.mark.parametrize("d20", range(1, 21))
def test_attack_over_every_die(d20: int) -> None:
    result = resolve_attack(MmAttackRequest(bonus=4, defense=15, rank=6, critical_threat=18, effect="damage"), d20)
    assert result.hit is (d20 >= 11)
    assert result.critical is (d20 >= 18)
    assert result.resistance_dc == (26 if d20 >= 18 else 21 if d20 >= 11 else None)


@pytest.mark.parametrize("d20", range(1, 21))
def test_hero_point_over_every_die(d20: int) -> None:
    result = resolve_check(MmCheckRequest(bonus=0, dc=0, hero_point=True), d20)
    assert result.total == (d20 + 10 if d20 <= 10 else d20)
    assert result.natural_20 is (d20 == 20)


@pytest.mark.parametrize("model, payload", [
    (MmCheckRequest, {"bonus": 61, "dc": 10}),
    (MmCheckRequest, {"bonus": 0, "dc": 61}),
    (MmCheckRequest, {"bonus": 0, "dc": 10, "circumstance": 11}),
    (MmCheckRequest, {"bonus": "3", "dc": 10}),
    (MmCheckRequest, {"bonus": 0, "dc": 10, "routine": 1}),
    (MmCheckRequest, {"bonus": 0, "dc": 10, "d20": 20}),
    (MmAttackRequest, {"bonus": 0, "defense": 10, "rank": 41, "effect": "damage"}),
    (MmAttackRequest, {"bonus": 0, "defense": 10, "rank": 1, "effect": "damage", "critical_threat": 15}),
    (MmAttackRequest, {"bonus": 0, "defense": 10, "rank": 1, "effect": "fire"}),
    (MmResistanceRequest, {"bonus": 0, "rank": 1, "effect": "damage", "penalty": 51}),
    (MmResistanceRequest, {"bonus": 0, "rank": 1, "effect": "damage", "penalty": -1}),
    (MmResistanceRequest, {"bonus": -21, "rank": 1, "effect": "damage"}),
])
def test_request_limits(model, payload: dict) -> None:
    with pytest.raises(ValidationError):
        model(**payload)


class Recorder:
    def __init__(self) -> None:
        self.contexts: list = []

    async def record(self, context):
        self.contexts.append(context)
        return RollActivityResult(status="recorded") if context else None


@pytest.fixture
def recorder() -> Recorder:
    return Recorder()


@pytest.fixture
def client(recorder: Recorder):
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[require_signed_in_user] = lambda: None
    app.dependency_overrides[supabase_session] = lambda: None
    app.dependency_overrides[roll_activity_recorder] = lambda: recorder
    with TestClient(app) as test_client:
        yield test_client


@pytest.mark.parametrize("route, payload, kind", [
    ("check", {"bonus": 5, "dc": 15}, "check"),
    ("attack", {"bonus": 5, "defense": 15, "rank": 5, "effect": "damage"}, "attack"),
    ("resistance", {"bonus": 5, "rank": 5, "effect": "damage"}, "resistance"),
])
def test_routes_draw_the_die_on_the_server(client, monkeypatch, route: str, payload: dict, kind: str) -> None:
    monkeypatch.setattr(mm_rolls.secrets, "randbelow", lambda bound: bound - 1)
    response = client.post(f"/api/v1/system-rolls/mutantes-malfeitores/{route}", json=payload)
    assert response.status_code == 200
    assert (response.json()["kind"], response.json()["d20"]) == (kind, 20)
    assert "x-chronicle-activity" not in response.headers


def test_route_records_in_the_chronicle(client, recorder: Recorder) -> None:
    chronicle = {"campaign_id": "00000000-0000-0000-0000-000000000001", "sheet_id": "00000000-0000-0000-0000-000000000002"}
    response = client.post(
        "/api/v1/system-rolls/mutantes-malfeitores/check", json={"bonus": 0, "dc": 10, "chronicle": chronicle},
    )
    assert response.status_code == 200
    assert response.headers["x-chronicle-activity"] == "recorded"
    assert str(recorder.contexts[0].campaign_id) == chronicle["campaign_id"]
