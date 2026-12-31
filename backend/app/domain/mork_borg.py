"""Dados do MÖRK BORG.

As regras ficam em shared/rules/mork-borg (TypeScript), iguais na web e no celular. O servidor só
sorteia: devolve uma fila de faces por tipo de dado e a ação consome o que precisar, na ordem.
"""

from __future__ import annotations

import secrets

from pydantic import BaseModel, ConfigDict

from app.domain.roll_activity import RollChronicleContext

MORK_BORG_DICE = (2, 4, 6, 8, 10, 12, 20, 100)
# A ação mais longa é a melhoria: 6d10, d6 e quatro d6. A folga cobre as repetições de tabela.
STREAM_LENGTH = 40


class MorkBorgDiceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chronicle: RollChronicleContext | None = None


class MorkBorgDiceResponse(BaseModel):
    dice: dict[str, list[int]]


def roll_mork_borg_dice() -> MorkBorgDiceResponse:
    return MorkBorgDiceResponse(
        dice={str(sides): [secrets.randbelow(sides) + 1 for _ in range(STREAM_LENGTH)] for sides in MORK_BORG_DICE}
    )
