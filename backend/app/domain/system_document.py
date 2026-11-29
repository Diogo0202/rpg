"""Partes do documento do sistema que descrevem a origem no PDF e o formato do que o jogo grava.

Ver docs/adr/0003-modelagem-orientada-a-documentos.md. As três partes são opcionais: um
modelo sem elas continua válido, e os modelos já gravados não precisam ser reescritos.
"""

from __future__ import annotations

import json
import re
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

DOCUMENT_KEY = re.compile(r"^[a-z][a-z0-9_]{1,63}$")

MAX_PAGE = 100_000
MAX_PROVENANCE_ENTRIES = 300
MAX_PARTS = 20
MAX_EVENT_KINDS = 50
# Um schema de parte ou evento descreve formato, não conteúdo; 16 KiB cobre os sistemas atuais.
MAX_SCHEMA_BYTES = 16_384


class SourceRef(BaseModel):
    """Página do PDF de onde um campo ou regra foi extraído."""

    model_config = ConfigDict(extra="forbid")

    source_id: UUID | None = None
    page: Annotated[int, Field(ge=1, le=MAX_PAGE)]


def _object_schema(value: dict[str, Any], owner: str) -> dict[str, Any]:
    """Aceita só um JSON Schema de objeto, com tamanho limitado."""
    if value.get("type") != "object":
        raise ValueError(f"{owner} precisa de um JSON Schema com type object")
    if len(json.dumps(value, ensure_ascii=False).encode("utf-8")) > MAX_SCHEMA_BYTES:
        raise ValueError(f"{owner} passa de {MAX_SCHEMA_BYTES} bytes")
    return value


class DocumentPart(BaseModel):
    """Parte da ficha que hoje é tabela própria, como o estado de vida do V3."""

    model_config = ConfigDict(extra="forbid")

    label: Annotated[str, Field(min_length=1, max_length=80)]
    json_schema: dict[str, Any]

    @field_validator("json_schema")
    @classmethod
    def object_schema(cls, value: dict[str, Any]) -> dict[str, Any]:
        return _object_schema(value, "parte")


class EventKind(BaseModel):
    """Tipo de evento que o sistema registra no fluxo da ficha, com o formato do payload."""

    model_config = ConfigDict(extra="forbid")

    label: Annotated[str, Field(min_length=1, max_length=80)]
    payload: dict[str, Any]

    @field_validator("payload")
    @classmethod
    def object_schema(cls, value: dict[str, Any]) -> dict[str, Any]:
        return _object_schema(value, "payload do evento")


def check_document_keys(keys: list[str], label: str) -> None:
    invalid = [key for key in keys if not DOCUMENT_KEY.fullmatch(key)]
    if invalid:
        raise ValueError(f"{label} usa chave inválida: {invalid[0]}")


def check_system_document(
    provenance: dict[str, SourceRef],
    parts: dict[str, DocumentPart],
    event_kinds: dict[str, EventKind],
    field_ids: set[str],
    rule_ids: set[str],
) -> None:
    """Confere limites e referências das três partes contra os campos e regras do modelo."""
    if len(provenance) > MAX_PROVENANCE_ENTRIES:
        raise ValueError(f"provenance aceita até {MAX_PROVENANCE_ENTRIES} entradas")
    if len(parts) > MAX_PARTS:
        raise ValueError(f"parts aceita até {MAX_PARTS} partes")
    if len(event_kinds) > MAX_EVENT_KINDS:
        raise ValueError(f"event_kinds aceita até {MAX_EVENT_KINDS} tipos")
    check_document_keys(list(parts), "parts")
    check_document_keys(list(event_kinds), "event_kinds")
    clashes = sorted(field_ids.intersection(parts))
    if clashes:
        raise ValueError(f"parte {clashes[0]} tem o mesmo id de um campo")
    known = field_ids | rule_ids | set(parts) | set(event_kinds)
    unknown = sorted(set(provenance) - known)
    if unknown:
        raise ValueError(f"provenance cita {unknown[0]}, que não é campo, regra, parte nem evento do modelo")
