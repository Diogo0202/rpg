"""GER-01 a GER-04: concordância, ameaça, tipo de item, seed e campos do sistema."""

from __future__ import annotations

import json
from itertools import product
from pathlib import Path
from random import Random

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.adapters.inbound.http import generators
from app.adapters.inbound.http.auth import require_signed_in_user
from app.domain import content_generator as module
from app.domain.combat_blocks import COMBAT_SYSTEMS, COMBAT_TIERS
from app.domain.content_generator import generate_content
from app.domain.system_fields import validate_system_fields

FIXTURES = Path(__file__).parent / "fixtures"
MAIN_SEEDS = json.loads((FIXTURES / "content_seeds_main.json").read_text(encoding="utf-8"))
ROUNDTRIP = json.loads((FIXTURES / "content_roundtrip.json").read_text(encoding="utf-8"))
FIELD_CASES = json.loads((FIXTURES / "system_fields_cases.json").read_text(encoding="utf-8"))

app = FastAPI()
app.include_router(generators.router)
app.dependency_overrides[require_signed_in_user] = lambda: None
client = TestClient(app)

FEMININE = {"Lia Vilar", "Iara Campos", "Nina Falcão", "Cora Valença"}
MASCULINE = {"Tomás Neri", "Bento Salgueiro", "Raul Sampaio", "Davi Moura"}
ROLES = {
    "feminine": {"arquivista de bairro", "mecânica de autômatos", "guia de vielas",
                 "médica de plantão", "dona de uma casa de chá", "mensageira fluvial"},
    "masculine": {"arquivista de bairro", "mecânico de autômatos", "guia de vielas",
                  "médico de plantão", "dono de uma casa de chá", "mensageiro fluvial"},
}


class ForcedRandom(Random):
    """Força os índices dos dois primeiros sorteios: nome e ofício."""

    forced: list[int] = []

    def choice(self, seq):  # type: ignore[override]
        return seq[self.forced.pop(0)] if self.forced else super().choice(seq)


def test_every_name_and_role_combination_agrees_in_gender(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(module, "Random", ForcedRandom)
    assert set(module._NPC_NAMES) == FEMININE | MASCULINE
    seen: dict[str, set[str]] = {}
    for name_index, role_index in product(range(len(module._NPC_NAMES)), range(len(module._NPC_ROLES))):
        ForcedRandom.forced = [name_index, role_index]
        content = generate_content("npc", seed=1)
        gender = "feminine" if content.name in FEMININE else "masculine"
        role = content.details["role"]
        assert role in ROLES[gender], (content.name, role)
        assert f"trabalha como {role} e" in content.summary
        assert f"trabalho como {role}." in content.details["first_impression"]
        seen.setdefault(content.name, set()).add(role)
    assert all(len(roles) == 6 for roles in seen.values()) and len(seen) == 8


def test_mannerism_agrees_in_gender() -> None:
    for seed in range(500):
        content = generate_content("npc", seed=seed)
        wrong = "nervoso" if content.name in FEMININE else "nervosa"
        assert wrong not in content.details["mannerism"] + content.details["first_impression"]


def _leaves(value):
    if isinstance(value, dict):
        for item in value.values():
            yield from _leaves(item)
    else:
        yield value


@pytest.mark.parametrize("kind", ["npc", "enemy", "item"])
def test_every_field_is_filled_for_many_seeds(kind: str) -> None:
    keys = set(generate_content(kind, seed=0).details)
    for seed in range(2000):
        content = generate_content(kind, seed=seed)
        assert content.name.strip() and content.summary.strip() and set(content.details) == keys
        for value in _leaves(content.details):
            assert str(value).strip() and "{" not in str(value) and "None" not in str(value)


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
@pytest.mark.parametrize("seed", [0, 1, 7, 99, 2**53 - 1, 2**64 - 1])
def test_threat_follows_difficulty_when_there_is_a_block(system: str, seed: int) -> None:
    levels = []
    for tier in COMBAT_TIERS:
        content = generate_content("enemy", seed=seed, combat_system=system, difficulty=tier)
        threat = content.details["threat_level"]
        profile = content.details["combat_profile"]
        assert profile["pressure"] == threat and profile["durability"] == threat + 1
        assert content.summary.endswith(f"representa ameaça {threat} de 5.")
        assert 1 <= threat <= 5
        levels.append(threat)
    assert levels == sorted(levels) and levels == [1, 2, 4, 5]


def test_threat_without_block_still_comes_from_the_seed() -> None:
    assert {generate_content("enemy", seed=seed).details["threat_level"] for seed in range(200)} == {1, 2, 3, 4, 5}


ALLOWED_TYPES = {
    "Lanterna de Maré": {"ferramenta", "relíquia"},
    "Chave de Osso Branco": {"ferramenta", "relíquia"},
    "Rádio de Bolso Rachado": {"ferramenta", "instrumento"},
    "Manto de Fibras Azuis": {"proteção", "relíquia"},
    "Moeda do Último Trem": {"relíquia", "consumível"},
    "Caderno de Folhas Metálicas": {"ferramenta", "instrumento", "relíquia"},
}


def test_item_type_matches_the_name() -> None:
    assert {name: set(types) for name, types in module._ITEM_TYPES_BY_NAME.items()} == ALLOWED_TYPES
    seen: dict[str, set[str]] = {}
    for seed in range(2000):
        content = generate_content("item", seed=seed)
        seen.setdefault(content.name, set()).add(content.details["item_type"])
    assert seen == ALLOWED_TYPES


def test_item_summary_is_a_sentence_for_every_combination(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(module, "Random", ForcedRandom)
    ranges = (module._ITEM_NAMES, module._ITEM_TYPES, module._ITEM_QUALITIES, module._ITEM_EFFECTS)
    for name, kind, quality, effect in product(*(range(len(values)) for values in ranges)):
        ForcedRandom.forced = [name, kind, quality, effect]
        content = generate_content("item", seed=1)
        expected = f"{content.name} é um item {module._ITEM_QUALITIES[quality]} que {module._ITEM_EFFECTS[effect]}."
        assert content.summary == expected
        assert content.details["appearance"] == (
            f"Um objeto {content.details['quality']} do tipo {content.details['item_type']}, marcado pelo uso.")
        assert "é que" not in content.summary and content.name.lower() not in content.details["story_hook"]


def test_item_with_combat_block_returns_422() -> None:
    response = client.post("/api/v1/content/generate", json={"kind": "item", "seed": 1, "combat_system": "v5"})
    assert response.status_code == 422
    assert response.json()["detail"] == "itens não têm bloco de combate"


def test_server_seed_fits_in_a_javascript_number(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(module.secrets, "randbelow", lambda limit: limit - 1)
    assert generate_content("npc").seed == 2**53 - 1
    monkeypatch.undo()
    assert all(0 <= generate_content("item").seed <= 2**53 - 1 for _ in range(300))


def test_api_still_accepts_64_bit_seeds() -> None:
    response = client.post("/api/v1/content/generate", json={"kind": "npc", "seed": 2**64 - 1})
    assert response.status_code == 200 and response.json()["seed"] == 2**64 - 1


@pytest.mark.parametrize("old", MAIN_SEEDS, ids=lambda old: f"{old['kind']}-{old['seed']}")
def test_seed_keeps_the_content_main_produced(old: dict) -> None:
    content = generate_content(old["kind"], seed=old["seed"])
    assert content.name == old["name"]
    changed = {"npc": {"role", "mannerism", "first_impression"}, "enemy": set(),
               "item": {"item_type", "appearance", "story_hook"}}[old["kind"]]
    assert set(content.details) == set(old["details"])
    for key, value in old["details"].items():
        if key not in changed:
            assert content.details[key] == value, key
    if old["kind"] == "npc":
        # Só o gênero muda: trocar a terminação devolve o texto da main.
        def neutral(text: str) -> str:
            for female, male in (("mecânica", "mecânico"), ("médica", "médico"), ("dona", "dono"),
                                 ("mensageira", "mensageiro"), ("nervosa", "nervoso")):
                text = text.replace(female, male)
            return text

        for key in changed:
            assert neutral(content.details[key]) == neutral(old["details"][key])


@pytest.mark.parametrize("case", ROUNDTRIP, ids=lambda case: f"{case['request']['kind']}-{case['request']['seed']}")
def test_roundtrip_fixture_is_reproduced_by_its_seed(case: dict) -> None:
    response = client.post("/api/v1/content/generate", json=case["request"])
    assert response.status_code == 200 and response.json() == case["response"]


@pytest.mark.parametrize("case", FIELD_CASES, ids=lambda case: case["name"])
def test_shared_system_field_cases(case: dict) -> None:
    body = {"kind": "npc", "seed": 1, "system_fields": case["fields"]}
    response = client.post("/api/v1/content/generate", json=body)
    if case["valid"]:
        assert validate_system_fields(case["fields"]) == case["fields"]
        assert response.status_code == 200 and response.json()["system"]["fields"] == case["fields"]
    else:
        with pytest.raises(ValueError, match=case["error"]):
            validate_system_fields(case["fields"])
        assert response.status_code == 422 and case["error"] in response.json()["detail"]


def test_system_fields_reject_non_finite_numbers_and_accept_none() -> None:
    assert validate_system_fields(None) is None
    for value in (float("nan"), float("inf"), [1, {"a": float("-inf")}]):
        with pytest.raises(ValueError, match="finito"):
            validate_system_fields({"a": value})
    response = client.post(
        "/api/v1/content/generate", content=b'{"kind":"npc","system_fields":{"a":NaN}}',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422 and "finito" in response.json()["detail"]
