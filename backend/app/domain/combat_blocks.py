"""Blocos de combate por sistema, escalados por dificuldade (GER-05).

Cada número e cada estatística do bloco traz sua procedência: ``conferido`` (livro, edição e página
impressa lidos) ou ``pendente`` (motivo). Em Shadowlords a seed escolhe uma ficha
do bestiário e copia os números dela. Em O Um Anel, "padrao" e "chefe" copiam
fichas fixas de tradução não oficial, e a ordem de ação vem da mesma espécie de
fonte. Os demais números são do projeto.
Ver docs/REGRAS_BLOCOS_COMBATE_CONFERENCIA_20261229.md.

O resultado é determinístico: a mesma seed, sistema e dificuldade geram o mesmo
bloco, e para uma seed fixa a dificuldade mais alta nunca reduz vida, defesa nem
iniciativa. A exceção são as fichas de O Um Anel sem valor de Bloqueio, que gravam
defesa 0 como marcador.
"""

from __future__ import annotations

import hashlib
from random import Random
from typing import Any, Literal, NamedTuple

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, StrictStr, model_validator


CombatSystem = Literal["v5", "v3", "hunter", "one_ring", "sotdl", "shadowlords"]
CombatTier = Literal["fraco", "padrao", "perigoso", "chefe"]

COMBAT_SYSTEMS: tuple[CombatSystem, ...] = ("v5", "v3", "hunter", "one_ring", "sotdl", "shadowlords")
COMBAT_TIERS: tuple[CombatTier, ...] = ("fraco", "padrao", "perigoso", "chefe")
SYSTEM_LABELS: dict[str, str] = {
    "v5": "Vampiro: A Máscara 5ª edição",
    "v3": "Vampiro: A Máscara 3ª edição",
    "hunter": "Caçador: A Revanche",
    "one_ring": "O Um Anel",
    "sotdl": "Shadow of the Demon Lord",
    "shadowlords": "Shadowlords",
}
TIER_LABELS: dict[str, str] = {"fraco": "Fraco", "padrao": "Padrão", "perigoso": "Perigoso", "chefe": "Chefe"}
MAX_INITIATIVE = 1000
MAX_HEALTH = 1000

StatValue = StrictInt | StrictStr | StrictBool

SHADOWLORDS_SOURCE = "Shadowlords Mini System, 3ª edição"
_NUMBER_FIELDS = ("initiative", "initiative_rule", "health", "defense", "attack", "damage")

_PENDING_REASONS: dict[str, str] = {
    "v5": "Número do projeto. Não há livro básico de V5 legível como fonte.",
    "v3": "Número do projeto. O material de V3 sobre antagonistas e combate que foi lido não é edição oficial.",
    "hunter": "Número do projeto. O livro básico de Caçador: A Revanche disponível não devolve texto.",
    "one_ring": "Número do projeto. Não há ficha utilizável para esta dificuldade.",
    "sotdl": "Número do projeto. Não há fonte aceita de Shadow of the Demon Lord.",
}
_SI_REASON = "Número do projeto, calculado pelo painel da Segunda Inquisição; não vem de livro."


class FieldProvenance(BaseModel):
    """Situação de um número exibido no bloco."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    status: Literal["conferido", "pendente"]
    source: StrictStr | None = Field(default=None, min_length=1, max_length=160)
    page: StrictInt | None = Field(default=None, ge=1)
    reason: StrictStr | None = Field(default=None, min_length=1, max_length=200)
    unofficial: StrictBool = Field(default=False, exclude_if=lambda value: value is False)

    @model_validator(mode="after")
    def require_evidence(self) -> "FieldProvenance":
        if self.status == "conferido" and (self.source is None or self.page is None or self.reason is not None):
            raise ValueError("item conferido exige fonte e página, sem motivo de pendência")
        if self.unofficial and self.status != "conferido":
            raise ValueError("só item conferido pode citar tradução não oficial")
        if self.status == "pendente" and (self.reason is None or self.page is not None or self.source is not None):
            raise ValueError("item pendente exige motivo, sem fonte nem página")
        return self


def review_note_for(pending: int) -> str:
    if pending == 0:
        return "Todos os números deste bloco foram conferidos no livro citado."
    return f"{pending} item(ns) pendente(s): conferir no livro do sistema antes de usar."


class SheetCopy(NamedTuple):
    """Números e efeito de uma ficha do bestiário de Shadowlords (CC BY-NC-SA 4.0)."""

    name: str
    page: int
    defense: int
    health: int
    attack: str
    damage: str
    effect: str = ""


# A correspondência entre dificuldade e criatura é escolha do projeto; o manual
# não classifica o bestiário por dificuldade. Entraram fichas com dado de dano
# escrito, em faixas de Defesa e Pontos de Vida que não se cruzam para baixo.
SHADOWLORDS_SHEETS: dict[str, tuple[SheetCopy, ...]] = {
    "fraco": (
        SheetCopy("Cão Selvagem", 65, 12, 6, "1 Mordida (1d6 + Doença)", "1d6 + Doença",
                  effect="Doença: morte em 2d6 dias."),
        SheetCopy("Dorode", 65, 12, 6, "1 Chifre (1d6)", "1d6",
                  effect="Fere demônios e sombras como arma mágica. Alguns curam ferimentos (1 em 1d6)."),
        SheetCopy("Lobo", 65, 12, 6, "1 Mordida (2d6)", "2d6"),
        SheetCopy("Cadáver Congelado", 72, 12, 6, "1 Toque Congelante (1d6 + Congelação)", "1d6 + Congelação",
                  effect="Congelação. Paralisia: 1 a 3 em 1d6."),
        SheetCopy("Quinute Zelador", 73, 12, 6, "1 Mordida (1d6)", "1d6",
                  effect="Não luta. Voa para longe do perigo."),
    ),
    "padrao": (
        SheetCopy("Corpo Seco", 72, 12, 12, "1 Toque Necrótico (1d6 + Doença)", "1d6 + Doença",
                  effect="Doença: morte em 2d6 dias."),
        SheetCopy("Aranha Gigante", 65, 13, 12, "1 Mordida (2d6 + Veneno)", "2d6 + Veneno",
                  effect="Veneno. Paralisia: 1 a 3 em 1d6."),
        SheetCopy("Abutre Gigante", 65, 12, 18, "1 Bico (3d6)", "3d6"),
        SheetCopy("Urso", 65, 12, 18, "1 Mordida (3d6)", "3d6"),
        SheetCopy("Criatura Simiesca", 70, 13, 18, "2 Garras (1d6 cada) ou 1 Mordida (2d6)", "Garras 1d6; Mordida 2d6",
                  effect="Escala superfícies íngremes."),
    ),
    "perigoso": (
        SheetCopy("Aberração Aracnoide", 64, 13, 24, "2 Garras (1d6 cada) ou 1 Mordida (2d6)", "Garras 1d6; Mordida 2d6",
                  effect=("Sob fome ou medo pode mudar de forma (1 ou 2 em 1d6: mudança imediata). A saliva exposta "
                          "ao sol vira lâminas que ferem demônios e sombras, frágeis (quebram com 1 a 4 em 1d6 após "
                          "um golpe certeiro).")),
        SheetCopy("Serpente Gigante", 65, 13, 24, "1 Mordida (3d6 + Veneno)", "3d6 + Veneno",
                  effect="Veneno: morte em 1d6 horas."),
        SheetCopy("Aroque", 66, 13, 24, "2 Garras (2d6 cada) ou 1 Mordida (3d6)", "Garras 2d6; Mordida 3d6"),
        SheetCopy("Chossora", 66, 14, 24, "2 Pinças (2d6 cada)", "2d6"),
        SheetCopy("Vortrax", 66, 14, 36, "1 Mordida (2d6) ou Baforada de Fogo (3d6)", "Mordida 2d6; Baforada 3d6",
                  effect=("O hálito causa náusea e pode tirar a consciência (1 ou 2 em 1d6). Só armas mágicas ou "
                          "feitiços ferem.")),
    ),
    "chefe": (
        SheetCopy("Lagarto Gigante", 65, 14, 48, "1 Mordida (3d6)", "3d6"),
        SheetCopy("Arthax", 71, 15, 54, "2 Garras (1d6 cada), 1 Mordida (2d6) ou 1 Chifre (3d6)",
                  "Garras 1d6; Mordida 2d6; Chifre 3d6",
                  effect="Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo."),
        SheetCopy("Druggur", 71, 15, 60, "1 Feitiço, 1 Mordida (2d6) ou Baforada de Fogo (3d6)",
                  "Mordida 2d6; Baforada 3d6",
                  effect=("Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo. Telepatia e olhar "
                          "enfeitiçante.")),
        SheetCopy("Gelruth", 71, 15, 72, "2 Garras (2d6 cada) ou 1 Mordida (3d6)", "Garras 2d6; Mordida 3d6",
                  effect="Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo."),
        SheetCopy("Zozar", 71, 15, 78, "2 Garras (2d6 cada), 1 Mordida (3d6) ou Baforada de Fogo (3d6)",
                  "Garras 2d6; Mordida 3d6; Baforada 3d6",
                  effect="Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo."),
    ),
}


class OneRingSheet(NamedTuple):
    """Ficha de adversário de "As Velhas Minas Anãs" (tradução não oficial)."""

    name: str
    page: int
    level: int
    health: int
    might: int
    hate: int | str
    armour: int
    attack: str
    damage: str
    effect: str


ONE_RING_MINES_SOURCE = "As Velhas Minas Anãs"
ONE_RING_RULES_SOURCE = "O Um Anel, 2ª edição, beta 2.1"
# A dificuldade de cada ficha é escolha do projeto. "fraco" e "perigoso" não têm ficha.
ONE_RING_SHEETS: dict[str, OneRingSheet] = {
    "padrao": OneRingSheet(
        "Aparição da Neve", 7, level=4, health=16, might=1, hate=4, armour=3,
        attack="Lâmina de Gelo 3", damage="Dano 4, Ferimento 16 (Perfurar)",
        effect=("Imorredouro: 1 de Ódio cancela um Ferimento; se um dano a levaria a Resistência 0, 1 de Ódio "
                "devolve a Resistência cheia. Não vale contra arma mágica com a Maldição dos Mortos-vivos. "
                "Desumano: Intimidar Inimigo só a afeta com sucesso Mágico. Congelar o Sangue: na 1ª rodada, "
                "heróis que a veem ganham 2 de Sombra (Pavor); quem falha no teste de Sombra fica desanimado, "
                "com testes desfavorecidos até o fim da luta."),
    ),
    "chefe": OneRingSheet(
        "Besta de Angmar", 6, level=9, health=70, might=2, hate="6 (9)", armour=3,
        attack="Mordida 2 (3); Garras 2 (3). Entre parênteses: só depois de devorar uma vítima",
        damage="Mordida: Dano 6, Ferimento 14 (Perfurar); Garras: Dano 6, Ferimento 14 (Agarrar)",
        effect=("Ódio, Mordida e Garras entre parênteses só valem depois que ela devora uma vítima. Fome "
                "antinatural: começa lenta; ao devorar, volta ao máximo de Resistência e Ódio, cura Ferimentos "
                "e ganha Feroz. Feroz: 1 de Ódio dá (1d) e ataque Favorecido. Força Horrível: num Golpe "
                "Perfurante, 1 de Ódio torna a Proteção do alvo Desfavorável. Resistência hedionda: o dano que "
                "a levaria a 0 vira Golpe Perfurante; se sobreviver, volta à Resistência total. Causar Medo: "
                "1 de Ódio, heróis à vista ganham 2 de Sombra (Pavor); quem falha no teste fica assustado e não "
                "gasta Esperança até o fim da luta. Pele Grossa: 1 de Ódio dá (2d) na Proteção."),
    ),
}


def _one_ring_order() -> tuple[str, dict[str, FieldProvenance]]:
    rule = "Os heróis agem primeiro e os adversários depois. Adversários não escolhem postura."
    return rule, {
        "initiative": FieldProvenance(
            status="pendente",
            reason="A fonte não dá valor de iniciativa; o 0 é marcador do projeto, para o adversário agir por último."),
        "initiative_rule": FieldProvenance(
            status="conferido", source=ONE_RING_RULES_SOURCE, page=97, unofficial=True),
    }


def _one_ring_sheet(sheet: OneRingSheet) -> tuple[dict[str, Any], dict[str, FieldProvenance]]:
    rule, provenance = _one_ring_order()
    source = f"{ONE_RING_MINES_SOURCE}, ficha {sheet.name}"
    copied = FieldProvenance(status="conferido", source=source, page=sheet.page, unofficial=True)
    data = {
        "initiative": 0, "initiative_rule": rule,
        "health": sheet.health, "health_label": "Resistência",
        "defense": 0, "defense_label": "Bloqueio",
        "attack": sheet.attack, "damage": sheet.damage,
        "stats": {"nível_atributo": sheet.level, "poder": sheet.might, "ódio": sheet.hate,
                  "armadura": sheet.armour, "efeito": sheet.effect},
    }
    provenance.update({key: copied for key in ("health", "attack", "damage", *_stat_keys(data["stats"]))})
    provenance["defense"] = copied.model_copy(update={"source": f"{source}, Bloqueio sem valor"})
    return data, provenance


def _stat_keys(stats: dict[str, Any]) -> list[str]:
    """Toda estatística exibida pede procedência, inclusive efeito escrito sem dígito."""
    return [f"stats.{key}" for key in stats]


def _pending(reason: str, stats: dict[str, Any]) -> dict[str, FieldProvenance]:
    item = FieldProvenance(status="pendente", reason=reason)
    return {key: item for key in (*_NUMBER_FIELDS, *_stat_keys(stats))}


class CombatBlock(BaseModel):
    """Bloco validado; ``initiative`` e ``health`` alimentam o participante da cena."""

    model_config = ConfigDict(extra="forbid")

    system: CombatSystem
    system_label: StrictStr
    tier: CombatTier
    tier_label: StrictStr
    seed: StrictInt = Field(ge=0, lt=2**64)
    initiative: StrictInt = Field(ge=0, le=MAX_INITIATIVE)
    initiative_rule: StrictStr = Field(min_length=1, max_length=200)
    health: StrictInt = Field(ge=1, le=MAX_HEALTH)
    health_label: StrictStr = Field(min_length=1, max_length=60)
    defense: StrictInt = Field(ge=0, le=100)
    defense_label: StrictStr = Field(min_length=1, max_length=60)
    attack: StrictStr = Field(min_length=1, max_length=120)
    damage: StrictStr = Field(min_length=1, max_length=120)
    stats: dict[StrictStr, StatValue] = Field(max_length=20)
    abilities: list[StrictStr] = Field(max_length=6)
    provenance: dict[StrictStr, FieldProvenance]
    needs_book_check: StrictBool
    review_note: StrictStr

    @model_validator(mode="after")
    def keep_provenance_complete(self) -> "CombatBlock":
        required = {*_NUMBER_FIELDS, *_stat_keys(self.stats)}
        if set(self.provenance) != required:
            raise ValueError("cada número do bloco precisa de exatamente um item de procedência")
        pending = sum(item.status == "pendente" for item in self.provenance.values())
        if self.needs_book_check != (pending > 0) or self.review_note != review_note_for(pending):
            raise ValueError("o aviso de conferência precisa seguir os itens pendentes")
        return self


def _assemble(data: dict[str, Any], provenance: dict[str, FieldProvenance]) -> CombatBlock:
    pending = sum(item.status == "pendente" for item in provenance.values())
    return CombatBlock(**data, provenance=provenance, needs_book_check=pending > 0, review_note=review_note_for(pending))


def _shadowlords(tier: str, rng: Random) -> tuple[dict[str, Any], dict[str, FieldProvenance]]:
    sheet = rng.choice(SHADOWLORDS_SHEETS[tier])
    copied = FieldProvenance(status="conferido", source=f"{SHADOWLORDS_SOURCE}, ficha {sheet.name}", page=sheet.page)
    data = {
        "initiative": 0,
        "initiative_rule": "Sem valor de iniciativa: quem tem a habilidade Prontidão age primeiro.",
        "health": sheet.health, "health_label": "Pontos de Vida",
        "defense": sheet.defense, "defense_label": "Defesa",
        "attack": sheet.attack, "damage": sheet.damage, "stats": {"efeito": sheet.effect} if sheet.effect else {},
    }
    provenance = {key: copied for key in ("health", "defense", "attack", "damage", *_stat_keys(data["stats"]))}
    provenance["initiative"] = FieldProvenance(
        status="pendente", reason="O manual não define valor de iniciativa; o 0 é marcador do projeto.")
    provenance["initiative_rule"] = FieldProvenance(status="conferido", source=SHADOWLORDS_SOURCE, page=51)
    return data, provenance


_ABILITIES = {
    "fraco": ("Recua quando perde metade da saúde.", "Chama ajuda em vez de lutar até o fim."),
    "padrao": ("Coordena um ataque com um aliado por cena.", "Usa cobertura sempre que possível."),
    "perigoso": ("Ignora a primeira penalidade por ferimento da cena.", "Pressiona o alvo mais ferido."),
    "chefe": ("Age duas vezes na primeira rodada.", "Tem uma rota de fuga preparada.", "Comanda subordinados próximos."),
}


def _rng(system: str, seed: int) -> Random:
    return Random(f"combat-block:{system}:{seed}")


def build_combat_block(system: CombatSystem, tier: CombatTier, seed: int) -> CombatBlock:
    """Gera o bloco de combate do sistema e da dificuldade pedidos."""
    if system not in COMBAT_SYSTEMS:
        raise ValueError("sistema de combate desconhecido")
    if tier not in COMBAT_TIERS:
        raise ValueError("dificuldade deve ser fraco, padrao, perigoso ou chefe")
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed < 2**64:
        raise ValueError("seed deve ser um inteiro entre 0 e 2^64 - 1")
    t = COMBAT_TIERS.index(tier)
    rng = _rng(system, seed)
    j = [rng.randint(0, 1) for _ in range(6)]
    data: dict[str, Any]
    provenance: dict[str, FieldProvenance] | None = None
    if system == "v5":
        attack = (3, 5, 7, 9)[t] + j[0]
        data = {
            "initiative": (3, 5, 6, 8)[t] + j[1],
            "initiative_rule": "Ordem por Destreza + Prontidão; conferir no livro.",
            "health": (4, 6, 8, 11)[t] + j[2], "health_label": "Vitalidade",
            "defense": max(1, attack - 1 - j[3]), "defense_label": "Parada de esquiva",
            "attack": f"Parada {attack} (d10, dificuldade da cena)",
            "damage": f"+{(1, 2, 3, 4)[t]} superficial; agravado conforme a arma",
            "stats": {"parada_ataque": attack, "força_de_vontade": (2, 4, 5, 7)[t] + j[4], "parada_social": (2, 3, 5, 6)[t] + j[5]},
        }
    elif system == "v3":
        attack = (4, 6, 8, 10)[t] + j[0]
        base = (4, 6, 7, 9)[t] + j[1]
        data = {
            "initiative": base + rng.randint(1, 10),
            "initiative_rule": f"Destreza + Raciocínio ({base}) + 1d10 já rolado pela seed.",
            "health": (7, 7, 8, 10)[t], "health_label": "Níveis de vitalidade",
            "defense": (2, 3, 4, 6)[t] + j[2], "defense_label": "Absorção",
            "attack": f"Parada {attack} (dificuldade 6)",
            "damage": f"{(3, 4, 6, 8)[t] + j[3]} dados de dano (dificuldade 6)",
            "stats": {"parada_ataque": attack, "força_de_vontade": (3, 5, 6, 8)[t] + j[4], "esquiva": (1, 2, 3, 4)[t] + j[5]},
        }
    elif system == "hunter":
        attack = (3, 4, 6, 8)[t] + j[0]
        data = {
            "initiative": (3, 4, 6, 7)[t] + j[1],
            "initiative_rule": "Ordem por Destreza + Prontidão; conferir no livro.",
            "health": (4, 5, 7, 10)[t] + j[2], "health_label": "Vitalidade",
            "defense": (2, 3, 5, 6)[t] + j[3], "defense_label": "Parada de defesa",
            "attack": f"Parada {attack} (d10)",
            "damage": f"+{(1, 2, 3, 4)[t]} de dano da arma",
            "stats": {"parada_ataque": attack, "força_de_vontade": (2, 3, 5, 6)[t] + j[4], "ameaça": (1, 2, 3, 4)[t]},
        }
    elif system == "one_ring" and tier in ONE_RING_SHEETS:
        data, provenance = _one_ring_sheet(ONE_RING_SHEETS[tier])
    elif system == "one_ring":
        level = (2, 4, 5, 7)[t] + j[0]
        rule, order = _one_ring_order()
        data = {
            "initiative": 0,
            "initiative_rule": rule,
            "health": (8, 16, 28, 48)[t] + 2 * j[1], "health_label": "Resistência",
            "defense": (0, 1, 2, 4)[t] + j[2], "defense_label": "Bloqueio",
            "attack": f"Nível de atributo {level} (d12 + dados de sucesso)",
            "damage": f"Dano {(2, 4, 5, 7)[t] + j[3]}; ferimento NA {(12, 14, 16, 18)[t]}",
            "stats": {"nível_atributo": level, "poder": (1, 1, 2, 3)[t], "ódio_ou_determinação": (1, 3, 5, 8)[t] + j[4], "armadura_dados": (1, 2, 3, 4)[t]},
        }
    elif system == "sotdl":
        speed = (10, 10, 12, 14)[t] + j[0]
        dice = (1, 2, 4, 6)[t] + j[1]
        data = {
            "initiative": speed,
            "initiative_rule": "Turno rápido ou lento; o valor (Deslocamento) só ordena a cena.",
            "health": (10, 25, 50, 100)[t] + 3 * j[2], "health_label": "Vida",
            "defense": (11, 13, 15, 18)[t] + j[3], "defense_label": "Defesa",
            "attack": f"Ataque +{(1, 2, 3, 4)[t]} com {(0, 1, 1, 2)[t]} dádiva(s)",
            "damage": f"{dice}d6",
            "stats": {"dificuldade": (5, 25, 50, 100)[t], "percepção": (9, 10, 12, 14)[t] + j[4], "força": (10, 11, 13, 15)[t] + j[5], "deslocamento": speed},
        }
    else:
        data, provenance = _shadowlords(tier, rng)
    # Bloco copiado de ficha não leva sugestão do projeto: ela pode contrariar a ficha.
    abilities = [] if provenance is not None else list(_ABILITIES[tier])
    if provenance is None:
        provenance = _pending(_PENDING_REASONS[system], data["stats"])
        if system == "one_ring":
            provenance.update(order)
    return _assemble({
        "system": system, "system_label": SYSTEM_LABELS[system], "tier": tier, "tier_label": TIER_LABELS[tier],
        "seed": seed, "abilities": abilities, **data,
    }, provenance)


def second_inquisition_tier(level: int) -> CombatTier:
    """Nivel de alerta da SI convertido para a dificuldade do bloco."""
    if level <= 1:
        return "fraco"
    return ("padrao", "perigoso", "chefe")[min(level, 4) - 2]


def deterministic_seed(*parts: str) -> int:
    """Seed estavel derivada de identificadores (para respostas da SI)."""
    digest = hashlib.sha256("|".join(parts).encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big")


def second_inquisition_block(stats: dict[str, Any], level: int, seed: int) -> CombatBlock:
    """Bloco V5 da equipe de contencao usando os numeros que o painel da SI mostrou."""
    block = build_combat_block("v5", second_inquisition_tier(level), seed)
    pool = stats.get("combat_pool")
    health = stats.get("health")
    armor = stats.get("armor")
    if not all(type(value) is int for value in (pool, health, armor)):
        raise ValueError("resposta da SI sem estatísticas de combate válidas")
    team = stats.get("team_size") if type(stats.get("team_size")) is int else 1
    values = {
        **block.model_dump(exclude={"provenance", "needs_book_check", "review_note"}),
        "health": max(1, min(MAX_HEALTH, health)),
        "attack": f"Parada {pool} (d10, dificuldade da cena)",
        "defense": max(0, min(100, armor)),
        "defense_label": "Proteção",
        "stats": {**block.stats, "parada_ataque": pool, "agentes": team},
    }
    return _assemble(values, _pending(_SI_REASON, values["stats"]))
