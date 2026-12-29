from __future__ import annotations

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
