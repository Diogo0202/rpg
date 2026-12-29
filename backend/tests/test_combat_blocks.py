from __future__ import annotations

import json
import re
from pathlib import Path
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.application.generated_content import ContentApplication
from app.application.generators import ContentApplyOrder, GeneratorService
from app.domain.combat_blocks import (
    COMBAT_SYSTEMS,
    COMBAT_TIERS,
    SHADOWLORDS_SHEETS,
    CombatBlock,
    FieldProvenance,
    build_combat_block,
    review_note_for,
    second_inquisition_block,
    second_inquisition_tier,
)
from app.domain.content_generator import generate_content


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
def test_blocks_are_deterministic_and_flagged_for_book_check(system: str) -> None:
    for tier in COMBAT_TIERS:
        first = build_combat_block(system, tier, 42)
        assert first == build_combat_block(system, tier, 42)
        assert first.needs_book_check is True
        assert "conferir no livro" in first.review_note
        assert 0 <= first.initiative <= 1000 and 1 <= first.health <= 1000


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
@pytest.mark.parametrize("seed", [0, 1, 7, 2**63, 2**64 - 1])
def test_harder_tiers_never_weaken_the_block(system: str, seed: int) -> None:
    blocks = [build_combat_block(system, tier, seed) for tier in COMBAT_TIERS]
    for lower, higher in zip(blocks, blocks[1:]):
        assert higher.health >= lower.health
        # Ficha de O Um Anel sem Bloqueio grava 0 como marcador, fora da escala.
        if not (system == "one_ring" and higher.tier in ONE_RING_COPIED):
            assert higher.defense >= lower.defense
        assert higher.initiative >= lower.initiative
    assert blocks[-1].health > blocks[0].health


def test_seed_changes_the_block() -> None:
    results = {build_combat_block("v5", "padrao", seed).model_dump_json() for seed in range(20)}
    assert len(results) > 1


@pytest.mark.parametrize("bad", [("v4", "padrao", 1), ("v5", "lendario", 1), ("v5", "padrao", -1), ("v5", "padrao", True)])
def test_invalid_inputs_are_rejected(bad: tuple) -> None:
    with pytest.raises(ValueError):
        build_combat_block(*bad)


def test_block_validation_refuses_removing_book_check_and_out_of_range_values() -> None:
    data = build_combat_block("sotdl", "chefe", 3).model_dump()
    with pytest.raises(ValidationError):
        CombatBlock(**{**data, "needs_book_check": False})
    with pytest.raises(ValidationError):
        CombatBlock(**{**data, "health": 0})
    with pytest.raises(ValidationError):
        CombatBlock(**{**data, "initiative": 1001})
    with pytest.raises(ValidationError):
        CombatBlock(**{**data, "extra": 1})


def test_shadowlords_blocks_copy_one_bestiary_sheet() -> None:
    for seed in range(200):
        for tier in COMBAT_TIERS:
            block = build_combat_block("shadowlords", tier, seed)
            assert block.system_label == "Shadowlords" and block.defense_label == "Defesa"
            assert block.health_label == "Pontos de Vida" and block.initiative == 0 and "Prontidão" in block.initiative_rule
            sheet = next(item for item in SHADOWLORDS_SHEETS[tier] if block.provenance["health"].source.endswith(item.name))
            assert (block.defense, block.health, block.attack, block.damage) == (sheet.defense, sheet.health, sheet.attack, sheet.damage)
            assert block.stats == ({"efeito": sheet.effect} if sheet.effect else {})
            for key in ("defense", "health", "attack", "damage", *(f"stats.{name}" for name in block.stats)):
                item = block.provenance[key]
                assert (item.status, item.page) == ("conferido", sheet.page)
                assert item.source == f"Shadowlords Mini System, 3ª edição, ficha {sheet.name}"
            assert block.provenance["initiative_rule"].status == "conferido" and block.provenance["initiative_rule"].page == 51
            assert [key for key, item in block.provenance.items() if item.status == "pendente"] == ["initiative"]


def _web_specials() -> dict[str, str]:
    source = (Path(__file__).parents[2] / "shared/rules/shadowlords-bestiary.ts").read_text(encoding="utf-8")
    magic_only = re.search(r'const MAGIC_ONLY = "([^"]+)";', source).group(1)
    specials = {}
    for chunk in source.split('creature("')[1:]:
        name = re.match(r'[^"]+", \d+, "([^"]+)"', chunk).group(1)
        tail = chunk[chunk.rindex("]") + 1:].split("),\n")[0]
        text = re.search(r'["`](.*)["`]', tail)
        if text:
            specials[name] = text.group(1).replace("${MAGIC_ONLY}", magic_only)
        elif "MAGIC_ONLY" in tail:
            specials[name] = magic_only
        else:
            specials[name] = ""
    return specials


def test_shadowlords_sheet_effects_match_the_web_bestiary() -> None:
    specials = _web_specials()
    assert specials["Lobo"] == "" and "feitiços ferem" in specials["Vortrax"]
    for sheets in SHADOWLORDS_SHEETS.values():
        for sheet in sheets:
            assert sheet.effect == specials[sheet.name], sheet.name


def test_effect_without_digits_still_needs_provenance() -> None:
    data = build_combat_block("v5", "padrao", 1).model_dump()
    data["stats"]["efeito"] = "Só armas mágicas ferem."
    with pytest.raises(ValidationError):
        CombatBlock(**data)


def test_shadowlords_every_sheet_is_reachable_and_tiers_never_overlap_downwards() -> None:
    for tier in COMBAT_TIERS:
        names = {build_combat_block("shadowlords", tier, seed).provenance["health"].source for seed in range(600)}
        assert len(names) == len(SHADOWLORDS_SHEETS[tier]) > 1
    for lower, higher in zip(COMBAT_TIERS, COMBAT_TIERS[1:]):
        assert max(s.health for s in SHADOWLORDS_SHEETS[lower]) <= min(s.health for s in SHADOWLORDS_SHEETS[higher])
        assert max(s.defense for s in SHADOWLORDS_SHEETS[lower]) <= min(s.defense for s in SHADOWLORDS_SHEETS[higher])


def test_shadowlords_sheets_match_the_web_bestiary() -> None:
    source = (Path(__file__).parents[2] / "shared/rules/shadowlords-bestiary.ts").read_text(encoding="utf-8")
    web = {
        name: (int(page), int(defense), int(health), re.findall(r'hit\("[^"]+", "([^"]+)"', attacks))
        for page, name, defense, health, attacks in re.findall(
            r'creature\("[^"]+", (\d+), "([^"]+)", (\d+), (\d+), \[(.*?)\]', source
        )
    }
    for sheets in SHADOWLORDS_SHEETS.values():
        for sheet in sheets:
            page, defense, health, damages = web[sheet.name]
            assert (sheet.page, sheet.defense, sheet.health) == (page, defense, health)
            dice = {value for value in damages if value != "Especial"}
            assert set(re.findall(r"\d+d\d+", sheet.attack)) == dice == set(re.findall(r"\d+d\d+", sheet.damage))


ONE_RING_COPIED = ("padrao", "chefe")
_MINES = "As Velhas Minas Anãs, ficha "


@pytest.mark.parametrize("tier, name, page, health, attack, damage, stats", [
    ("padrao", "Aparição da Neve", 7, 16, ("Lâmina de Gelo 3",), ("Dano 4", "Ferimento 16", "Perfurar"),
     {"nível_atributo": 4, "poder": 1, "ódio": 4, "armadura": 3}),
    ("chefe", "Besta de Angmar", 6, 70, ("Mordida 2 (3)", "Garras 2 (3)", "devorar uma vítima"),
     ("Dano 6", "Ferimento 14", "Perfurar", "Agarrar"),
     {"nível_atributo": 9, "poder": 2, "ódio": "6 (9)", "armadura": 3}),
])
def test_one_ring_copies_the_sheet_from_the_unofficial_translation(
    tier: str, name: str, page: int, health: int, attack: tuple, damage: tuple, stats: dict,
) -> None:
    blocks = [build_combat_block("one_ring", tier, seed) for seed in range(100)]
    block = blocks[0]
    assert all({**item.model_dump(), "seed": 0} == {**block.model_dump(), "seed": 0} for item in blocks)
    assert (block.health, block.health_label) == (health, "Resistência")
    assert (block.defense, block.defense_label) == (0, "Bloqueio")
    assert all(text in block.attack for text in attack) and all(text in block.damage for text in damage)
    effect = block.stats["efeito"]
    assert {key: value for key, value in block.stats.items() if key != "efeito"} == stats
    names = (("Imorredouro", "Desumano", "Congelar o Sangue") if tier == "padrao" else
             ("parênteses", "Fome antinatural", "Feroz", "Força Horrível", "Resistência hedionda", "Causar Medo",
              "Pele Grossa"))
    assert all(word in effect for word in names)
    for key in ("health", "defense", "attack", "damage", *(f"stats.{stat}" for stat in block.stats)):
        item = block.provenance[key]
        assert (item.status, item.page, item.unofficial) == ("conferido", page, True), key
        assert item.source.startswith(_MINES + name), key
    assert "sem valor" in block.provenance["defense"].source


@pytest.mark.parametrize("tier", COMBAT_TIERS)
def test_one_ring_heroes_act_first_in_every_tier(tier: str) -> None:
    block = build_combat_block("one_ring", tier, 5)
    assert block.defense_label == "Bloqueio" and block.initiative == 0
    assert "heróis agem primeiro" in block.initiative_rule and "não escolhem postura" in block.initiative_rule
    rule = block.provenance["initiative_rule"]
    assert (rule.status, rule.source, rule.page, rule.unofficial) == (
        "conferido", "O Um Anel, 2ª edição, beta 2.1", 97, True)
    marker = block.provenance["initiative"]
    assert marker.status == "pendente" and "marcador do projeto" in marker.reason
    if tier not in ONE_RING_COPIED:
        assert "Não há ficha" in block.provenance["health"].reason


def test_only_one_ring_uses_unofficial_sources() -> None:
    for system in COMBAT_SYSTEMS:
        for tier in COMBAT_TIERS:
            items = build_combat_block(system, tier, 3).provenance.values()
            assert any(item.unofficial for item in items) is (system == "one_ring")


def test_unofficial_needs_a_checked_source() -> None:
    with pytest.raises(ValidationError):
        FieldProvenance(status="pendente", reason="x", unofficial=True)
    official = FieldProvenance(status="conferido", source="Livro", page=1)
    # O campo só sai na resposta quando é verdadeiro: os outros sistemas não mudam.
    assert official.unofficial is False and "unofficial" not in official.model_dump()
    assert FieldProvenance(**official.model_dump(), unofficial=True).model_dump()["unofficial"] is True


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
def test_copied_sheets_carry_no_project_abilities(system: str) -> None:
    for tier in COMBAT_TIERS:
        copied = system == "shadowlords" or (system == "one_ring" and tier in ONE_RING_COPIED)
        for seed in range(50):
            assert bool(build_combat_block(system, tier, seed).abilities) is not copied


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
def test_provenance_order_follows_the_stats_in_every_process(system: str) -> None:
    for tier in COMBAT_TIERS:
        block = build_combat_block(system, tier, 9)
        assert [key for key in block.provenance if key.startswith("stats.")] == [f"stats.{name}" for name in block.stats]


def _required(block: CombatBlock) -> set[str]:
    return {"initiative", "initiative_rule", "health", "defense", "attack", "damage"} | {f"stats.{key}" for key in block.stats}


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
def test_every_number_of_the_24_blocks_declares_a_status(system: str) -> None:
    for tier in COMBAT_TIERS:
        for seed in (0, 1, 7, 2**53 - 1, 2**64 - 1):
            block = build_combat_block(system, tier, seed)
            assert set(block.provenance) == _required(block)
            pending = [item for item in block.provenance.values() if item.status == "pendente"]
            assert block.needs_book_check is bool(pending)
            assert all(item.reason and item.page is None for item in pending)
            assert str(len(pending)) in block.review_note
            if system == "one_ring":
                assert {key for key, item in block.provenance.items() if item.status == "conferido"} == (
                    _required(block) - {"initiative"} if tier in ONE_RING_COPIED else {"initiative_rule"})
            elif system != "shadowlords":
                assert len(pending) == len(block.provenance)


def test_provenance_validation() -> None:
    with pytest.raises(ValidationError):
        FieldProvenance(status="conferido", source="Livro")
    with pytest.raises(ValidationError):
        FieldProvenance(status="conferido", page=3)
    with pytest.raises(ValidationError):
        FieldProvenance(status="pendente")
    with pytest.raises(ValidationError):
        FieldProvenance(status="pendente", reason="x", page=3)
    data = build_combat_block("v5", "padrao", 1).model_dump()
    for broken in (
        {key: value for key, value in data["provenance"].items() if key != "health"},
        {key: value for key, value in data["provenance"].items() if key != "stats.parada_ataque"},
        {**data["provenance"], "stats.inexistente": data["provenance"]["health"]},
    ):
        with pytest.raises(ValidationError):
            CombatBlock(**{**data, "provenance": broken})


def test_review_flag_follows_the_pending_items() -> None:
    data = build_combat_block("v5", "padrao", 1).model_dump()
    done = {key: {"status": "conferido", "source": "Livro", "page": 1} for key in data["provenance"]}
    clean = {**data, "provenance": done, "needs_book_check": False, "review_note": review_note_for(0)}
    assert CombatBlock(**clean).needs_book_check is False
    with pytest.raises(ValidationError):
        CombatBlock(**{**clean, "needs_book_check": True})


@pytest.mark.parametrize("system", COMBAT_SYSTEMS)
def test_blocks_fit_the_database_limit_with_room(system: str) -> None:
    for tier in COMBAT_TIERS:
        for seed in range(100):
            # jsonb::text separa com ", " e ": ", como o padrão do json.dumps.
            text = json.dumps(build_combat_block(system, tier, seed).model_dump(mode="json"), ensure_ascii=False)
            assert len(text.encode()) <= 16384 // 3


def test_generator_attaches_block_without_changing_seeded_content() -> None:
    plain = generate_content("enemy", seed=99)
    with_block = generate_content("enemy", seed=99, combat_system="one_ring", difficulty="perigoso")
    assert plain.name == with_block.name
    # GER-02: com bloco, a ameaça segue a dificuldade; o restante vem da seed.
    threat_fields = {"combat_block", "threat_level", "combat_profile"}
    assert {k: v for k, v in with_block.details.items() if k not in threat_fields} == {
        k: v for k, v in plain.details.items() if k not in threat_fields}
    assert with_block.details["threat_level"] == 4
    assert with_block.details["combat_profile"] == {
        "durability": 5, "pressure": 4, "mobility": plain.details["combat_profile"]["mobility"]}
    assert with_block.details["combat_block"]["tier"] == "perigoso"
    assert with_block.details["combat_block"]["system"] == "one_ring"
    with pytest.raises(ValueError):
        generate_content("item", seed=1, combat_system="v5")


def test_second_inquisition_block_uses_panel_stats() -> None:
    assert [second_inquisition_tier(level) for level in range(0, 6)] == ["fraco", "fraco", "padrao", "perigoso", "chefe", "chefe"]
    block = second_inquisition_block({"team_size": 5, "combat_pool": 8, "health": 7, "armor": 3, "coordination": 3}, 3, 11)
    assert block.health == 7 and block.defense == 3 and block.tier == "perigoso"
    assert block.stats["agentes"] == 5 and "Parada 8" in block.attack
    assert all(item.status == "pendente" for item in block.provenance.values())
    assert set(block.provenance) == _required(block)
    assert block.needs_book_check is True and str(len(block.provenance)) in block.review_note
    for key in ("health", "defense", "attack", "stats.parada_ataque", "stats.agentes"):
        assert "painel da Segunda Inquisição" in block.provenance[key].reason
    assert len(json.dumps(block.model_dump(mode="json"), ensure_ascii=False).encode()) <= 16384 // 3
    with pytest.raises(ValueError):
        second_inquisition_block({"combat_pool": "x"}, 2, 1)


class _Recorder:
    def __init__(self) -> None:
        self.sent: list[ContentApplication] = []

    async def apply(self, application: ContentApplication) -> dict:
        self.sent.append(application)
        return {}


@pytest.mark.anyio
async def test_generator_apply_keeps_source_ref_and_block_within_limits() -> None:
    recorder = _Recorder()
    for system in COMBAT_SYSTEMS:
        for tier in COMBAT_TIERS:
            await GeneratorService(recorder).apply(uuid4(), ContentApplyOrder(
                kind="enemy", seed=2**64 - 1, combat_system=system, difficulty=tier,
                save_entity=True, combat_id=uuid4(), idempotency_key=uuid4(),
            ))
    assert len(recorder.sent) == 24
    for sent in recorder.sent:
        assert len(json.dumps(sent.source_ref, ensure_ascii=False).encode()) <= 8192 // 4
        assert len(json.dumps(sent.combat_block, ensure_ascii=False).encode()) <= 16384 // 3
