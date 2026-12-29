import json
from pathlib import Path

import pytest

from app.domain.creation_rules import evaluate_creation_rules
from app.domain.models import TemplateDraft
from app.domain.sheet_calculations import calculate_sheet
from app.domain.sheet_creation import prepare_sheet_creation

SCHEMA = json.loads((Path(__file__).parent / "fixtures/shadowlords_starter.json").read_text(encoding="utf-8"))
TEMPLATE = TemplateDraft.model_validate(SCHEMA)
RECORD = {"name": SCHEMA["name"], "version": 1, "schema": SCHEMA}
RULES = {rule.id: rule for rule in TEMPLATE.creation_rules}
ATTRIBUTES = ["forca", "agilidade", "saude", "inteligencia", "sabedoria", "personalidade"]
OCCUPATIONS = {case.equals: case.items for case in RULES["ocupacao"].cases}
ORIGINS = {case.equals: [option.label for option in case.choices[0].options] for case in RULES["origem"].cases}
NONE = "Nenhuma"
# Sabedoria at both ends of each band and how many origin skills it pays for.
BANDS = [(9, 1), (12, 1), (13, 2), (15, 2), (16, 3), (18, 3)]


def values_for(occupation, origin, wisdom=10, count=1, **changes):
    items = OCCUPATIONS[occupation]
    picks = [skill for skill in ORIGINS[origin] if skill not in items["habilidades"]][:count]
    padded = picks + [NONE] * (3 - len(picks))
    values = {
        "nome": "Grun", "ocupacao": occupation, "origem": origin, **{field_id: 10 for field_id in ATTRIBUTES},
        "sabedoria": wisdom, "pv_dado": 7, "pv_xp": 0, "pv_perdidos": 0, "defesa_xp": 0, "armadura_bonus": 0, "escudo_bonus": 0,
        **{f"mod_xp_{field_id}": 0 for field_id in ATTRIBUTES}, **{f"maldicao_{field_id}": 0 for field_id in ATTRIBUTES},
        "origem_hab_1": padded[0], "origem_hab_2": padded[1], "origem_hab_3": padded[2],
        "habilidades": [*items["habilidades"], *picks], "armas": list(items.get("armas", [])),
    }
    return {**values, **changes}


def test_every_occupation_origin_and_wisdom_band_has_a_legal_sheet():
    assert (len(OCCUPATIONS), len(ORIGINS)) == (18, 18)
    for occupation in OCCUPATIONS:
        for origin in ORIGINS:
            for wisdom, count in BANDS:
                values = values_for(occupation, origin, wisdom, count)
                assert len(values["habilidades"]) == 2 + count, (occupation, origin)
                assert evaluate_creation_rules(TEMPLATE.creation_rules, values) == [], (occupation, origin, wisdom)
                prepare_sheet_creation(RECORD, "Grun", values)


@pytest.mark.parametrize("score, modifier", [(9, 0), (12, 0), (13, 1), (15, 1), (16, 2), (18, 2)])
def test_formulas(score, modifier):
    values = values_for("Soldado(a) de Batalhas", "Norte Gélido", agilidade=score, forca=score, pv_dado=9,
                        armadura_bonus=2, escudo_bonus=1)
    calculated = calculate_sheet(TEMPLATE, prepare_sheet_creation(RECORD, "Grun", values)[2])
    assert calculated["mod_agilidade"] == modifier
    assert calculated["pv_max"] == 9 + 2 * modifier
    assert calculated["pv_atual"] == calculated["pv_max"]
    assert calculated["defesa"] == 10 + modifier + 3


def test_later_advancement_reaches_pv_and_modifiers():
    values = values_for("Soldado(a) de Batalhas", "Norte Gélido", forca=13, pv_xp=3, pv_perdidos=2,
                        mod_xp_forca=1, maldicao_saude=-1)
    calculated = calculate_sheet(TEMPLATE, values)
    assert (calculated["mod_forca"], calculated["mod_saude"]) == (2, -1)
    assert (calculated["pv_max"], calculated["pv_atual"]) == (11, 9)


BASE = ("Bandido(a) de Cidadelas", "Ermos de Skandia")


@pytest.mark.parametrize("changes", [
    {"origem_hab_1": "Luta", "habilidades": ["Ladinagem", "Luta"]},  # repeats the occupation
    {"habilidades": ["Ladinagem", "Luta", "Caça", "Lei"]},  # extra skill
    {"habilidades": ["Ladinagem", "Luta"]},  # missing origin skill
    {"origem_hab_2": "Tradição", "habilidades": ["Ladinagem", "Luta", "Caça", "Tradição"]},  # too many
    {"sabedoria": 13},  # too few
    {"sabedoria": 16, "origem_hab_2": "Escalada", "origem_hab_3": "Escalada",
     "habilidades": ["Ladinagem", "Luta", "Caça", "Escalada"]},  # repeated origin pick
    {"origem_hab_1": "Lei", "habilidades": ["Ladinagem", "Luta", "Lei"]},  # outside the origin
    {"armas": []},
    {"forca": 19}, {"forca": 8},
    {"pv_dado": 6}, {"pv_dado": 13},
    {"pv_xp": 1}, {"pv_perdidos": 1}, {"defesa_xp": 1}, {"mod_xp_forca": 1}, {"maldicao_forca": -1},
    {"bencaos": ["a", "b", "c", "d"]},
])
def test_violations_are_refused(changes):
    prepare_sheet_creation(RECORD, "Grun", values_for(*BASE))
    with pytest.raises(ValueError):
        prepare_sheet_creation(RECORD, "Grun", values_for(*BASE, **changes))
