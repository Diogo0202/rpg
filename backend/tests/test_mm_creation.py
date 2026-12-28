import json
from pathlib import Path

import pytest

from app.domain.creation_rules import evaluate_creation_rules
from app.domain.models import TemplateDraft
from app.domain.sheet_calculations import calculate_sheet
from app.domain.sheet_creation import prepare_sheet_creation

SCHEMA = json.loads((Path(__file__).parent / "fixtures/mm_starter.json").read_text(encoding="utf-8"))
TEMPLATE = TemplateDraft.model_validate(SCHEMA)
RECORD = {"name": SCHEMA["name"], "version": 1, "schema": SCHEMA}

ABILITIES = ["forca", "vigor", "agilidade", "destreza", "luta", "intelecto", "prontidao", "presenca"]


def blank():
    """Zeroed inputs, as the starter opens them."""
    values = {}
    for field in TEMPLATE.fields:
        if field.kind.value == "number":
            values[field.id] = 0
    values.update(np_inicial=10, nivel_poder=10, motivacao="Justiça", complicacoes=["Identidade secreta"])
    return values


def sheet(abilities, *, aum=None, skills=None, bought=None, other=None, advantages=(), powers=(), attacks=()):
    """`abilities` follows ABILITIES and holds only bought ranks; `skills` maps a skill or slot id to ranks."""
    values = blank()
    values.update(zip(ABILITIES, abilities))
    values.update({f"aum_{key}": value for key, value in (aum or {}).items()})
    values.update({f"per_{key}": value for key, value in (skills or {}).items()})
    values.update(dict(zip(["esquiva", "aparar", "fortitude", "vontade"], bought or [0, 0, 0, 0])))
    values.update({f"outros_{key}": value for key, value in (other or {}).items()})
    for index, (bonus, rank) in enumerate(attacks, start=1):
        values[f"ataque_{index}_bonus"], values[f"ataque_{index}_efeito"] = bonus, rank
    values["vantagens"] = list(advantages)
    values["poderes"] = list(powers)
    return values


# Numbers of ready NP 10 sheets of the Módulo Básico (150 PP each), identified only by PDF page.
BOOK = {
    "ficha da p. 36": sheet(
        [4, 3, 6, 4, 13, 0, 5, 0],
        skills={"acrobacia": 10, "atletismo": 10, "corpo_1": 3, "especialidade_1": 5, "furtividade": 8,
                "intimidacao": 8, "intuicao": 8, "percepcao": 8},
        bought=[7, 0, 8, 4], other={"resistencia": 4},
        advantages=["Rolamento Defensivo 4 (4)", "Demais vantagens (27)"], attacks=[(16, 4)],
    ),
    # Força and Luta partly come from powers; the suit is removable, so its single item is already discounted.
    "ficha da p. 37": sheet(
        [0, 1, 1, 2, 4, 5, 2, 0], aum={"forca": 12, "luta": 4},
        skills={"especialidade_1": 5, "intuicao": 4, "percepcao": 3, "persuasao": 4, "tecnologia": 8},
        bought=[5, 0, 5, 6], other={"esquiva": 2, "resistencia": 11},
        advantages=["Vantagens (8)"], powers=["Traje: Removível (84)"], attacks=[(8, 12), (8, 12)],
    ),
    "ficha da p. 38": sheet(
        [3, 3, 6, 6, 12, 4, 4, 4],
        skills={"acrobacia": 6, "atletismo": 6, "distancia_1": 8, "corpo_1": 2, "enganacao": 6, "especialidade_1": 4,
                "furtividade": 8, "intimidacao": 8, "intuicao": 6, "investigacao": 8, "percepcao": 6,
                "prestidigitacao": 4, "tecnologia": 2, "veiculos": 4},
        bought=[6, 0, 3, 6], other={"resistencia": 5},
        advantages=["Equipamento 4 (4)", "Rolamento Defensivo 3 (3)", "Demais vantagens (5)"], attacks=[(14, 4), (14, 3)],
    ),
    "ficha da p. 40": sheet(
        [1, 2, 4, 3, 4, 0, 2, 2],
        skills={"acrobacia": 6, "distancia_1": 5, "enganacao": 7, "intuicao": 4, "percepcao": 4, "persuasao": 4},
        bought=[4, 0, 5, 6], other={"resistencia": 10},
        advantages=["Vantagens (5)"],
        powers=["Aura: Dano 3 (12)", "Campo: Proteção 10 (20)", "Dano à Distância 12 (24)",
                "Efeitos Alternativos (3)", "Imunidade 5 (5)", "Adicional 1 (1)", "Voo 7 (14)"],
        attacks=[(8, 12), (4, 1)],
    ),
    "ficha da p. 42": sheet(
        [10, 8, 6, 4, 10, 1, 4, 4],
        skills={"acrobacia": 6, "atletismo": 5, "especialidade_1": 4, "furtividade": 4, "intimidacao": 5,
                "intuicao": 6, "percepcao": 6},
        bought=[4, 0, 2, 6], other={"resistencia": 2},
        advantages=["Ataque à Distância 4 (4)", "Demais vantagens (10)"],
        powers=["Força Aumentada 2 (2)", "Sentidos 10 (10)"], attacks=[(8, 0), (10, 10)],
    ),
}


def violated(values):
    return {issue.rule_id: issue.message for issue in evaluate_creation_rules(TEMPLATE.creation_rules, values)}


@pytest.mark.parametrize("page", BOOK)
def test_book_sheets_are_accepted(page):
    values = BOOK[page]
    assert violated(values) == {}
    _, name, prepared = prepare_sheet_creation(RECORD, "Herói", values)
    assert name == "Herói"
    calculated = calculate_sheet(TEMPLATE, prepared)
    spent = calculated["pp_habilidades"] + calculated["pp_defesas"] + calculated["pp_pericias"]
    collections = sum(int(item.rsplit("(", 1)[1][:-1]) for key in ("vantagens", "poderes") for item in prepared[key])
    assert spent + collections == 150


def test_printed_totals_come_out_of_the_formulas():
    calculated = calculate_sheet(TEMPLATE, prepare_sheet_creation(RECORD, "Herói", BOOK["ficha da p. 37"])[2])
    assert (calculated["total_forca"], calculated["total_esquiva"], calculated["total_resistencia"]) == (12, 8, 12)
    assert (calculated["total_fortitude"], calculated["total_vontade"], calculated["total_per_tecnologia"]) == (6, 8, 13)
    assert (calculated["pp_habilidades"], calculated["pp_defesas"], calculated["pp_pericias"]) == (30, 16, 12)


def test_every_skill_rank_counts_in_the_skill_points():
    ids = [field.id for field in TEMPLATE.fields if field.id.startswith("per_")]
    values = {**blank(), **{field_id: 1 for field_id in ids}}
    # 24 perícias com 1 graduação cada: 2 graduações valem 1 ponto.
    assert len(ids) == 24
    assert calculate_sheet(TEMPLATE, {key: value for key, value in values.items() if key not in ("motivacao", "complicacoes")})["pp_pericias"] == 12


def refused(values, rule_id, text):
    problems = violated(values)
    assert list(problems) == [rule_id], problems
    assert text in problems[rule_id]
    with pytest.raises(ValueError, match=text):
        prepare_sheet_creation(RECORD, "Herói", values)


def test_151_points_are_refused():
    values = {**BOOK["ficha da p. 36"]}
    values["vantagens"] = [*values["vantagens"], "Sorte (1)"]
    refused(values, "pp_orcamento", "passou 2")


def test_skill_above_power_level_plus_ten_is_refused():
    values = {**BOOK["ficha da p. 36"]}
    # 13 de Luta + 8 passa de 20; a graduação sai de outra perícia para o orçamento continuar fechado.
    values["per_corpo_1"], values["per_especialidade_1"] = 8, 0
    refused(values, "np_pericias", "Combate corpo a corpo 1: passou 1")


def test_defense_pair_of_21_is_refused():
    values = {**BOOK["ficha da p. 38"], "outros_resistencia": 6}
    problems = violated(values)
    assert list(problems) == ["np_defesas"]
    assert "Esquiva + Resistência: passou 1" in problems["np_defesas"]
    assert "Aparar + Resistência: passou 1" in problems["np_defesas"]
    with pytest.raises(ValueError, match="passou 1"):
        prepare_sheet_creation(RECORD, "Herói", values)


def test_attack_above_twice_the_power_level_is_refused():
    values = {**BOOK["ficha da p. 36"], "ataque_1_efeito": 5}
    refused(values, "np_ataques", "Ataque 1: passou 1")


@pytest.mark.parametrize("collection", ["vantagens", "poderes"])
def test_item_without_cost_is_refused(collection):
    values = {**BOOK["ficha da p. 40"]}
    values[collection] = [*values[collection], "Ataque Poderoso"]
    refused(values, "pp_orcamento", "Ataque Poderoso")


def test_initial_power_level_must_match_the_current_one():
    refused({**BOOK["ficha da p. 36"], "nivel_poder": 11}, "pp_orcamento", "Nível de poder igual ao inicial: passou 1")


@pytest.mark.parametrize("field_id", ["motivacao", "complicacoes"])
def test_motivation_and_a_second_complication_are_required(field_id):
    values = {**BOOK["ficha da p. 36"]}
    del values[field_id]
    with pytest.raises(ValueError, match=field_id):
        prepare_sheet_creation(RECORD, "Herói", values)
