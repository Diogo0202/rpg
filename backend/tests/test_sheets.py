from uuid import UUID

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.adapters.inbound.http import sheets
from app.adapters.inbound.http.sheets import SheetCreate, SheetUpdate
from app.application.sheets.service import template_fields as _template_fields
from app.application.sheets.service import validate_values as _validate_values
from app.domain.errors import InvalidInput


sheets_app = FastAPI()
sheets_app.include_router(sheets.router)
client = TestClient(sheets_app)
TEMPLATE_SCHEMA = {
    "fields": [
        {"id": "character_name", "label": "Nome", "kind": "text"},
        {"id": "strength", "label": "Força", "kind": "number"},
        {"id": "clan", "label": "Clã", "kind": "select", "options": ["Brujah", "Toreador"]},
        {"id": "active", "label": "Ativo", "kind": "checkbox"},
        {"id": "inventory", "label": "Inventário", "kind": "collection"},
        {"id": "pool", "label": "Parada", "kind": "formula", "expression": "strength + 2"},
    ]
}


def test_modular_sheet_payload_and_field_validation() -> None:
    sheet = SheetCreate(
        template_id=UUID("00000000-0000-0000-0000-000000000001"),
        name="Mara Vale",
        values={"character_name": "Mara Vale", "strength": 3, "clan": "Brujah", "active": True, "inventory": []},
        portrait_path="00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002/00000000-0000-0000-0000-000000000003.webp",
    )
    assert sheet.values["strength"] == 3
    fields = _template_fields({"schema": TEMPLATE_SCHEMA})
    _validate_values(sheet.values, fields)
    _validate_values({"pool": None}, fields)


@pytest.mark.parametrize(
    "values",
    [
        {"not_in_template": "value"},
        {"strength": True},
        {"clan": "Ventrue"},
        {"active": "yes"},
        {"inventory": {}},
        {"pool": 7},
    ],
)
def test_modular_sheet_rejects_unknown_or_mistyped_fields(values: dict[str, object]) -> None:
    with pytest.raises(InvalidInput):
        _validate_values(values, _template_fields({"schema": TEMPLATE_SCHEMA}))


def test_modular_sheet_requires_non_calculated_required_fields() -> None:
    fields = _template_fields({"schema": {"fields": [{"id": "character_name", "label": "Nome", "kind": "text", "required": True}]}})
    with pytest.raises(InvalidInput, match="campo obrigatório ausente"):
        _validate_values({}, fields)


def test_sheet_payload_requires_version_and_rejects_extra_fields() -> None:
    with pytest.raises(ValidationError):
        SheetUpdate(name="Mara")
    with pytest.raises(ValidationError):
        SheetUpdate(expected_version=1, owner_id="attacker")


def test_sheet_routes_require_a_supabase_session(monkeypatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "public-test-key")
    response = client.get("/api/v1/campaigns/00000000-0000-0000-0000-000000000001/sheets")
    assert response.status_code == 401


@pytest.mark.parametrize(("upstream", "expected"), [(401, 401), (403, 403)])
def test_recusa_do_rls_nao_vira_sessao_invalida(upstream: int, expected: int) -> None:
    """403 do PostgREST é falta de permissão: a resposta não pode mandar entrar de novo."""
    from app.adapters.outbound.supabase.rest_client import _raise_for_table_status
    from app.domain.errors import Forbidden, Unauthenticated

    with pytest.raises({401: Unauthenticated, 403: Forbidden}[expected]):
        _raise_for_table_status(httpx.Response(upstream), has_payload=True)
