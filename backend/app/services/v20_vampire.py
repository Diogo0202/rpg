from __future__ import annotations

from secrets import randbelow
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator


V20_KEY = "vampire-v20"
STARTING_TRACKS = {
    "pontos_sangue": 0, "vontade_gasta": 0, "experiencia": 0,
    "dano_contundente": 0, "dano_letal": 0, "dano_agravado": 0,
    "em_frenesi": False, "em_rotschreck": False, "torpor": False, "morte_final": False,
}


def creation_errors(values: dict[str, Any]) -> list[str]:
    errors = []
    for field_id, initial in STARTING_TRACKS.items():
        if field_id not in values:
            continue
        value = values[field_id]
        if type(value) is not type(initial) or value != initial:
            errors.append(f"{field_id} deve começar em {str(initial).lower()}")
    bardo = values.get("disc_bardo")
    if type(bardo) in (int, float) and bardo > 0 and values.get("ordem_v20") != "Filhos de Osíris":
        errors.append("Bardo exige a ordem dos Filhos de Osíris")
    return errors


class V20RollRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pool: StrictInt = Field(ge=1, le=50)
    difficulty: StrictInt = Field(default=6, ge=2, le=10)
    specialty: bool = False
    use_willpower: bool = False
    sheet_id: UUID | None = None
    operation_id: UUID | None = None
    turn: str | None = Field(default=None, pattern=r"^[A-Za-z0-9:._-]{1,80}$")

    @model_validator(mode="after")
    def validate_sheet_roll(self) -> V20RollRequest:
        if self.sheet_id is not None and self.operation_id is None:
            raise ValueError("informe a identificação da rolagem")
        if self.use_willpower and (self.sheet_id is None or self.turn is None):
            raise ValueError("informe a ficha e o turno para gastar Força de Vontade")
        return self


class V20RollResponse(BaseModel):
    dice: list[int]
    difficulty: int
    raw_successes: int
    ones: int
    successes: int
    outcome: Literal["success", "failure", "botch"]
    willpower_spent: bool


def resolve_roll(
    dice: list[int], difficulty: int, *, specialty: bool = False, willpower: bool = False,
) -> V20RollResponse:
    raw_successes = sum(face >= difficulty for face in dice)
    if specialty:
        raw_successes += dice.count(10)
    ones = dice.count(1)
    successes = max(0, raw_successes - ones) + int(willpower)
    if successes:
        outcome = "success"
    elif not raw_successes and ones:
        outcome = "botch"
    else:
        outcome = "failure"
    return V20RollResponse(
        dice=dice, difficulty=difficulty, raw_successes=raw_successes, ones=ones,
        successes=successes, outcome=outcome, willpower_spent=willpower,
    )


def roll_unlinked(payload: V20RollRequest) -> V20RollResponse:
    return resolve_roll(
        [randbelow(10) + 1 for _ in range(payload.pool)], payload.difficulty,
        specialty=payload.specialty,
    )
