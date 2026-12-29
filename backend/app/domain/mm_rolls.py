"""Mutantes & Malfeitores 3ª edição: testes, ataques e salvamentos (Módulo Básico, p. do PDF 14-17, 105 e 183-187).

As funções resolve_* são puras e recebem o d20; as roll_* sorteiam no servidor. O celular repete o
cálculo com os casos de shared/rules/mm-roll-vectors.json.
"""

from __future__ import annotations

import secrets
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

from app.domain.roll_activity import RollChronicleContext

Effect = Literal["damage", "affliction", "other"]

# Dano: grau de falha -> condição; do grau 4 em diante vale o último (p. 105).
_DAMAGE_CONDITIONS: dict[int, list[str]] = {1: [], 2: ["tonto"], 3: ["abatido"], 4: ["incapacitado"]}
# Capanga que falha sofre o pior grau do efeito (p. 187). Outros efeitos não têm grau máximo comum.
_MINION_WORST: dict[str, int] = {"damage": 4, "affliction": 3}


class MmCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bonus: StrictInt = Field(ge=-20, le=60)
    dc: StrictInt = Field(ge=0, le=60)
    circumstance: StrictInt = Field(default=0, ge=-10, le=10)
    routine: StrictBool = False
    hero_point: StrictBool = False
    chronicle: RollChronicleContext | None = None


class MmAttackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bonus: StrictInt = Field(ge=-20, le=60)
    defense: StrictInt = Field(ge=0, le=60)
    rank: StrictInt = Field(ge=0, le=40)
    circumstance: StrictInt = Field(default=0, ge=-10, le=10)
    routine: StrictBool = False
    critical_threat: StrictInt = Field(default=20, ge=16, le=20)
    effect: Effect
    chronicle: RollChronicleContext | None = None


class MmResistanceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bonus: StrictInt = Field(ge=-20, le=60)
    rank: StrictInt = Field(ge=0, le=40)
    effect: Effect
    penalty: StrictInt = Field(default=0, ge=0, le=50)
    minion: StrictBool = False
    staggered: StrictBool = False
    hero_point: StrictBool = False
    critical: StrictBool = False
    chronicle: RollChronicleContext | None = None


class MmCheckResponse(BaseModel):
    kind: Literal["check"] = "check"
    success: bool
    degrees: int
    d20: int
    routine: bool
    hero_point: bool
    bonus: int
    circumstance: int
    total: int
    dc: int
    natural_20: bool
    verdict: str


class MmAttackResponse(BaseModel):
    kind: Literal["attack"] = "attack"
    d20: int
    routine: bool
    bonus: int
    circumstance: int
    total: int
    defense: int
    hit: bool
    critical: bool
    rank: int
    resistance_dc: int | None
    verdict: str


class MmResistanceResponse(BaseModel):
    kind: Literal["resistance"] = "resistance"
    success: bool
    degrees: int
    effect: Effect
    d20: int
    hero_point: bool
    bonus: int
    penalty: int
    total: int
    dc: int
    natural_20: bool
    minion: bool
    toughness_penalty_added: int
    conditions: list[str]
    verdict: str


def _degree(total: int, dc: int, natural_20: bool) -> tuple[bool, int]:
    # A tabela da p. 15 do PDF conta a falha por 1 a 5 como um grau e o sucesso por +5 como dois.
    success = total >= dc
    degrees = (total - dc) // 5 + 1 if success else (dc - total - 1) // 5 + 1
    if natural_20:
        # O 20 natural sobe um passo na escala, que não tem zero: falha de um grau vira sucesso.
        if success:
            degrees += 1
        elif degrees == 1:
            success = True
        else:
            degrees -= 1
    return success, degrees


def _boosted(d20: int, hero_point: bool) -> int:
    """Na rerrolagem heroica, 1 a 10 somam 10. O 20 natural continua sendo só o do dado."""
    return d20 + 10 if hero_point and d20 <= 10 else d20


def _verdict(success: bool, degrees: int) -> str:
    return f"{'Sucesso' if success else 'Falha'}, {degrees} {'grau' if degrees == 1 else 'graus'}"


def resolve_check(payload: MmCheckRequest, d20: int) -> MmCheckResponse:
    """Em teste de rotina o dado vale 10 e não há o que rerrolar."""
    die = 10 if payload.routine else d20
    hero_point = payload.hero_point and not payload.routine
    natural_20 = not payload.routine and die == 20
    total = _boosted(die, hero_point) + payload.bonus + payload.circumstance
    success, degrees = _degree(total, payload.dc, natural_20)
    return MmCheckResponse(
        success=success, degrees=degrees, d20=die, routine=payload.routine, hero_point=hero_point,
        bonus=payload.bonus, circumstance=payload.circumstance, total=total, dc=payload.dc,
        natural_20=natural_20, verdict=_verdict(success, degrees),
    )


def resolve_attack(payload: MmAttackRequest, d20: int) -> MmAttackResponse:
    die = 10 if payload.routine else d20
    total = die + payload.bonus + payload.circumstance
    reaches = total >= payload.defense
    hit = reaches if payload.routine else die != 1 and (die == 20 or reaches)
    # Só o 20 acerta sozinho; a ameaça menor precisa alcançar a defesa como qualquer acerto (p. 183).
    critical = not payload.routine and hit and reaches and die >= payload.critical_threat
    resistance_dc = None
    if hit:
        resistance_dc = (15 if payload.effect == "damage" else 10) + payload.rank
        if critical:  # efeito aumentado (p. 183), para qualquer efeito
            resistance_dc += 5
    return MmAttackResponse(
        d20=die, routine=payload.routine, bonus=payload.bonus, circumstance=payload.circumstance, total=total,
        defense=payload.defense, hit=hit, critical=critical, rank=payload.rank, resistance_dc=resistance_dc,
        verdict="Acerto crítico" if critical else "Acerto" if hit else "Erro",
    )


def resolve_resistance(payload: MmResistanceRequest, d20: int) -> MmResistanceResponse:
    damage = payload.effect == "damage"
    penalty = payload.penalty if damage else 0
    natural_20 = d20 == 20
    total = _boosted(d20, payload.hero_point) + payload.bonus - penalty
    dc = (15 if damage else 10) + payload.rank + (5 if payload.critical else 0)
    success, degrees = _degree(total, dc, natural_20)
    worst = _MINION_WORST.get(payload.effect) if payload.minion else None
    if worst and (payload.critical or not success):
        # Capanga não tem salvamento contra crítico: sofre o pior grau direto (p. 183).
        success, degrees = False, worst
    if damage and payload.staggered and not success and degrees == 3:
        degrees = 4  # abatido de novo: vale o quarto grau (p. 105)
    # Aflição devolve só os graus: as condições são escolhidas na compra do poder.
    conditions: list[str] = []
    added = 0
    if damage and not success:
        conditions = list(_DAMAGE_CONDITIONS[min(degrees, 4)])
        added = 1 if degrees < 4 else 0
    verdict = _verdict(success, degrees)
    if damage and success:
        verdict = "Sem efeito"
    elif not success:
        verdict = " · ".join([verdict, *conditions, *(["−1 em Resistência"] if added else [])])
    return MmResistanceResponse(
        success=success, degrees=degrees, effect=payload.effect, d20=d20, hero_point=payload.hero_point,
        bonus=payload.bonus, penalty=penalty, total=total, dc=dc, natural_20=natural_20, minion=payload.minion,
        toughness_penalty_added=added, conditions=conditions, verdict=verdict,
    )


def _d20() -> int:
    return secrets.randbelow(20) + 1


def roll_mm_check(payload: MmCheckRequest) -> MmCheckResponse:
    return resolve_check(payload, _d20())


def roll_mm_attack(payload: MmAttackRequest) -> MmAttackResponse:
    return resolve_attack(payload, _d20())


def roll_mm_resistance(payload: MmResistanceRequest) -> MmResistanceResponse:
    return resolve_resistance(payload, _d20())
