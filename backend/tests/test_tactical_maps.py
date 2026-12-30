from __future__ import annotations

import hashlib
import json

import pytest

from app.domain.tactical_maps import SYSTEM_BIOMES, encode_control, generate_tactical_map


def test_encode_control_matches_terrain3d_bit_layout() -> None:
    packed = encode_control(
        base_id=19, overlay_id=7, blend=183, angle=11, scale=5, hole=True, navigable=False, autoshader=True
    )
    assert ((packed >> 27) & 0x1F) == 19
    assert ((packed >> 22) & 0x1F) == 7
    assert ((packed >> 14) & 0xFF) == 183
    assert ((packed >> 10) & 0x0F) == 11
    assert ((packed >> 7) & 0x07) == 5
    assert ((packed >> 2) & 0x01) == 1
    assert ((packed >> 1) & 0x01) == 0
    assert (packed & 0x01) == 1


def test_generate_tactical_map_is_reproducible_and_includes_terrain3d_layers() -> None:
    first = generate_tactical_map(
        width=24,
        height=18,
        room_count=5,
        seed="vale-12",
        system_key="one-ring",
        biome="montanhas_sombrias",
        intensity=0.6,
        variation_value="Anões do Povo de Durin",
    )
    second = generate_tactical_map(
        width=24,
        height=18,
        room_count=5,
        seed="vale-12",
        system_key="one-ring",
        biome="montanhas_sombrias",
        intensity=0.6,
        variation_value="Anões do Povo de Durin",
    )
    assert first == second
    assert first["biome"] == "montanhas_sombrias"
    assert first["variation"] == {"key": "sombra", "value": "Anões do Povo de Durin", "intensity": 0.6}
    assert len(first["terrain_map"]["heightmap"]) == 24 * 18
    assert len(first["terrain_map"]["control_map"]) == 24 * 18
    layer_ids = [layer["id"] for layer in first["layers"]]
    assert layer_ids == ["terrain", "rooms", "corridors", "elevation", "foliage"]


def test_generate_tactical_map_supports_all_six_systems() -> None:
    assert set(SYSTEM_BIOMES.keys()) == {
        "one-ring", "shadow-demon-lord", "vampire-v5", "vampire-v3", "hunter", "demon-the-fallen",
    }
    for system_key, biomes in SYSTEM_BIOMES.items():
        first_biome = next(iter(biomes.keys()))
        result = generate_tactical_map(width=20, height=16, room_count=3, seed=7, system_key=system_key, biome=first_biome)
        assert result["system_key"] == system_key
        assert result["biome"] == first_biome


def test_generate_tactical_map_rejects_invalid_biome_or_bounds() -> None:
    with pytest.raises(ValueError, match="system_key"):
        generate_tactical_map(system_key="sistema-inexistente")
    with pytest.raises(ValueError, match="biome"):
        generate_tactical_map(system_key="one-ring", biome="centro_noturno")
    with pytest.raises(ValueError, match="relief"):
        generate_tactical_map(relief=1.5)


def _unreachable_rooms(document: dict) -> list[str]:
    """Busca em largura nas células de sala e corredor, a partir da primeira sala."""
    layers = {layer["id"]: layer for layer in document["layers"]}
    floor = {(cell["x"], cell["y"]) for cell in layers["terrain"]["cells"] if cell["kind"] in ("room", "corridor")}
    control = document["terrain_map"]["control_map"]
    floor = {(x, y) for x, y in floor if control[y * document["width"] + x] & 2}
    rooms = layers["rooms"]["items"]
    queue = [(rooms[0]["x"], rooms[0]["y"])]
    seen = set(queue)
    for x, y in queue:
        for step in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if step in floor and step not in seen:
                seen.add(step)
                queue.append(step)
    return [room["id"] for room in rooms if (room["x"], room["y"]) not in seen]


def test_every_room_is_reachable_across_seeds_sizes_and_shapes() -> None:
    sizes = [(12, 12, 4), (20, 16, 6), (32, 24, 8), (60, 20, 12), (20, 60, 12), (48, 48, 32)]
    for width, height, room_count in sizes:
        for seed in range(25):
            for count in {1, 2, room_count}:
                result = generate_tactical_map(width=width, height=height, room_count=count, seed=seed)
                assert _unreachable_rooms(result) == [], (width, height, count, seed)


def test_same_seed_keeps_the_same_rooms_and_corridors_between_releases() -> None:
    result = generate_tactical_map(width=32, height=24, room_count=8, seed="mesa-1")
    plan = [layer["items"] for layer in result["layers"] if layer["id"] in ("rooms", "corridors")]
    digest = hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()
    assert digest == "1280b8aa953796e670b6f1670b877d90cdb717156e9969fe116f9e92f61ebc0d"
