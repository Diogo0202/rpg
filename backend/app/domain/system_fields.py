"""Limites dos campos de sistema (versão mínima; a integração troca pela da frente A)."""

from __future__ import annotations

import json
import math
import re
from typing import Any

MAX_KEYS = 40
MAX_KEY_LENGTH = 60
MAX_TEXT_LENGTH = 500
MAX_JSON_BYTES = 8192
_KEY = re.compile(r"[^\W_](?:[^\W_]|[ _.\-])*")
_RESERVED = frozenset({"__proto__", "constructor", "prototype"})


def validate_system_fields(value: Any) -> Any:
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("os campos do sistema precisam ser um objeto")
    if len(value) > MAX_KEYS:
        raise ValueError(f"use no máximo {MAX_KEYS} campos do sistema")
    for key, item in value.items():
        if not isinstance(key, str) or len(key) > MAX_KEY_LENGTH or key in _RESERVED or not _KEY.fullmatch(key):
            raise ValueError("nome de campo do sistema inválido")
        if isinstance(item, str):
            if len(item) > MAX_TEXT_LENGTH:
                raise ValueError(f"cada campo do sistema aceita até {MAX_TEXT_LENGTH} caracteres")
        elif not isinstance(item, (bool, int, float)) or (isinstance(item, float) and not math.isfinite(item)):
            raise ValueError("campo do sistema aceita texto, número ou verdadeiro/falso")
    compact = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if len(compact.encode("utf-8")) > MAX_JSON_BYTES:
        raise ValueError("os campos do sistema passaram de 8 KB")
    return value
