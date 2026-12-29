"""Limites dos campos de sistema que o narrador anexa ao conteúdo gerado.

``frontend/lib/generation-fields.ts`` aplica as mesmas regras; os dois lados leem
os casos de ``backend/tests/fixtures/system_fields_cases.json``.
"""

from __future__ import annotations

import json
import math
import unicodedata
from typing import Any

MAX_KEYS = 40
MAX_KEY_LENGTH = 60
MAX_TEXT_LENGTH = 500
MAX_JSON_BYTES = 8192
_KEY_PUNCTUATION = frozenset(" _.-")
_RESERVED_KEYS = frozenset({"__proto__", "constructor", "prototype"})


def _is_letter_or_number(char: str) -> bool:
    return unicodedata.category(char)[0] in "LN"


def _check_key(key: str) -> None:
    if len(key) > MAX_KEY_LENGTH:
        raise ValueError(f"o nome do campo passou de {MAX_KEY_LENGTH} caracteres")
    valid = bool(key) and _is_letter_or_number(key[0]) and all(
        char in _KEY_PUNCTUATION or _is_letter_or_number(char) for char in key)
    if not valid or key in _RESERVED_KEYS:
        raise ValueError("use só letras, números, espaço, ponto, hífen e sublinhado no nome do campo")


def _check_values(values: list[Any]) -> None:
    pending = list(values)
    while pending:
        value = pending.pop()
        if isinstance(value, str):
            if len(value) > MAX_TEXT_LENGTH:
                raise ValueError(f"um texto dos campos do sistema passou de {MAX_TEXT_LENGTH} caracteres")
        elif isinstance(value, float) and not math.isfinite(value):
            raise ValueError("número dos campos do sistema precisa ser finito")
        elif isinstance(value, dict):
            pending.extend(value.keys())
            pending.extend(value.values())
        elif isinstance(value, list):
            pending.extend(value)
        elif value is not None and not isinstance(value, (int, float)):
            raise ValueError("cada campo do sistema aceita texto, número finito ou booleano")


def validate_system_fields(value: dict[str, Any] | None) -> dict[str, Any] | None:
    """Devolve o próprio valor quando ele respeita os limites; senão, ``ValueError``."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("os campos do sistema precisam ser um objeto")
    if len(value) > MAX_KEYS:
        raise ValueError(f"use no máximo {MAX_KEYS} campos do sistema")
    for key, item in value.items():
        _check_key(key)
        if item is None:
            raise ValueError("cada campo do sistema aceita texto, número finito ou booleano")
    _check_values(list(value.values()))
    try:
        encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    except (UnicodeEncodeError, RecursionError) as error:
        raise ValueError("os campos do sistema têm texto inválido ou aninhamento demais") from error
    if len(encoded) > MAX_JSON_BYTES:
        raise ValueError("os campos do sistema passaram de 8 KB")
    return value
