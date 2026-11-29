import json
from pathlib import Path

import pytest

from app.models import TemplateDraft
from app.services.creation_rules import evaluate_creation_rules, parse_homebrew_implant
from app.services.sheet_calculations import calculate_sheet
from app.services.sheet_creation import prepare_sheet_creation

FIXTURES = Path(__file__).parent / "fixtures"
COMPLETE_SCHEMA = json.loads((FIXTURES / "cpr_starter.json").read_text(encoding="utf-8"))
STREETRAT_SCHEMA = json.loads((FIXTURES / "cpr_streetrat_starter.json").read_text(encoding="utf-8"))
COMPLETE = TemplateDraft.model_validate(COMPLETE_SCHEMA)
STREETRAT = TemplateDraft.model_validate(STREETRAT_SCHEMA)
BASIC = [field.id for field in COMPLETE.fields if field.kind.value == "number" and field.min == 2 and field.max == 6]
SKILLS = [field.id for field in COMPLETE.fields if field.creation_step == "skills"]


def complete_values(**changes):
    """Pacote Completo: 62 stat points, 86 skill points, three implants within 2.550eb."""
    values = {"nome": "Sabina", "papel": "Solo", "habilidade_papel": "Percepção de Combate", "posto_papel": 4}
    values |= {"int": 7, "ref": 7, "des": 6, "tec": 6, "fri": 6, "von": 6, "sor": 6, "mov": 6, "cor": 6, "emp": 6}
    values |= {skill: 0 for skill in SKILLS} | {skill: 2 for skill in BASIC}
    values |= {skill: 6 for skill in ["armas_curtas", "armas_longas", "armas_brancas", "tatica", "atletismo", "esquiva",
                                      "percepcao", "briga", "furtividade", "concentracao", "tiro_automatico"]}
    values |= {"implantes": ["Conector Neural", "Sandevistan", "Biomonitor"], "humanidade": 46, "eurodolares": 2550}
    values |= {"cor_implantes": 0, "sp_cabeca": 0, "sp_corpo": 0}
    return values | changes


def violations(template, values):
    return {issue.rule_id: issue.message for issue in evaluate_creation_rules(template.creation_rules, values)}


def test_complete_package_passes_and_derives_hp():
    values = complete_values()
    assert violations(COMPLETE, values) == {}
    _, name, prepared = prepare_sheet_creation({"name": COMPLETE.name, "version": 1, "schema": COMPLETE_SCHEMA}, "Sabina", values)
    assert name == "Sabina"
    calculated = calculate_sheet(COMPLETE, prepared)
    assert calculated["pv_max"] == 40  # 10 + 5 x ceil((6 + 6) / 2)
    assert calculated["ferido_grave"] == 20
    assert calculated["humanidade_max"] == 60
    assert calculated["emp_atual"] == 4


def test_stat_and_skill_budgets():
    assert "atributos" in violations(COMPLETE, complete_values(int=8))
    # Tiro Automático costs 2 per level, so dropping it to 5 frees 2 points.
    assert "86" in violations(COMPLETE, complete_values(tiro_automatico=5))["pericias"]


def test_humanity_must_follow_the_implants():
    assert "Humanidade deve ser 46" in violations(COMPLETE, complete_values(humanidade=60))["implantes"]


def test_option_needs_its_foundation_and_slots():
    problem = violations(COMPLETE, complete_values(implantes=["Sandevistan"], humanidade=53))["implantes"]
    assert "Sandevistan pede Conector Neural" in problem
    eye = ["Ciberolho", "MicroÓptica", "Mira Telescópica", "Visão Noturna/IV/UV"]
    assert "Ciberolho: 4 de 3 espaços" in violations(COMPLETE, complete_values(implantes=eye, humanidade=60 - 7 - 2 - 3 - 3))["implantes"]


def test_chips_need_the_socket_but_take_no_slots():
    chips = ["Conector Neural", "Soquete de Chipware", "Chip de Memória", "Analisador Químico", "Sandevistan"]
    # 7 + 7 + 0 + 3 + 7 = 24 Humanity; Conector Neural keeps 4 of 5 slots free.
    assert violations(COMPLETE, complete_values(implantes=chips, humanidade=60 - 24)) == {}
    assert "Chip de Memória pede Soquete de Chipware" in violations(
        COMPLETE, complete_values(implantes=["Conector Neural", "Chip de Memória"], humanidade=53))["implantes"]


def test_budget_caps_the_price():
    pricey = ["Músculo Enxertado e Ossos Reforçados", "Armadura Subdérmica", "Detector de Radiação"]
    assert "orçamento" in violations(COMPLETE, complete_values(implantes=pricey, humanidade=60 - 14 - 14))["implantes"]


def test_homebrew_implant_format():
    entry = parse_homebrew_implant("Remendo-19 (PH 7, 500eb, membros, requer Ciberbraço)")
    assert (entry.name, entry.humanity_loss, entry.cost, entry.requires) == ("Remendo-19", 7, 500, "Ciberbraço")
    assert parse_homebrew_implant("Remendo-19 (PH 7)") is None
    values = complete_values(implantes=["Ciberbraço", "Remendo-19 (PH 7, 500eb, membros, requer Ciberbraço)"], humanidade=46)
    assert violations(COMPLETE, values) == {}
    assert "fora do catálogo" in violations(COMPLETE, complete_values(implantes=["Braço Mágico"], humanidade=60))["implantes"]


@pytest.mark.parametrize("case", STREETRAT.creation_rules[0].cases, ids=lambda case: case.equals)
def test_each_streetrat_package_creates_a_sheet(case):
    rule = STREETRAT.creation_rules[0]
    row = case.choices[0].options[3]  # the 1d10 stat row; any of the 10 works
    numbers = {field_id: rule.base.get(field_id, 0) + case.add.get(field_id, 0) + row.add.get(field_id, 0) for field_id in rule.fields}
    implants = case.items["implantes"]
    cyber = STREETRAT.creation_rules[1]
    loss = sum(next(entry.humanity_loss for entry in cyber.catalog if entry.name == item) for item in implants)
    values = {"nome": "Rato", "papel": case.equals, "linha_atributos": row.label, **numbers, "implantes": list(implants),
              "humanidade": numbers["emp"] * 10 - loss}
    assert violations(STREETRAT, values) == {}
    assert "papel" in violations(STREETRAT, {**values, "linha_atributos": None})
    # 86 points with ×2 skills; the origin language (4, free) stays outside.
    skills = sum(numbers[skill] * (2 if "×2" in next(f.label for f in STREETRAT.fields if f.id == skill) else 1)
                 for skill in SKILLS if skill != "idioma_extra")
    assert skills == 86
    assert numbers["idioma_extra"] == 4
    # The package's implants are free; a bought extra breaks the zero budget.
    assert "orçamento" in violations(STREETRAT, {**values, "implantes": [*implants, "Biomonitor"]})["implantes"]


def test_humanity_loss_roll_follows_the_dice():
    from app.services.system_rolls import CprHumanityRequest, roll_cpr_humanity_loss
    for dice, low, high in [("2d6", 2, 12), ("4d6", 4, 24), ("1d6/2", 0, 3)]:
        result = roll_cpr_humanity_loss(CprHumanityRequest(dice=dice))
        assert low <= result.total <= high
    with pytest.raises(ValueError):
        CprHumanityRequest(dice="20d6")


def test_placement_suffix_is_not_part_of_the_name():
    values = complete_values(implantes=["Conector Neural @ neural", "Sandevistan @ neural", "Biomonitor @ moda"], humanidade=46)
    assert violations(COMPLETE, values) == {}
