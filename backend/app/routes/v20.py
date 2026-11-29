from typing import Any, Literal, Self
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator

from app.services import supabase_rpc
from app.services.v20_vampire import V20RollRequest, V20RollResponse, roll_unlinked
from app.routes.generators import require_signed_in_user


router = APIRouter(prefix="/api/v1/system-rolls/vampire-v20", tags=["vampire-v20"])


class V20ActionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    operation_id: UUID
    action: Literal["sangue", "cura", "dano", "sangue_inicial", "frenesi", "rotschreck", "degeneracao", "alimentar", "torpor", "despertar", "morte_final", "acordar", "laco_sangue", "diablerie"]
    amount: StrictInt | None = Field(default=None, ge=1, le=50)
    kind: Literal["contundente", "letal", "agravado"] | None = None
    difficulty: StrictInt | None = Field(default=None, ge=2, le=10)
    turn: str | None = Field(default=None, pattern=r"^[A-Za-z0-9:._-]{1,80}$")
    note: str | None = Field(default=None, min_length=12, max_length=240)
    subject: str | None = Field(default=None, min_length=1, max_length=120)
    victim_generation: StrictInt | None = Field(default=None, ge=3, le=16)
    target_generation: StrictInt | None = Field(default=None, ge=3, le=16)

    @model_validator(mode="after")
    def confirm_generation_decision(self) -> Self:
        if (self.victim_generation is None) != (self.target_generation is None):
            raise ValueError("informe a geração da vítima e a geração resultante")
        if self.target_generation is not None and self.action != "diablerie":
            raise ValueError("a geração só pode ser informada em uma diablerie")
        return self


@router.post("", response_model=V20RollResponse)
async def roll_v20(
    payload: V20RollRequest,
    authorization: str | None = Header(default=None),
    _: None = Depends(require_signed_in_user),
) -> Any:
    if payload.sheet_id is None:
        return roll_unlinked(payload)
    return await supabase_rpc.call_rpc("v20_execute", authorization or "", {
        "p_sheet_id": str(payload.sheet_id), "p_operation_id": str(payload.operation_id),
        "p_action": "roll", "p_input": payload.model_dump(mode="json", exclude={"sheet_id", "operation_id"}),
    })


@router.get("/sheets/{sheet_id}/state")
async def get_state(
    sheet_id: UUID,
    authorization: str | None = Header(default=None),
    _: None = Depends(require_signed_in_user),
) -> Any:
    state = await supabase_rpc.call_rpc("v20_state", authorization or "", {"p_sheet_id": str(sheet_id)})
    if state is None:
        raise HTTPException(status_code=404, detail="ficha V20 indisponível")
    return state


@router.post("/sheets/{sheet_id}/actions")
async def act(
    sheet_id: UUID,
    payload: V20ActionRequest,
    authorization: str | None = Header(default=None),
    _: None = Depends(require_signed_in_user),
) -> Any:
    return await supabase_rpc.call_rpc("v20_execute", authorization or "", {
        "p_sheet_id": str(sheet_id), "p_operation_id": str(payload.operation_id),
        "p_action": payload.action, "p_input": payload.model_dump(mode="json", exclude={"operation_id", "action"}, exclude_none=True),
    })
