"""Rolagens de Shadowlords Mini System 3ª edição, com as páginas do manual.

Manual de Horos e Rossi (Horoscope Zine), CC BY-NC-SA 4.0. Os efeitos abaixo estão em palavras próprias.
"""

from __future__ import annotations

import secrets
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

from app.domain.roll_activity import RollChronicleContext

# p.61: Maldição, d66 (primeiro d6 nas dezenas, segundo nas unidades).
SHADOWLORDS_CURSES: tuple[dict, ...] = tuple(
    {"min": low, "max": low + 1, "effect": effect, "page": 61}
    for low, effect in (
        (11, "O corpo apodrece aos poucos: 1d3 de dano por dia."),
        (13, "Os olhos ficam turvos e leitosos, e a visão piora."),
        (15, "Uma explosão de fogo atinge você: 1d6 de dano."),
        (21, "O paladar enfraquece e comer fica difícil."),
        (23, "Você vira um animal. Role 1d6: 1-3 corvo, 4-6 coruja."),
        (25, "Dois chifres pesados e pontudos crescem na sua cabeça."),
        (31, "Uma paralisia duradoura impede você de se mover."),
        (33, "Toque de Ashaza: seu modificador de Inteligência cai para -1."),
        (35, "Você vira um réptil. Role 1d6: 1-3 serpente, 4-6 lagarto."),
        (41, "Uma cabeça demoníaca cresce devagar no seu ombro direito."),
        (43, "Sopro de Vartha: seu modificador de Sabedoria cai para -1."),
        (45, "Você fica confuso e não lança feitiços por até 1d6 dias."),
        (51, "Você conjura um morto-vivo, a Sombra Dominadora (p.72)."),
        (53, "Olhar de Borka: seu modificador de Personalidade cai para -1."),
        (55, "Você conjura a besta demoníaca Nebelor (p.66)."),
        (61, "Você vira matéria. Role 1d6: 1-2 barro, 3-4 carvão, 5-6 pedra."),
        (63, "Você conjura um Demônio de Cinzas (p.67)."),
        (65, "Um raio mortal atinge você: 2d6 de dano."),
    )
)


def _d6(count: int) -> list[int]:
    return [secrets.randbelow(6) + 1 for _ in range(count)]


class ShadowlordsTestRequest(BaseModel):
    """Teste de Atributo (p.36-37). Perdição e Dádiva valendo -1 e +1 são decisão da casa."""

    model_config = ConfigDict(extra="forbid")

    modifier: StrictInt = Field(ge=-6, le=10)
    skilled: StrictBool = False
    boons: StrictInt = Field(default=0, ge=0, le=3)
    banes: StrictInt = Field(default=0, ge=0, le=3)
    target: StrictInt = Field(default=13, ge=1, le=40)
    chronicle: RollChronicleContext | None = None


class ShadowlordsRollRequest(ShadowlordsTestRequest):
    """Teste ou ataque, com o dano da arma (p.40-41)."""

    damage_dice: StrictInt = Field(default=0, ge=0, le=6)
    damage_modifier: StrictInt = Field(default=0, ge=-6, le=10)


class ShadowlordsTestResponse(BaseModel):
    dice: list[int]
    modifier: int
    skill_bonus: int
    situational: int
    total: int
    target: int
    success: bool
    missing: int
    verdict: str


class ShadowlordsRollResponse(ShadowlordsTestResponse):
    damage_dice: list[int]  # as faces roladas, para a bandeja 3D
    damage_total: int | None
    potential_damage: int | None


class ShadowlordsCurse(BaseModel):
    roll: int
    min: int
    max: int
    effect: str


class ShadowlordsSpellResponse(ShadowlordsTestResponse):
    curse: ShadowlordsCurse | None


def _test(payload: ShadowlordsTestRequest) -> ShadowlordsTestResponse:
    # Sem efeito para 3 ou 18 naturais: o manual (p.36-41) não prevê. Sucesso no empate (p.39).
    dice = _d6(3)
    skill_bonus = int(payload.skilled)  # p.48
    situational = payload.boons - payload.banes
    total = sum(dice) + payload.modifier + skill_bonus + situational
    success = total >= payload.target
    return ShadowlordsTestResponse(
        dice=dice,
        modifier=payload.modifier,
        skill_bonus=skill_bonus,
        situational=situational,
        total=total,
        target=payload.target,
        success=success,
        missing=0 if success else payload.target - total,
        verdict="Sucesso" if success else "Falha",
    )


def roll_shadowlords(payload: ShadowlordsRollRequest) -> ShadowlordsRollResponse:
    test = _test(payload)
    # O dano sai junto: se o jogador pagar PV e virar o teste (p.39), potential_damage vale.
    faces = _d6(payload.damage_dice)
    damage = max(1, sum(faces) + payload.damage_modifier) if faces else None
    return ShadowlordsRollResponse(
        **test.model_dump(),
        damage_dice=faces,
        damage_total=damage if test.success else None,
        potential_damage=damage,
    )


def shadowlords_curse(roll: int) -> ShadowlordsCurse:
    band = next(item for item in SHADOWLORDS_CURSES if item["min"] <= roll <= item["max"])
    return ShadowlordsCurse(roll=roll, min=band["min"], max=band["max"], effect=band["effect"])


def roll_shadowlords_spell(payload: ShadowlordsTestRequest) -> ShadowlordsSpellResponse:
    """p.57: falha no teste de feitiçaria sorteia a Maldição. O custo em PV é pago antes, na ficha."""
    test = _test(payload)
    curse = None
    if not test.success:
        tens, units = _d6(2)
        curse = shadowlords_curse(tens * 10 + units)
    return ShadowlordsSpellResponse(**test.model_dump(), curse=curse)


class ShadowlordsOracleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["yes_no", "golden"]


class ShadowlordsOracleResponse(BaseModel):
    die: int
    verdict: str
    outcome: str


def roll_shadowlords_oracle(payload: ShadowlordsOracleRequest) -> ShadowlordsOracleResponse:
    die = _d6(1)[0]
    if payload.kind == "yes_no":  # p.30
        outcome, verdict = ("yes", "Sim") if die <= 3 else ("no", "Não")
    else:  # p.43, Regra de Ouro: a mesa define antes quantas faces valem cada resposta; não há faixas fixas.
        outcome, verdict = "face", f"Saiu {die}"
    return ShadowlordsOracleResponse(die=die, verdict=verdict, outcome=outcome)
