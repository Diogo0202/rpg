from __future__ import annotations

import pytest

from app.domain.system_fields import validate_system_fields


def test_accepts_scalars_and_returns_the_same_value() -> None:
    fields = {"Nível": 3, "Dano": "1d6", "chefe": True}
    assert validate_system_fields(fields) is fields


@pytest.mark.parametrize("value", [
    ["a"],
    {f"k{i}": 1 for i in range(41)},
    {"k" * 61: 1},
    {"a{b}": 1},
    {" espaço": 1},
    {"__proto__": 1},
    {"a": "x" * 501},
    {"a": float("nan")},
    {f"campo{i}": "é" * 250 for i in range(20)},
])
def test_refuses_values_outside_the_limits(value: object) -> None:
    with pytest.raises(ValueError):
        validate_system_fields(value)
