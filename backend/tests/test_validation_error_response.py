"""Corpo que o JSON de resposta não representa (NaN, Infinity) precisa dar 422, nunca 500."""

from __future__ import annotations

import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.adapters.inbound.http import generators
from app.adapters.inbound.http.auth import require_signed_in_user
from app.adapters.inbound.http.dependencies import supabase_session

CAMPAIGN_ID = "10000000-0000-4000-8000-000000000001"
KEY = "20000000-0000-4000-8000-000000000001"
APPLY = f"/api/v1/campaigns/{CAMPAIGN_ID}/content/apply"
CONTENT = "/api/v1/content/generate"
MAPS = "/api/v1/maps/generate"
BASE = {APPLY: f'"kind":"npc","idempotency_key":"{KEY}"', CONTENT: '"kind":"npc"', MAPS: '"width":32'}
NON_FINITE = ["NaN", "Infinity", "-Infinity"]


@pytest.fixture()
def client():
    app = FastAPI()
    app.include_router(generators.router)
    app.dependency_overrides[require_signed_in_user] = lambda: None
    app.dependency_overrides[supabase_session] = lambda: None
    return TestClient(app, raise_server_exceptions=False)


def send(client, path: str, body: str):
    return client.post(path, content=body, headers={"Content-Type": "application/json"})


def strict_json(response):
    def refuse(literal):
        raise AssertionError(f"a resposta trouxe {literal}")

    return json.loads(response.content.decode("utf-8"), parse_constant=refuse)


def assert_validation_list(response, field: str) -> list[dict]:
    assert response.status_code == 422, response.text
    errors = strict_json(response)["detail"]
    assert isinstance(errors, list) and errors
    assert all({"loc", "msg", "type"} <= error.keys() for error in errors)
    assert any(field in error["loc"] for error in errors)
    return errors


@pytest.mark.parametrize("literal", NON_FINITE)
@pytest.mark.parametrize("path", [APPLY, CONTENT, MAPS])
def test_non_finite_seed_is_refused(client, path, literal) -> None:
    errors = assert_validation_list(send(client, path, f'{{{BASE[path]},"seed":{literal}}}'), "seed")
    assert all("input" not in error for error in errors if "seed" in error["loc"])


@pytest.mark.parametrize("literal", NON_FINITE)
@pytest.mark.parametrize("path", [APPLY, CONTENT])
def test_non_finite_system_fields_list_is_refused(client, path, literal) -> None:
    body = f'{{{BASE[path]},"seed":1,"system_fields":[{literal}]}}'
    assert_validation_list(send(client, path, body), "system_fields")


@pytest.mark.parametrize("literal", NON_FINITE)
@pytest.mark.parametrize("path", [APPLY, CONTENT])
def test_non_finite_value_inside_system_fields_is_refused(client, path, literal) -> None:
    body = f'{{{BASE[path]},"seed":1,"system_fields":{{"forca":{literal}}}}}'
    response = send(client, path, body)
    assert response.status_code == 422, response.text
    assert isinstance(strict_json(response)["detail"], str)


@pytest.mark.parametrize("literal", NON_FINITE)
def test_map_has_no_system_fields_and_still_answers(client, literal) -> None:
    response = send(client, MAPS, f'{{"seed":1,"system_fields":[{literal}]}}')
    assert response.status_code == 200
    strict_json(response)


@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_map_float_is_refused(client, literal) -> None:
    assert_validation_list(send(client, MAPS, f'{{"relief":{literal}}}'), "relief")


@pytest.mark.parametrize("body", [
    # O erro do validador do modelo aponta o corpo todo como entrada.
    f'{{"kind":"npc","idempotency_key":"{KEY}","seed":1,"save_entity":false,"system_fields":{{"x":NaN}}}}',
    # Campo ausente também devolve o corpo como entrada.
    '{"kind":"npc","system_fields":{"x":NaN}}',
])
def test_body_with_non_finite_value_is_not_echoed(client, body) -> None:
    response = send(client, APPLY, body)
    assert response.status_code == 422, response.text
    assert all("input" not in error for error in strict_json(response)["detail"])


@pytest.mark.parametrize("fragment", [
    '"seed":1,"system":"\\ud800' + "a" * 130 + '"',
    '"seed":1,"\\ud800":1',
])
def test_lone_surrogate_is_refused(client, fragment) -> None:
    response = send(client, APPLY, f'{{{BASE[APPLY]},{fragment}}}')
    assert response.status_code == 422, response.text
    strict_json(response)


def test_ordinary_validation_error_keeps_the_fastapi_format(client) -> None:
    response = client.post(CONTENT, json={"kind": "npc", "seed": -1})
    assert response.status_code == 422
    assert response.json() == {"detail": [{
        "type": "greater_than_equal", "loc": ["body", "seed"],
        "msg": "Input should be greater than or equal to 0", "input": -1, "ctx": {"ge": 0},
    }]}
