from __future__ import annotations

from typing import Any

from pydantic import ValidationError

from app.models import FieldKind, TemplateDraft
from app.services.creation_rules import Violation, evaluate_creation_rules
from app.services.sheet_calculations import calculate_sheet
from app.services.sheet_values import validate_sheet_values
from app.services.one_ring_creation import is_one_ring_v3, prepare_creation, evaluate_creation
from app.services.sotdl_progression import validate_sotdl_creation
from app.services import v20_vampire


def approved_template_draft(template: dict[str, Any]) -> TemplateDraft:
    """Parse an approved stored template, supporting older rows without root metadata."""
    schema = template.get("schema")
    if not isinstance(schema, dict):
        raise ValueError("template não possui um schema válido")

    draft_data = dict(schema)
    draft_data.setdefault("name", template.get("name") or "Template")
    draft_data.setdefault("version", template.get("version") or 1)
    try:
        return TemplateDraft.model_validate(draft_data)
    except ValidationError as error:
        raise ValueError("schema do template aprovado é inválido") from error


def creation_report(template: dict[str, Any], values: dict[str, Any]) -> tuple[list[str], list[Violation]]:
    """Field errors and rule violations for a draft, without raising; the wizard calls this per step."""
    draft = approved_template_draft(template)
    fields = {field.id: field.model_dump(mode="json") for field in draft.fields}
    errors: list[str] = []
    if draft.system_key == v20_vampire.V20_KEY:
        errors.extend(v20_vampire.creation_errors(values))
    if draft.system_key == "shadow-demon-lord":
        try:
            validate_sotdl_creation(values)
        except ValueError as error:
            errors.append(str(error))
    if is_one_ring_v3(template):
        report = evaluate_creation(values)
        errors.extend(problem["message"] for problem in report["errors"])
    for field_id, value in values.items():
        field = fields.get(field_id)
        if field is None:
            errors.append(f"campo desconhecido: {field_id}")
            continue
        if field["kind"] != FieldKind.number.value or isinstance(value, bool) or not isinstance(value, (int, float)):
            continue
        minimum, maximum = field.get("min"), field.get("max")
        if (minimum is not None and value < minimum) or (maximum is not None and value > maximum):
            errors.append(f"{field['label']} precisa ficar entre {minimum if minimum is not None else '-∞'} e {maximum if maximum is not None else '∞'}")
    return errors, evaluate_creation_rules(draft.creation_rules, values, {field.id: field.label for field in draft.fields}, system_key=draft.system_key)


def prepare_sheet_creation(
    template: dict[str, Any],
    name: str,
    values: dict[str, Any],
) -> tuple[TemplateDraft, str, dict[str, Any]]:
    """Normalize the sheet name, validate inputs, and calculate derived fields."""
    draft = approved_template_draft(template)

    if draft.rules_profile_version is not None and not is_one_ring_v3(template):
        raise ValueError(
            f"perfil de regras {draft.system_key or 'sem sistema'} v{draft.rules_profile_version} "
            "não tem uma fonte oficial suportada; remova o perfil para usar validação genérica"
        )

    normalized_name = name.strip()
    if not normalized_name:
        raise ValueError("nome da ficha não pode ficar vazio")

    name_field = next((field for field in draft.fields if field.character_name), None)
    if name_field is None:
        name_field = next(
            (field for field in draft.fields if field.id == "nome" and field.kind == FieldKind.text),
            None,
        )

    normalized_values = dict(values)
    if draft.system_key == v20_vampire.V20_KEY:
        errors = v20_vampire.creation_errors(normalized_values)
        if errors:
            raise ValueError("; ".join(errors))
    if draft.system_key == "shadow-demon-lord":
        validate_sotdl_creation(normalized_values)
    if name_field is not None:
        normalized_values[name_field.id] = normalized_name

    fields = {field.id: field.model_dump(mode="json") for field in draft.fields}
    if is_one_ring_v3(template):
        normalized_values = prepare_creation(normalized_values, normalized_name, list(fields.values()))
    validate_sheet_values(normalized_values, fields)
    calculation_inputs = {
        field_id: value
        for field_id, value in normalized_values.items()
        if not (
            fields[field_id]["kind"] in {FieldKind.formula.value, FieldKind.roll.value}
            and value is None
        )
    }
    calculate_sheet(draft, calculation_inputs)
    violations = evaluate_creation_rules(draft.creation_rules, normalized_values, {field.id: field.label for field in draft.fields}, system_key=draft.system_key)
    if violations:
        raise ValueError("; ".join(violation.message for violation in violations))

    persisted_values = {
        field_id: value
        for field_id, value in normalized_values.items()
        if fields[field_id]["kind"] not in {FieldKind.formula.value, FieldKind.roll.value}
    }
    return draft, normalized_name, persisted_values
