import copy

import pytest
from pydantic import ValidationError

from app.domain.creation_rules import evaluate_creation_rules, linear_check_total, linear_check_violated
from app.domain.models import TemplateDraft
from app.domain.system_schema import normalize_template_document

FIELDS = [
    {"id": "forca", "label": "Força", "kind": "number"},
    {"id": "luta", "label": "Luta", "kind": "number"},
    {"id": "np", "label": "Nível de poder", "kind": "number"},
    {"id": "nome", "label": "Nome", "kind": "text"},
    {"id": "poderes", "label": "Poderes", "kind": "collection"},
]

RULE = {
    "type": "linear_limits", "id": "pp", "label": "Pontos", "fields": ["forca", "luta", "np"],
    "checks": [
        {"id": "total", "label": "Orçamento", "relation": "equal", "constant": 0, "terms": [
            {"weight": 4, "field": "forca"}, {"weight": 4, "field": "luta"},
            {"weight": 2, "collection": "poderes"}, {"weight": -30, "field": "np"}]},
        {"id": "ataque", "label": "Ataque", "relation": "max", "constant": 0, "terms": [
            {"weight": 1, "field": "forca"}, {"weight": 1, "field": "luta"}, {"weight": -2, "field": "np"}]},
    ],
}


def template(rule=RULE):
    return {"name": "Heróis", "version": 1, "fields": FIELDS, "creation_rules": [rule]}


def violations(values):
    return evaluate_creation_rules(TemplateDraft.model_validate(template()).creation_rules, values)


# 4×10 + 2×(40+5) = 130, 20 short of 30×5: dots win over the trailing number.
VALID = {"forca": 5, "luta": 5, "np": 5, "poderes": ["Voo: Voo 5 (40)", "Sorte ••••• (15)"]}


def valid(**change):
    return {"forca": 5, "luta": 5, "np": 5, "poderes": ["Voo (30)", "Elo (25)"], **change}


def check(index=0):
    return TemplateDraft.model_validate(template()).creation_rules[0].checks[index]


def test_weighted_budget_and_limit_hold():
    assert linear_check_total(check(), valid()) == (0, [])
    assert violations(valid()) == []


def test_dots_take_precedence_over_trailing_number():
    assert linear_check_total(check(), VALID) == (-20, [])


@pytest.mark.parametrize("item, expected", [
    ("Elo (26)", "Orçamento: passou 2"),
    ("Elo (24)", "Orçamento: faltam 2"),
])
def test_equal_reports_excess_and_shortfall(item, expected):
    values = valid(poderes=["Voo (30)", item])
    assert linear_check_violated(check(), values) == expected
    [violation] = violations(values)
    assert violation.message == f"Pontos: {expected}"
    assert violation.fields == ["forca", "luta", "poderes", "np"]


def test_shortfall_of_one_is_singular():
    rule = copy.deepcopy(RULE)
    rule["checks"] = [{"id": "np", "label": "Nível", "relation": "equal", "constant": 1,
                       "terms": [{"weight": 1, "field": "np"}]}]
    rule["fields"] = ["np"]
    parsed = TemplateDraft.model_validate(template(rule)).creation_rules[0].checks[0]
    assert linear_check_violated(parsed, {}) == "Nível: falta 1"


def test_max_allows_less_and_refuses_more():
    assert linear_check_violated(check(1), valid(forca=1)) is None
    assert linear_check_violated(check(1), valid(forca=6)) == "Ataque: passou 1"


def test_message_and_fields_cover_every_broken_check():
    [violation] = violations(valid(forca=7))
    assert "Orçamento: passou 8" in violation.message and "Ataque: passou 2" in violation.message
    assert violation.fields == ["forca", "luta", "poderes", "np"]


def test_only_broken_checks_list_fields():
    rule = copy.deepcopy(RULE)
    rule["checks"][1]["terms"] = [{"weight": 1, "field": "forca"}]
    rules = TemplateDraft.model_validate(template(rule)).creation_rules
    [violation] = evaluate_creation_rules(rules, valid())
    assert violation.fields == ["forca"]


def test_missing_and_null_values_count_as_zero():
    assert linear_check_total(check(), {}) == (0, [])
    assert linear_check_total(check(), {"forca": None, "poderes": None}) == (0, [])


def test_collection_item_without_cost_is_refused():
    values = valid(poderes=["Voo (30)", "Elo (25)", "Sem custo"])
    total, problems = linear_check_total(check(), values)
    assert total == 0 and problems == ["indique os pontos de Sem custo em poderes"]
    assert "Sem custo" in violations(values)[0].message


@pytest.mark.parametrize("value", ["texto (3)", ["Voo (30)", 3]])
def test_collection_must_be_a_list_of_texts(value):
    assert linear_check_total(check(), valid(poderes=value))[1] == ["poderes precisa conter textos"]


@pytest.mark.parametrize("value", [5.5, True, False, "5", [], float("nan")])
def test_non_integer_number_is_refused(value):
    assert linear_check_total(check(1), valid(forca=value))[1] == ["forca precisa ser um número inteiro"]
    assert linear_check_violated(check(1), valid(forca=value)) is not None


def test_integral_float_counts():
    assert linear_check_total(check(), valid(forca=5.0)) == (0, [])


def mutate_checks(path, value):
    def apply(rule):
        target = rule
        for key in path[:-1]:
            target = target[key]
        target[path[-1]] = value
    return apply


TERM = ["checks", 0, "terms", 0]


@pytest.mark.parametrize("mutate", [
    mutate_checks(["checks"], []),
    mutate_checks(["checks"], [{**RULE["checks"][0], "id": f"c{index}"} for index in range(61)]),
    mutate_checks(["checks", 1, "id"], "total"),
    mutate_checks(["checks", 0, "terms"], []),
    mutate_checks(["checks", 0, "terms"], RULE["checks"][0]["terms"] * 26),
    mutate_checks([*TERM, "weight"], 0),
    mutate_checks([*TERM, "weight"], 101),
    mutate_checks([*TERM, "weight"], -101),
    mutate_checks([*TERM, "weight"], True),
    mutate_checks([*TERM, "weight"], 4.0),
    mutate_checks([*TERM, "weight"], "4"),
    mutate_checks(["checks", 0, "constant"], 10001),
    mutate_checks(["checks", 0, "constant"], -10001),
    mutate_checks(["checks", 0, "constant"], False),
    mutate_checks(["checks", 0, "relation"], "min"),
    mutate_checks([*TERM, "collection"], "poderes"),
    mutate_checks(TERM, {"weight": 1}),
    mutate_checks([*TERM, "extra"], 1),
    mutate_checks(["checks", 0, "extra"], 1),
    mutate_checks(["extra"], 1),
    mutate_checks(["fields"], ["forca", "luta"]),
    mutate_checks(["fields"], ["forca", "luta", "np", "outro"]),
    mutate_checks(["fields"], ["forca", "luta", "np", "np"]),
])
def test_invalid_shapes(mutate):
    rule = copy.deepcopy(RULE)
    mutate(rule)
    with pytest.raises(ValidationError):
        TemplateDraft.model_validate(template(rule))


@pytest.mark.parametrize("field_id", ["inexistente", "nome", "poderes"])
def test_template_requires_number_fields(field_id):
    rule = copy.deepcopy(RULE)
    rule["checks"][1]["terms"].append({"weight": 1, "field": field_id})
    rule["fields"].append(field_id)
    with pytest.raises(ValidationError, match=field_id):
        TemplateDraft.model_validate(template(rule))


@pytest.mark.parametrize("field_id", ["inexistente", "nome", "forca"])
def test_template_requires_collections(field_id):
    rule = copy.deepcopy(RULE)
    rule["checks"][0]["terms"][2] = {"weight": 2, "collection": field_id}
    with pytest.raises(ValidationError, match=field_id):
        TemplateDraft.model_validate(template(rule))


def test_stored_terms_omit_the_unused_source():
    dumped = TemplateDraft.model_validate(template()).model_dump(mode="json")["creation_rules"][0]
    assert dumped == RULE
    partitioned = {"name": "Heróis", "primitives": FIELDS, "creation_rules": [RULE]}
    assert normalize_template_document(partitioned)["creation_rules"] == [RULE]
