"""MÖRK BORG jogável: criação aceita pela API e filas de dados (tests/fixtures/mork_borg_starter.json, gerado do frontend)."""

import json
from pathlib import Path

import pytest

from app.domain import mork_borg
from app.domain.creation_rules import evaluate_creation_rules
from app.domain.models import TemplateDraft
from app.domain.sheet_creation import prepare_sheet_creation

SCHEMA = json.loads((Path(__file__).parent / "fixtures/mork_borg_starter.json").read_text(encoding="utf-8"))
TEMPLATE = TemplateDraft.model_validate(SCHEMA)
RECORD = {"name": SCHEMA["name"], "version": 1, "schema": SCHEMA}
FIELDS = {field["id"]: field for field in SCHEMA["fields"]}


def values_for(**changes):
    return {
        "nome": "Grin", "classe": "Sem classe", "origem": 0, "agilidade": 0, "presenca": 1, "forca": 2, "resistencia": -1,
        "especialidades": [], "armas": ["Espada", "Arco · usos 11"], "equipamento": ["Tocha ×5"], "pergaminhos": [],
        "armadura_original": 1, "armadura_atual": 1, "escudo": True, "dias_comida": 2, "pv_max": 5, "pv_atual": 5, "prata": 70,
        "pressagios": 2, "poderes_restantes": 0, "infeccionado": False, "zonzo": False, "dias_fome": 0, **changes,
    }


@pytest.mark.parametrize("classe", FIELDS["classe"]["options"])
def test_every_class_creates_a_sheet(classe):
    values = values_for(classe=classe)
    assert evaluate_creation_rules(TEMPLATE.creation_rules, values) == []
    prepare_sheet_creation(RECORD, "Grin", values)


@pytest.mark.parametrize("ability", ["agilidade", "presenca", "forca", "resistencia"])
def test_creation_caps_abilities_at_three_but_the_sheet_reaches_six(ability):
    broken = evaluate_creation_rules(TEMPLATE.creation_rules, values_for(**{ability: 4}))
    assert [rule.rule_id for rule in broken] == ["habilidades_iniciais"]
    assert (FIELDS[ability]["min"], FIELDS[ability]["max"]) == (-3, 6)


def test_streams_cover_every_die_with_valid_faces():
    dice = mork_borg.roll_mork_borg_dice().dice
    assert set(dice) == {str(sides) for sides in mork_borg.MORK_BORG_DICE}
    for sides, faces in dice.items():
        assert len(faces) == mork_borg.STREAM_LENGTH
        assert all(1 <= face <= int(sides) for face in faces)


def test_streams_use_the_secure_generator(monkeypatch):
    monkeypatch.setattr(mork_borg.secrets, "randbelow", lambda sides: sides - 1)
    dice = mork_borg.roll_mork_borg_dice().dice
    assert all(set(faces) == {int(sides)} for sides, faces in dice.items())
