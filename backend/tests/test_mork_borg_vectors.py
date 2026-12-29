"""Conferência independente dos vetores do MÖRK BORG.

Implementação mínima, escrita a partir do desenho e do livro, sem olhar os módulos TypeScript.
Os mesmos JSON rodam em frontend/tests/mork-borg-vectors.test.mjs.
Ordem dos dados: defesa d20, dano, armadura; poder d20, d2; noite cura, presságio;
dia fome, infecção; melhoria 6d10, d6 de PV, d6 de achados e seus dados, um d6 por habilidade.
"""

import copy
import json
from collections import Counter
from itertools import product
from pathlib import Path

import pytest

VECTORS = Path(__file__).resolve().parents[2] / "shared" / "rules" / "mork-borg" / "vectors"
ABILITIES = ("agilidade", "presenca", "forca", "resistencia")
# (p. 46 a 56) ajuste no total de 3d6, dado de presságios e somas na CD
CLASSES = {
    None: {"roll": {}, "omen": 2},
    "desertor": {"roll": {"forca": 2, "agilidade": -1, "presenca": -1}, "omen": 2},
    "escoria": {"roll": {"forca": -2}, "omen": 2},
    "eremita": {"roll": {"presenca": 2, "forca": -2}, "omen": 4},
    "realeza": {"roll": {}, "omen": 2},
    "sacerdote": {"roll": {"presenca": 2, "forca": -2}, "omen": 4},
    "herbalista": {"roll": {"resistencia": 2, "forca": -2}, "omen": 2},
}
ABILITY_OF = {"corpo": "forca", "distancia": "presenca", "defesa": "agilidade", "poder": "presenca"}


class Dice:
    def __init__(self, values):
        self.values, self.used = list(values), 0

    def roll(self, sides):
        value = self.values[self.used]
        assert 1 <= value <= sides, f"{value} não é face de d{sides}"
        self.used += 1
        return value

    def spec(self, spec):
        total = sum(self.roll(spec["sides"]) for _ in range(spec["count"]))
        return total * spec.get("times", 1) + spec.get("plus", 0)


def ability_from_total(total):
    if not 1 <= total <= 20:
        raise ValueError(total)
    for top, value in ((4, -3), (6, -2), (8, -1), (12, 0), (14, 1), (16, 2), (20, 3)):
        if total <= top:
            return value


def roll_abilities(dice, class_id, best=()):
    out = {}
    for ability in ABILITIES:
        rolls = [dice.roll(6) for _ in range(4 if ability in best else 3)]
        total = sum(sorted(rolls)[-3:]) + CLASSES[class_id]["roll"].get(ability, 0)
        out[ability] = ability_from_total(total)
    return out


def carry_limit(c):
    normal = c["abilities"]["forca"] + 8
    return {"normal": normal, "max": 2 * normal}


def carried_count(c):
    return sum(item["quantity"] for item in c["items"]) + len(c["scrolls"])


def overloaded(c):
    return carried_count(c) > carry_limit(c)["normal"]


def dc_for(c, kind, options=None):
    options = options or {}
    ability = ABILITY_OF.get(kind, kind)
    defense, tier, cls = kind == "defesa", c["armorOriginal"], c["classId"]
    dc = options.get("baseDc", 12)
    if ability == "agilidade" and tier >= 2:
        dc += 4 if tier == 3 and not defense else 2
    if ability in ("agilidade", "forca") and overloaded(c):
        dc += 2
    if cls == "desertor" and ability == "agilidade" and not defense:
        dc += 2
    if cls == "escoria" and ability in ("agilidade", "presenca"):
        dc -= 2
    if options.get("omenLowersDc"):
        dc -= 4
    return dc + sum(part["value"] for part in options.get("extra", []))


def check(dice, c, kind, options=None):
    natural = dice.roll(20)
    modifier = c["abilities"][ABILITY_OF.get(kind, kind)]
    dc = dc_for(c, kind, options)
    success = natural == 20 or (natural != 1 and natural + modifier >= dc)
    return {"natural": natural, "modifier": modifier, "total": natural + modifier, "dc": {"total": dc},
            "success": success, "crit": natural == 20, "fumble": natural == 1}


def attack(dice, c, weapon, options=None):
    options = dict(options or {})
    if "attack" in weapon.get("fixedDc", {}):
        options["baseDc"] = weapon["fixedDc"]["attack"]
    result = check(dice, c, "corpo" if weapon["attack"] == "corpo" else "distancia", options)
    damage = dice.spec(weapon["damage"]) * (2 if result["crit"] else 1) if result["success"] else 0
    return {"check": result, "damage": damage, "targetArmorDrops": result["crit"], "weaponBreaks": result["fumble"]}


def defense(dice, c, enemy, options=None):
    options, c = options or {}, copy.deepcopy(c)
    result = check(dice, c, "defesa", options)
    reduction, taken = {"armor": 0, "shield": 0}, 0
    if not result["success"]:
        if options.get("breakShield") and c["shield"]:
            c["shield"] = False
        else:
            raw = dice.spec(enemy) * (2 if result["fumble"] else 1)
            tier = c["armorCurrent"]
            reduction = {"armor": dice.roll(tier * 2) if tier else 0, "shield": 1 if c["shield"] else 0}
            taken = max(0, raw - reduction["armor"] - reduction["shield"])
        if result["fumble"]:
            c["armorCurrent"] = max(0, c["armorCurrent"] - 1)
    c["hp"] -= taken
    return {"check": result, "damageTaken": taken, "reduction": reduction, "extraAttack": result["crit"], "character": c}


def repair_armor(c):
    current = c["armorCurrent"]
    cost = {1: 25, 2: 40}.get(current)  # p. 25
    if cost is None or current >= c["armorOriginal"] or c["silver"] < cost:
        return None
    return {"cost": cost, "character": {**c, "armorCurrent": current + 1, "silver": c["silver"] - cost}}


def power_block(c, scroll_id, wielded):
    if c["classId"] == "desertor":
        return "analfabeto"
    if scroll_id not in c["scrolls"]:
        return "sem-pergaminho"
    if c["powersLeft"] <= 0:
        return "sem-usos"
    if wielded and wielded["hands"] == 2:
        return "arma-de-duas-maos"
    limit = 2 if c["classId"] == "sacerdote" else 1
    return "armadura" if c["armorOriginal"] > limit and c["armorCurrent"] > 0 else None


def use_power(dice, c, scroll_id, wielded, options=None):
    c = copy.deepcopy(c)
    blocked = power_block(c, scroll_id, wielded)
    result, success, lost = None, False, 0
    if not blocked:
        if not c["dazed"]:
            result = check(dice, c, "poder", options)
            success = result["success"]
        if success:
            c["powersLeft"] -= 1
        else:
            lost = dice.roll(2)
            c["hp"] -= lost
            c["dazed"] = True
    return {"check": result, "blocked": blocked, "success": success, "hpLost": lost, "character": c}


def rest(dice, c, kind, options=None):
    c = copy.deepcopy(c)
    hours = (options or {}).get("hours", 8 if kind == "noite" else 1)
    healed, restored = 0, 0
    if not c["infected"] and not c["hungryDays"] and c["hp"] > 0:
        healed = min(dice.roll(6 if kind == "noite" else 4), c["hpMax"] - c["hp"])
        c["hp"] += healed
    if hours >= 6 and c["omens"] == 0:
        restored = c["omens"] = dice.roll(CLASSES[c["classId"]]["omen"])
    return {"healed": healed, "lost": 0, "omensRestored": restored, "character": c}


def pass_day(dice, c, fed):
    c = copy.deepcopy(c)
    c["hungryDays"] = 0 if fed else c["hungryDays"] + 1
    lost = dice.roll(4) if c["hungryDays"] >= 3 else 0
    if c["infected"]:
        lost += dice.roll(6)
    c["hp"] -= lost
    return {"lost": lost, "character": c}


def advance_ability(value, die):
    up = die != 1 if value <= 1 else die >= value
    return min(6, value + 1) if up else max(-3, value - 1)


def advance(dice, c):
    c = copy.deepcopy(c)
    rolled = sum(dice.roll(10) for _ in range(6))
    increased = dice.roll(6) if rolled >= c["hpMax"] else 0
    c["hpMax"] += increased
    die = dice.roll(6)
    kind, silver, scroll = "nada", 0, None
    if die == 4:
        kind, silver = "prata", dice.spec({"count": 3, "sides": 10})
        c["silver"] += silver
    elif die > 4:
        kind = "sujo" if die == 5 else "sagrado"
        scroll = {"kind": kind, "number": dice.roll(10)}
        c["scrolls"].append(f"{kind}-{scroll['number']}")
    abilities = {}
    for ability in ABILITIES:
        before, d = c["abilities"][ability], dice.roll(6)
        c["abilities"][ability] = after = advance_ability(before, d)
        abilities[ability] = {"die": d, "before": before, "after": after}
    loot = {"die": die, "kind": kind, "silver": silver, "scrollId": c["scrolls"][-1] if scroll else None}
    return {"hp": {"rolled": rolled, "increased": increased}, "loot": loot, "pergaminho": scroll,
            "abilities": abilities, "character": c}


def dawn(dice, calendar):
    calendar = copy.deepcopy(calendar)
    calendar["day"] += 1
    roll, misery = dice.roll(calendar["die"]), None
    if roll == 1:
        if len(calendar["active"]) >= 6:  # a sétima é fixa (p. 17)
            misery, calendar["ended"] = "7:7", True
        else:
            while misery is None or misery in calendar["active"]:
                misery = f"{dice.roll(6)}:{dice.roll(6)}"
        calendar["active"].append(misery)
    return {"calendar": calendar, "roll": roll, "misery": misery}


def reaction(dice):
    total = dice.roll(6) + dice.roll(6)
    for top, kind in ((3, "matar"), (6, "irritado"), (8, "indiferente"), (10, "quase-amigavel"), (12, "prestativo")):
        if total <= top:
            return {"total": total, "kind": kind}


def morale(dice, value):
    total = dice.roll(6) + dice.roll(6)
    broken = total > value
    outcome = ("foge" if dice.roll(6) <= 3 else "rende") if broken else None
    return {"total": total, "broken": broken, "outcome": outcome}


def scalar(value):
    return {"valor": value}


FUNCTIONS = {
    "abilityFromTotal": lambda d, e: scalar(ability_from_total(e["total"])),
    "rollAbilities": lambda d, e: roll_abilities(d, e["classId"], e.get("bestOfFour", ())),
    "carryLimit": lambda d, e: carry_limit(e["personagem"]),
    "carriedCount": lambda d, e: scalar(carried_count(e["personagem"])),
    "isOverloaded": lambda d, e: scalar(overloaded(e["personagem"])),
    "dcFor": lambda d, e: {"total": dc_for(e["personagem"], e["kind"], e.get("options"))},
    "rollCheck": lambda d, e: check(d, e["personagem"], e["kind"], e.get("options")),
    "rollAttack": lambda d, e: attack(d, e["personagem"], e["arma"], e.get("options")),
    "rollDefense": lambda d, e: defense(d, e["personagem"], e["dano"], e.get("options")),
    "repairArmor": lambda d, e: repair_armor(e["personagem"]) or {"nulo": True},
    "dropArmor": lambda d, e: {**e["personagem"], "armorCurrent": max(0, e["personagem"]["armorCurrent"] - 1)},
    "removeArmor": lambda d, e: {**e["personagem"], "armorOriginal": 0, "armorCurrent": 0},
    "usePower": lambda d, e: use_power(d, e["personagem"], e["scrollId"], e["arma"], e.get("options")),
    "rest": lambda d, e: rest(d, e["personagem"], e["kind"], e.get("options")),
    "passDay": lambda d, e: pass_day(d, e["personagem"], e["fed"]),
    "startDay": lambda d, e: {**e["personagem"],
                              "powersLeft": max(0, e["personagem"]["abilities"]["presenca"] + d.roll(4))},
    "clearDaze": lambda d, e: {**e["personagem"], "dazed": False},
    "advanceAbility": lambda d, e: scalar(advance_ability(e["value"], e["die"])),
    "advance": lambda d, e: advance(d, e["personagem"]),
    "newCalendar": lambda d, e: {"die": e["die"], "day": 0, "active": [], "ended": False},
    "dawn": lambda d, e: dawn(d, e["calendario"]),
    "rollReaction": lambda d, e: reaction(d),
    "rollMorale": lambda d, e: morale(d, e["morale"]),
}


def load():
    for path in sorted(VECTORS.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        for case in data["casos"]:
            yield path.stem, data.get("base"), case


def inputs(base, case):
    entry = copy.deepcopy(case["entrada"])
    if "personagem" in entry:
        overrides = entry["personagem"]
        entry["personagem"] = {**copy.deepcopy(base), **overrides,
                               "abilities": {**base["abilities"], **overrides.get("abilities", {})}}
    return entry


def assert_subset(expected, actual, path="saida"):
    if isinstance(expected, dict):
        assert isinstance(actual, dict), f"{path}: {actual!r}"
        for key, value in expected.items():
            assert key in actual, f"{path}.{key} ausente"
            assert_subset(value, actual[key], f"{path}.{key}")
    else:
        assert actual == expected and type(actual) is type(expected), f"{path}: {actual!r} != {expected!r}"


CASES = list(load())


@pytest.mark.parametrize("name,base,case", CASES, ids=[f"{n}:{c['id']}" for n, _, c in CASES])
def test_vector(name, base, case):
    dice, entry = Dice(case.get("dados", [])), inputs(base, case)
    if case["saida"].get("erro"):
        with pytest.raises(ValueError):
            FUNCTIONS[case["funcao"]](dice, entry)
        return
    assert_subset(case["saida"], FUNCTIONS[case["funcao"]](dice, entry))
    if not case.get("sobra"):
        assert dice.used == len(case.get("dados", []))


def test_cobertura():
    by_file = {name: [c for n, _, c in CASES if n == name] for name, _, _ in CASES}
    assert set(by_file) == {"habilidades", "cd", "ataque", "defesa", "poderes", "descanso", "melhoria",
                            "miserias", "reacao", "moral"}
    for cases in by_file.values():
        assert len({c["id"] for c in cases}) == len(cases)
        assert all(isinstance(c["pagina"], int) for c in cases)
    assert {c["entrada"]["total"] for c in by_file["habilidades"] if "valor" in c["saida"]} == set(range(1, 21))
    assert sum(c["funcao"] == "dcFor" for c in by_file["cd"]) >= 25
    pairs = {(c["entrada"]["value"], c["entrada"]["die"]) for c in by_file["melhoria"] if c["funcao"] == "advanceAbility"}
    assert pairs == set(product(range(-3, 7), range(1, 7)))


def test_distribuicao_3d6():
    counts = Counter(ability_from_total(sum(roll)) for roll in product(range(1, 7), repeat=3))
    assert [counts[v] for v in range(-3, 4)] == [4, 16, 36, 104, 36, 16, 4]
