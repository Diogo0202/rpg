"""Benefícios por nível das trilhas e aplicação no avanço. Espelho de shared/rules/sotdl-advance.ts.

Cada linha cita a página do Demon Lord's Companion. Trilha sem linha continua manual.
"""

from __future__ import annotations

import unicodedata
from typing import Any, NamedTuple

BOOK = "Demon Lord's Companion"


class PathRow(NamedTuple):
    path: str
    tier: str
    level: int
    page: int
    health: int
    power: int
    perception: int
    speed: int
    corruption: int
    attributes: int
    languages: int
    professions: int
    magic: int
    talents: tuple[str, ...] | None


PATH_ROWS: tuple[PathRow, ...] = (
    PathRow("Elementalist", "especialista", 3, 11, 2, 1, 0, 0, 0, 2, 1, 0, 1, ("Elemental Attunement",)),
    PathRow("Elementalist", "especialista", 6, 11, 2, 0, 0, 0, 0, 0, 0, 0, 1, ("Forceful Attunement",)),
    PathRow("Elementalist", "especialista", 9, 12, 2, 1, 0, 0, 0, 0, 0, 0, 1, ("Superior Attunement",)),
    PathRow("Mountebank", "especialista", 3, 12, 3, 0, 1, 0, 0, 2, 1, 0, 0, ("Inveigle", "Mislead", "Quick Reflexes",)),
    PathRow("Mountebank", "especialista", 6, 12, 3, 0, 0, 0, 0, 0, 0, 0, 0, ("Cunning Betrayal",)),
    PathRow("Mountebank", "especialista", 9, 13, 3, 0, 0, 0, 0, 0, 0, 0, 0, ("Confounding Assault",)),
    PathRow("Mystic", "especialista", 3, 13, 4, 1, 0, 0, 0, 2, 0, 0, 0, None),
    PathRow("Mystic", "especialista", 6, 13, 4, 0, 0, 0, 0, 0, 0, 0, 0, None),
    PathRow("Mystic", "especialista", 9, 13, 4, 1, 0, 0, 0, 0, 0, 0, 0, ("Enlightened Defense", "Instinctive Focus",)),
    PathRow("Psychic", "especialista", 3, 14, 2, 1, 0, 0, 0, 2, 0, 0, 1, ("Psychic Power", "Psychic Defense", "Psychic Spell",)),
    PathRow("Psychic", "especialista", 6, 14, 2, 0, 0, 0, 0, 0, 0, 0, 1, ("Psychic Scream",)),
    PathRow("Psychic", "especialista", 9, 14, 2, 1, 0, 0, 0, 0, 0, 0, 1, ("Divided Mind",)),
    PathRow("Sage", "especialista", 3, 15, 3, 0, 0, 0, 0, 2, 1, 1, 0, ("Decipher", "Esoteric Knowledge", "Learned",)),
    PathRow("Sage", "especialista", 6, 15, 3, 0, 0, 0, 0, 0, 1, 1, 0, ("Ear for Languages", "Outwit",)),
    PathRow("Sage", "especialista", 9, 15, 3, 0, 0, 0, 0, 0, 1, 1, 0, ("Always Learning", "Wise Guidance",)),
    PathRow("Shaman", "especialista", 3, 16, 3, 1, 0, 0, 0, 2, 1, 0, 1, ("Bound Spirit",)),
    PathRow("Shaman", "especialista", 6, 16, 3, 0, 0, 0, 0, 0, 0, 0, 1, ("Durable Spirit",)),
    PathRow("Shaman", "especialista", 9, 16, 3, 1, 0, 0, 0, 0, 0, 0, 1, ("Protector Spirit",)),
    PathRow("Swashbuckler", "especialista", 3, 17, 4, 0, 0, 2, 0, 2, 0, 0, 0, ("Charisma", "Combat Feint", "Nimble Defense",)),
    PathRow("Swashbuckler", "especialista", 6, 17, 4, 0, 0, 0, 0, 0, 0, 0, 0, ("Maneuvering Strike",)),
    PathRow("Swashbuckler", "especialista", 9, 17, 4, 0, 0, 0, 0, 0, 0, 0, 0, ("Devious Strike", "Unassailable Defense",)),
    PathRow("Warden", "especialista", 3, 18, 4, 1, 0, 0, 0, 2, 1, 0, 0, ("Warden Magic",)),
    PathRow("Warden", "especialista", 6, 18, 4, 0, 0, 0, 0, 0, 0, 0, 1, ("Improved Warden Magic",)),
    PathRow("Warden", "especialista", 9, 18, 4, 1, 0, 0, 0, 0, 0, 0, 0, ("Greater Warden Magic",)),
    PathRow("Alchemist", "mestre", 7, 19, 2, 1, 0, 0, 0, 3, 1, 0, 1, ("Homunculus",)),
    PathRow("Alchemist", "mestre", 10, 19, 2, 0, 0, 0, 0, 0, 0, 0, 1, ("Master Alchemist",)),
    PathRow("Blackguard", "mestre", 7, 19, 5, 0, 0, 0, 1, 3, 1, 0, 0, ("Darksight", "Mantle of Dread",)),
    PathRow("Blackguard", "mestre", 10, 19, 5, 0, 0, 0, 1, 0, 0, 0, 0, ("Soul-Stealing Weapon",)),
    PathRow("Corsair", "mestre", 7, 20, 4, 0, 0, 0, 0, 3, 1, 0, 0, ("Agile", "Derring-Do",)),
    PathRow("Corsair", "mestre", 10, 20, 4, 0, 0, 0, 0, 0, 0, 0, 0, ("Battle Daring",)),
    PathRow("Demonologist", "mestre", 7, 20, 10, 1, 0, 0, 1, 3, 1, 0, 1, ("Demon-Bound",)),
    PathRow("Demonologist", "mestre", 10, 20, 0, 0, 0, 0, 1, 0, 0, 0, 1, ("Accustomed to Horror", "Demonic Compulsion",)),
    PathRow("Entropist", "mestre", 7, 21, 2, 1, 0, 0, 0, 3, 1, 0, 1, ("Speed to the Grave",)),
    PathRow("Entropist", "mestre", 10, 21, 2, 0, 0, 0, 0, 0, 0, 0, 1, ("Deathly Presence",)),
    PathRow("Martial Artist", "mestre", 7, 21, 5, 0, 0, 2, 0, 3, 0, 0, 0, ("Danger Sense", "Fists of Fury", "Martial Arts",)),
    PathRow("Martial Artist", "mestre", 10, 21, 5, 0, 0, 0, 0, 0, 0, 0, 0, ("Martial Arts",)),
    PathRow("Medium", "mestre", 7, 21, 2, 1, 0, 0, 0, 3, 1, 0, 1, ("Unruly Spirits",)),
    PathRow("Medium", "mestre", 10, 22, 2, 0, 0, 0, 0, 0, 0, 0, 1, ("Secrets of the Spirit World",)),
    PathRow("Mind Bender", "mestre", 7, 22, 2, 1, 0, 0, 0, 3, 1, 0, 1, ("Invade Thoughts",)),
    PathRow("Mind Bender", "mestre", 10, 22, 2, 0, 0, 0, 0, 0, 0, 0, 1, ("Rend Mind",)),
    PathRow("Psychokinetic", "mestre", 7, 22, 3, 1, 0, 0, 0, 3, 0, 0, 1, ("Telekinetic Armor",)),
    PathRow("Psychokinetic", "mestre", 10, 22, 3, 0, 0, 0, 0, 0, 0, 0, 1, ("Telekinetic Bulwark",)),
    PathRow("Reaver", "mestre", 7, 23, 6, 0, 0, 0, 0, 3, 0, 0, 0, ("Fearless", "Savagery",)),
    PathRow("Reaver", "mestre", 10, 23, 6, 0, 0, 0, 0, 0, 0, 0, 0, ("Brutality",)),
    PathRow("Sapper", "mestre", 7, 23, 3, 0, 0, 0, 0, 3, 1, 0, 0, ("Bomb Maker", "Tool Mastery",)),
    PathRow("Sapper", "mestre", 10, 23, 3, 0, 0, 0, 0, 0, 0, 0, 0, ("Bomb Mastery",)),
    PathRow("Seeker", "mestre", 7, 23, 3, 1, 0, 0, 0, 3, 0, 0, 1, ("Anticipate Failure", "Mental Might",)),
    PathRow("Seeker", "mestre", 10, 23, 3, 0, 0, 0, 0, 0, 0, 0, 0, ("Enlightened Focus", "Swift Focus",)),
)

TIER_FIELDS = {"especialista": "trilha_especialista", "mestre": "trilha_mestre"}
NUMERIC_FIELDS = (("health", "bonus_saude", "Bônus de Saúde"), ("power", "poder", "Poder"),
                  ("perception", "bonus_percepcao", "Bônus de Percepção"), ("speed", "deslocamento", "Deslocamento"),
                  ("corruption", "corrupcao", "Corrupção"))
# Mínimos dos campos na ficha inicial; a descida nunca passa deles.
MINIMUMS = {"bonus_saude": -10, "poder": 0, "bonus_percepcao": -10, "deslocamento": 0, "corrupcao": 0}


def _key(name: str) -> str:
    plain = unicodedata.normalize("NFD", name)
    return " ".join("".join(char for char in plain if not unicodedata.combining(char)).lower().split())


def _number(value: Any) -> int | None:
    return value if type(value) is int else None


def _row_reminders(row: PathRow) -> list[str]:
    source = f"{row.path}, {BOOK} p. {row.page}"
    notes: list[str] = []
    if row.attributes:
        notes.append(f"Escolha {row.attributes} atributos e aumente cada um em 1 ({source}).")
    if row.languages and row.professions:
        notes.append(f"Acrescente um idioma e uma profissão ({source}).")
    elif row.languages:
        notes.append(f"Acrescente um idioma ou uma profissão ({source}).")
    if row.magic:
        notes.append(f"Registre a magia do nível: tradição ou feitiço ({source}).")
    if row.talents is None:
        notes.append(f"Anote os talentos do nível: os nomes ainda não foram conferidos ({source}).")
    notes.append(f"Se a ficha já esteve no nível {row.level}, confira: o campo pode já conter a soma ({source}).")
    return notes


def _rows_for(values: dict[str, Any], level: int) -> list[PathRow]:
    """Linhas das trilhas escritas na ficha, para um nível."""
    rows: list[PathRow] = []
    for tier, field in TIER_FIELDS.items():
        chosen = values.get(field)
        if not isinstance(chosen, str) or not chosen.strip():
            continue
        rows.extend(row for row in PATH_ROWS
                    if row.tier == tier and row.level == level and _key(row.path) == _key(chosen))
    return rows


def _undo_level(before: dict[str, Any], after: dict[str, Any], previous: int) -> tuple[dict[str, Any], list[str]]:
    """Desfaz um nível. As trilhas vêm da ficha gravada, porque a pessoa pode apagar o nome ao descer."""
    result = dict(after)
    reminders: list[str] = []
    rows = _rows_for(before, previous)
    kept = {name for level in range(1, previous) for row in _rows_for(before, level) for name in row.talents or ()}
    for row in rows:
        source = f"{row.path}, {BOOK} p. {row.page}"
        for attribute, target, label in NUMERIC_FIELDS:
            amount = getattr(row, attribute)
            stored = _number(before.get(target))
            if not amount or stored is None:
                continue
            undone = max(MINIMUMS[target], stored - amount)
            if result.get(target) == stored:
                result[target] = undone
            elif result.get(target) != undone:
                reminders.append(f"{label} foi editado à mão; não tirei o +{amount} ({source}).")
        talents = result.get("talentos")
        if isinstance(talents, list):
            result["talentos"] = [name for name in talents if name in kept or name not in (row.talents or ())]
        reminders.append(f"O nível desceu: desfiz a soma do nível {previous}; confira se ela tinha sido aplicada ({source}).")
        if row.attributes or row.languages or row.magic:
            reminders.append(f"Desfaça à mão o que você escolheu nesse nível: atributos, idioma, profissão ou magia ({source}).")
        if row.talents is None:
            reminders.append(f"Apague à mão os talentos desse nível ({source}).")
    if not rows:
        reminders.append(f"O nível desceu: não há página conferida para o nível {previous}; ajuste à mão o que você somou.")
    return result, reminders


def advance_sotdl(before: dict[str, Any], after: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """Aplica os números do nível ganho.

    Só muda o campo que chegou igual ao gravado; o que a pessoa mexeu fica como ela deixou. Por isso
    aplicar de novo sobre o resultado não soma duas vezes. Escolhas viram aviso.
    """
    previous = _number(before.get("nivel", 0))
    level = _number(after.get("nivel", 0))
    if previous is not None and level is not None and level == previous - 1:
        return _undo_level(before, after, previous)
    if previous is not None and level is not None and level < previous:
        return after, ["O nível desceu mais de um degrau: o que os níveis somaram continua na ficha; ajuste à mão."]
    if previous is None or level is None or level != previous + 1:
        return after, []
    result = dict(after)
    reminders: list[str] = []
    matched = False
    for tier, field in TIER_FIELDS.items():
        chosen = result.get(field)
        if not isinstance(chosen, str) or not chosen.strip():
            continue
        row = next((item for item in PATH_ROWS
                    if item.tier == tier and item.level == level and _key(item.path) == _key(chosen)), None)
        if row is None:
            continue
        matched = True
        for attribute, target, label in NUMERIC_FIELDS:
            amount = getattr(row, attribute)
            if not amount:
                continue
            stored = _number(before.get(target))
            if stored is None:
                reminders.append(f"{label}: some {amount} à mão ({row.path}, {BOOK} p. {row.page}).")
            elif result.get(target) == stored:
                result[target] = stored + amount
            elif result.get(target) != stored + amount:
                reminders.append(f"{label} foi editado à mão; confira o +{amount} ({row.path}, {BOOK} p. {row.page}).")
        talents = result.get("talentos", [])
        if row.talents and isinstance(talents, list):
            result["talentos"] = [*talents, *(name for name in row.talents if name not in talents)]
        reminders.extend(_row_reminders(row))
    if level == 4:
        reminders.append("Nível 4: o benefício de ancestralidade não tem página conferida; aplique à mão.")
    elif not matched:
        reminders.append(f"Nível {level}: não há página conferida para os benefícios da sua trilha; aplique à mão.")
    return result, reminders
