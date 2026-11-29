from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.routes.v20 import V20ActionRequest
from app.services.v20_vampire import V20RollRequest, resolve_roll


@pytest.mark.parametrize(("dice", "specialty", "willpower", "successes", "outcome"), [
    ([1, 4], False, False, 0, "botch"),
    ([1, 1, 6], False, False, 0, "failure"),
    ([10, 1], True, False, 1, "success"),
    ([1, 1], False, True, 1, "success"),
    ([4, 5], False, False, 0, "failure"),
])
def test_v20_roll(dice, specialty, willpower, successes, outcome):
    result = resolve_roll(dice, 6, specialty=specialty, willpower=willpower)
    assert (result.successes, result.outcome) == (successes, outcome)


def test_paid_roll_requires_sheet_operation_and_turn():
    with pytest.raises(ValidationError):
        V20RollRequest(pool=3, use_willpower=True)


@pytest.mark.parametrize("data", [
    {"action": "diablerie", "target_generation": 12},
    {"action": "diablerie", "victim_generation": 10},
    {"action": "alimentar", "victim_generation": 10, "target_generation": 12},
    {"action": "diablerie", "victim_generation": 2, "target_generation": 12},
])
def test_generation_decision_requires_valid_pair_and_diablerie(data):
    with pytest.raises(ValidationError):
        V20ActionRequest(operation_id=uuid4(), **data)


def test_diablerie_allows_narrator_decisions_with_or_without_generation():
    narrative = V20ActionRequest(operation_id=uuid4(), action="diablerie")
    explicit = V20ActionRequest(
        operation_id=uuid4(), action="diablerie", victim_generation=10, target_generation=12,
    )
    assert narrative.target_generation is None
    assert explicit.target_generation == 12
