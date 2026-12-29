"""Gera conteudo original de jogo com resultados reproduziveis por seed."""

from __future__ import annotations

import secrets
from random import Random
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.domain.combat_blocks import CombatSystem, CombatTier, build_combat_block


ContentKind = Literal["npc", "enemy", "item"]


class SystemData(BaseModel):
    name: str
    fields: dict[str, Any] = Field(default_factory=dict)


class GeneratedContent(BaseModel):
    kind: ContentKind
    name: str
    summary: str
    details: dict[str, Any]
    seed: int
    system: SystemData | None = None


# Trocar o tamanho ou a ordem das listas abaixo muda o que cada seed produz.
_NPC_NAMES = (
    "Lia Vilar", "Tomás Neri", "Iara Campos", "Bento Salgueiro",
    "Nina Falcão", "Raul Sampaio", "Cora Valença", "Davi Moura",
)
_FEMININE_NPC_NAMES = frozenset({"Lia Vilar", "Iara Campos", "Nina Falcão", "Cora Valença"})
# (masculino, feminino)
_NPC_ROLES = (
    ("arquivista de bairro", "arquivista de bairro"),
    ("mecânico de autômatos", "mecânica de autômatos"),
    ("guia de vielas", "guia de vielas"),
    ("médico de plantão", "médica de plantão"),
    ("dono de uma casa de chá", "dona de uma casa de chá"),
    ("mensageiro fluvial", "mensageira fluvial"),
)
_NPC_GOALS = (
    "recuperar uma carta que nunca chegou ao destino",
    "manter aberto o abrigo que administra",
    "descobrir quem compra os mapas antigos da região",
    "pagar uma dívida sem envolver a família",
    "provar que um acidente foi provocado",
)
_NPC_SECRETS = (
    "guarda uma chave que recebeu de uma pessoa desaparecida",
    "altera discretamente os registros do próprio trabalho",
    "reconheceu um dos personagens, mas finge que não",
    "negocia informações para proteger alguém próximo",
    "recebe cartas com instruções assinadas por um nome falso",
)
_NPC_MANNERISMS = (
    ("anota nomes em pedaços de papel", "anota nomes em pedaços de papel"),
    ("fala baixo quando está nervoso", "fala baixo quando está nervosa"),
    ("sempre verifica a saída mais próxima", "sempre verifica a saída mais próxima"),
    ("coleciona botões de uniformes", "coleciona botões de uniformes"),
    ("faz pausas longas antes de responder", "faz pausas longas antes de responder"),
    ("assobia melodias incompletas", "assobia melodias incompletas"),
)

_ENEMY_NAMES = (
    "Vigia do Cais", "Cão de Cinza", "Cobrador de Máscaras",
    "Sentinela de Vidro", "Rastejante do Poço", "Batedor da Estrada",
)
_ENEMY_ROLES = ("perseguidor", "guardião", "emboscador", "controlador")
_ENEMY_TACTICS = (
    "separa o alvo do grupo antes de atacar",
    "protege a rota de fuga e recua quando fica isolado",
    "usa o terreno para limitar o movimento dos adversários",
    "pressiona quem demonstra hesitação e evita confrontos longos",
    "faz barulho para atrair reforços antes de se aproximar",
)
_ENEMY_WEAKNESSES = (
    "luz intensa revela sua posição", "não abandona o território que recebeu ordem de guardar",
    "fica vulnerável após uma investida", "tem dificuldade para distinguir vozes conhecidas",
    "evita atravessar água corrente", "se distrai com sinais de autoridade formal",
)

_ITEM_NAMES = (
    "Lanterna de Maré", "Chave de Osso Branco", "Rádio de Bolso Rachado",
    "Manto de Fibras Azuis", "Moeda do Último Trem", "Caderno de Folhas Metálicas",
)
_ITEM_TYPES = ("ferramenta", "relíquia", "consumível", "proteção", "instrumento")
# Tipos que fazem sentido para cada objeto; o sorteio antigo escolhe entre eles.
_ITEM_TYPES_BY_NAME = {
    "Lanterna de Maré": ("ferramenta", "relíquia"),
    "Chave de Osso Branco": ("ferramenta", "relíquia"),
    "Rádio de Bolso Rachado": ("ferramenta", "instrumento"),
    "Manto de Fibras Azuis": ("proteção", "relíquia"),
    "Moeda do Último Trem": ("relíquia", "consumível"),
    "Caderno de Folhas Metálicas": ("ferramenta", "instrumento", "relíquia"),
}
_ITEM_QUALITIES = ("comum", "incomum", "raro", "singular")
_ITEM_EFFECTS = (
    "aponta para a fonte de um som próximo quando fica em silêncio",
    "mantém seco um pequeno objeto guardado em seu interior",
    "emite um pulso breve quando alguém cruza uma passagem marcada",
    "reproduz uma frase gravada ao ser aquecido pela mão",
    "mostra marcas recentes que seriam invisíveis a olho nu",
    "pode ser desmontado para revelar um compartimento escondido",
)
_ITEM_COSTS = (
    "seu uso deixa um rastro fácil de reconhecer",
    "funciona uma vez antes de precisar de reparo",
    "atrai a atenção de quem conhece sua origem",
    "exige uma preparação curta e barulhenta",
    "o efeito também alcança quem estiver muito perto",
    "seu portador precisa cuidar de uma obrigação ligada ao objeto",
)


# Escala de ameaça de 1 a 5 criada para este gerador. Sem bloco de combate, a seed
# sorteia o nível; com bloco, ele segue a dificuldade pedida.
_THREAT_BY_TIER: dict[str, int] = {"fraco": 1, "padrao": 2, "perigoso": 4, "chefe": 5}
# Maior inteiro que o JSON.parse do navegador lê sem arredondar.
MAX_SERVER_SEED = 2**53 - 1


def generate_content(
    kind: ContentKind,
    *,
    seed: int | None = None,
    system: str | None = None,
    system_fields: dict[str, Any] | None = None,
    combat_system: CombatSystem | None = None,
    difficulty: CombatTier = "padrao",
) -> GeneratedContent:
    """Gera um NPC, inimigo ou item original e retorna a seed usada."""
    actual_seed = secrets.randbelow(MAX_SERVER_SEED + 1) if seed is None else seed
    if isinstance(actual_seed, bool) or not isinstance(actual_seed, int) or not 0 <= actual_seed < 2**64:
        raise ValueError("seed deve ser um inteiro entre 0 e 2^64 - 1")
    rng = Random(actual_seed)
    extension = None
    if system is not None or system_fields is not None:
        extension = SystemData(
            name=(system or "Personalizado").strip() or "Personalizado",
            fields=dict(system_fields or {}),
        )

    combat_block = None
    if combat_system is not None:
        if kind == "item":
            raise ValueError("itens não têm bloco de combate")
        # RNG separado: o bloco de combate não altera os sorteios do restante do conteúdo.
        combat_block = build_combat_block(combat_system, difficulty, actual_seed)

    if kind == "npc":
        name = rng.choice(_NPC_NAMES)
        gender = 1 if name in _FEMININE_NPC_NAMES else 0
        role = rng.choice(_NPC_ROLES)[gender]
        goal = rng.choice(_NPC_GOALS)
        secret = rng.choice(_NPC_SECRETS)
        mannerism = rng.choice(_NPC_MANNERISMS)[gender]
        details = {
            "role": role,
            "goal": goal,
            "secret": secret,
            "mannerism": mannerism,
            "first_impression": f"{name} {mannerism} enquanto conversa sobre seu trabalho como {role}.",
            "story_hook": f"A busca para {goal} pode revelar que {secret}.",
        }
        summary = f"{name} trabalha como {role} e precisa {goal}."
    elif kind == "enemy":
        name = rng.choice(_ENEMY_NAMES)
        role = rng.choice(_ENEMY_ROLES)
        tactic = rng.choice(_ENEMY_TACTICS)
        weakness = rng.choice(_ENEMY_WEAKNESSES)
        threat = rng.randint(1, 5)  # sorteado sempre, para não deslocar a mobilidade
        if combat_block is not None:
            threat = _THREAT_BY_TIER[difficulty]
        details = {
            "role": role,
            "threat_level": threat,
            "tactic": tactic,
            "weakness": weakness,
            "combat_profile": {
                "durability": 1 + threat,
                "pressure": threat,
                "mobility": rng.randint(1, 5),
            },
            "encounter_hook": f"O grupo pode evitar o confronto se descobrir que {weakness}.",
        }
        summary = f"{name} atua como {role} e representa ameaça {threat} de 5."
    elif kind == "item":
        name = rng.choice(_ITEM_NAMES)
        allowed_types = _ITEM_TYPES_BY_NAME[name]
        item_type = allowed_types[rng.choice(range(len(_ITEM_TYPES))) % len(allowed_types)]
        quality = rng.choice(_ITEM_QUALITIES)
        effect = rng.choice(_ITEM_EFFECTS)
        cost = rng.choice(_ITEM_COSTS)
        details = {
            "item_type": item_type,
            "quality": quality,
            "effect": effect,
            "cost_or_limit": cost,
            "appearance": f"Um objeto {quality} do tipo {item_type}, marcado pelo uso.",
            "story_hook": f"O efeito deste objeto pode expor um segredo ligado ao custo: {cost}.",
        }
        summary = f"{name} é um item {quality} que {effect}."
    else:
        raise ValueError("tipo deve ser npc, enemy ou item")

    if combat_block is not None:
        details["combat_block"] = combat_block.model_dump(mode="json")

    return GeneratedContent(
        kind=kind,
        name=name,
        summary=summary,
        details=details,
        seed=actual_seed,
        system=extension,
    )
