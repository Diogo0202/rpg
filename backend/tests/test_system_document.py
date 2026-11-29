import pytest
from pydantic import ValidationError

from app.domain.models import TemplateDraft
from app.domain.system_schema import normalize_template_document

SOURCE = "11111111-1111-4111-8111-111111111111"


def draft(**extra):
    return {
        "name": "Modelo do livro",
        "fields": [
            {"id": "forca", "label": "Força", "kind": "number", "min": 0, "max": 5},
            {"id": "estado", "label": "Estado", "kind": "text"},
        ],
        **extra,
    }


def test_templates_without_document_parts_stay_valid():
    parsed = TemplateDraft.model_validate(draft())
    assert parsed.provenance == {} and parsed.parts == {} and parsed.event_kinds == {}


def test_document_parts_round_trip():
    body = draft(
        provenance={"forca": {"source_id": SOURCE, "page": 42}, "hunt": {"page": 7}},
        parts={"life_state": {"label": "Estado de vida", "json_schema": {"type": "object", "properties": {"state": {"type": "string"}}}}},
        event_kinds={"hunt": {"label": "Caçada", "payload": {"type": "object", "required": ["prey"]}}},
    )
    dumped = TemplateDraft.model_validate(body).model_dump(mode="json")
    assert dumped["provenance"]["forca"] == {"source_id": SOURCE, "page": 42}
    assert dumped["parts"]["life_state"]["json_schema"]["type"] == "object"
    assert dumped["event_kinds"]["hunt"]["payload"]["required"] == ["prey"]


@pytest.mark.parametrize("extra", [
    {"provenance": {"forca": {"page": 0}}},
    {"provenance": {"inexistente": {"page": 3}}},
    {"provenance": {"forca": {"page": 3, "note": "x"}}},
    {"parts": {"life_state": {"label": "Estado", "json_schema": {"type": "array"}}}},
    {"parts": {"Life": {"label": "Estado", "json_schema": {"type": "object"}}}},
    {"parts": {"forca": {"label": "Força", "json_schema": {"type": "object"}}}},
    {"event_kinds": {"hunt": {"payload": {"type": "object"}}}},
    {"event_kinds": {"hunt": {"label": "Caçada", "payload": {"type": "object", "description": "x" * 20000}}}},
])
def test_malformed_document_parts_are_rejected(extra):
    with pytest.raises(ValidationError):
        TemplateDraft.model_validate(draft(**extra))


def test_partitioned_documents_carry_declared_parts_only():
    partitioned = {
        "name": "Modelo do livro",
        "primitives": [{"id": "forca", "label": "Força", "kind": "number", "min": 0, "max": 5}],
        "provenance": {"forca": {"page": 12}},
    }
    compiled = normalize_template_document(partitioned)
    assert compiled["provenance"] == {"forca": {"source_id": None, "page": 12}}
    assert "parts" not in compiled and "event_kinds" not in compiled
    assert "provenance" not in normalize_template_document({**partitioned, "provenance": {}})


def test_strict_check_still_rejects_unknown_keys_inside_parts():
    partitioned = {
        "name": "Modelo do livro",
        "primitives": [{"id": "forca", "label": "Força", "kind": "number", "min": 0, "max": 5}],
        "provenance": {"forca": {"page": 12, "execute": "x"}},
    }
    with pytest.raises(ValueError):
        normalize_template_document(partitioned)
