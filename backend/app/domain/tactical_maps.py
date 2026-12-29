from __future__ import annotations

import math
import random
from typing import Any


MIN_DIMENSION = 12
MAX_DIMENSION = 128
MAX_ROOMS = 32

# Perfis de bioma e variação espelhando frontend/lib/map-world.ts para os 6 sistemas.
SYSTEM_BIOMES: dict[str, dict[str, dict[str, Any]]] = {
    "one-ring": {
        "condado_verde": {"water": 0.24, "relief": 0.36, "wetness": 0.30, "foliage": ["tree", "bush", "rock"], "variation_key": "sombra"},
        "floresta_antiga": {"water": 0.30, "relief": 0.48, "wetness": 0.56, "foliage": ["pine", "tree", "bush"], "variation_key": "sombra"},
        "montanhas_sombrias": {"water": 0.16, "relief": 0.88, "wetness": 0.28, "foliage": ["pine", "rock"], "variation_key": "sombra"},
        "pantano_morto": {"water": 0.46, "relief": 0.28, "wetness": 0.84, "foliage": ["dead_tree", "bush"], "variation_key": "sombra"},
        "ruinas_arnor": {"water": 0.22, "relief": 0.58, "wetness": 0.38, "foliage": ["tree", "rock", "ruin_pillar"], "variation_key": "sombra"},
    },
    "shadow-demon-lord": {
        "trincheiras_lama": {"water": 0.30, "relief": 0.54, "wetness": 0.76, "foliage": ["dead_tree", "rock", "crate"], "variation_key": "corrupcao"},
        "terra_de_ninguem": {"water": 0.34, "relief": 0.62, "wetness": 0.62, "foliage": ["dead_tree", "rock"], "variation_key": "corrupcao"},
        "fronteira_cinza": {"water": 0.18, "relief": 0.78, "wetness": 0.32, "foliage": ["dead_tree", "ruin_pillar"], "variation_key": "corrupcao"},
        "vilarejo_sitiado": {"water": 0.20, "relief": 0.42, "wetness": 0.48, "foliage": ["dead_tree", "crate"], "variation_key": "corrupcao"},
        "catacumba_profana": {"water": 0.22, "relief": 0.70, "wetness": 0.52, "foliage": ["ruin_pillar", "rock"], "variation_key": "corrupcao"},
    },
    "vampire-v5": {
        "centro_noturno": {"water": 0.14, "relief": 0.22, "wetness": 0.42, "foliage": ["tree", "lamp"], "variation_key": "ressonancia"},
        "elisio": {"water": 0.18, "relief": 0.30, "wetness": 0.26, "foliage": ["tree", "bush", "lamp"], "variation_key": "ressonancia"},
        "esgotos_nosferatu": {"water": 0.42, "relief": 0.46, "wetness": 0.88, "foliage": ["rock", "crate"], "variation_key": "ressonancia"},
        "beco_ressonancia": {"water": 0.16, "relief": 0.26, "wetness": 0.60, "foliage": ["lamp", "crate"], "variation_key": "ressonancia"},
        "cais_neblina": {"water": 0.40, "relief": 0.34, "wetness": 0.78, "foliage": ["crate", "lamp"], "variation_key": "ressonancia"},
    },
    "vampire-v3": {
        "cidade_gotica": {"water": 0.16, "relief": 0.32, "wetness": 0.48, "foliage": ["lamp", "tree", "ruin_pillar"], "variation_key": "seita"},
        "catacumbas_antigas": {"water": 0.25, "relief": 0.56, "wetness": 0.66, "foliage": ["ruin_pillar", "rock"], "variation_key": "seita"},
        "mansao_refugio": {"water": 0.20, "relief": 0.36, "wetness": 0.34, "foliage": ["tree", "bush", "lamp"], "variation_key": "seita"},
        "docas_nevoa": {"water": 0.38, "relief": 0.34, "wetness": 0.78, "foliage": ["crate", "lamp"], "variation_key": "seita"},
        "ruinas_sabba": {"water": 0.22, "relief": 0.54, "wetness": 0.44, "foliage": ["dead_tree", "rock"], "variation_key": "seita"},
    },
    "hunter": {
        "rodovia_noite": {"water": 0.18, "relief": 0.40, "wetness": 0.40, "foliage": ["pine", "tree", "lamp"], "variation_key": "desespero"},
        "galpao_investigacao": {"water": 0.16, "relief": 0.24, "wetness": 0.50, "foliage": ["crate", "lamp"], "variation_key": "desespero"},
        "suburbio_alerta": {"water": 0.20, "relief": 0.28, "wetness": 0.34, "foliage": ["tree", "bush", "lamp"], "variation_key": "desespero"},
        "esconderijo_celula": {"water": 0.26, "relief": 0.50, "wetness": 0.44, "foliage": ["pine", "crate"], "variation_key": "desespero"},
        "zona_quarentena": {"water": 0.24, "relief": 0.48, "wetness": 0.58, "foliage": ["crate", "rock", "dead_tree"], "variation_key": "desespero"},
    },
    "demon-the-fallen": {
        "catedral_decadente": {"water": 0.18, "relief": 0.48, "wetness": 0.36, "foliage": ["ruin_pillar", "dead_tree", "lamp"], "variation_key": "tormento"},
        "fenda_abissal": {"water": 0.20, "relief": 0.84, "wetness": 0.22, "foliage": ["rock", "ruin_pillar", "dead_tree"], "variation_key": "tormento"},
        "distrito_profano": {"water": 0.20, "relief": 0.34, "wetness": 0.50, "foliage": ["lamp", "dead_tree", "crate"], "variation_key": "tormento"},
        "santuario_esquecido": {"water": 0.34, "relief": 0.58, "wetness": 0.56, "foliage": ["ruin_pillar", "tree", "rock"], "variation_key": "tormento"},
        "refugio_mortal": {"water": 0.16, "relief": 0.24, "wetness": 0.34, "foliage": ["tree", "bush", "lamp"], "variation_key": "tormento"},
    },
}


def encode_control(
    *,
    base_id: int,
    overlay_id: int,
    blend: int,
    angle: int,
    scale: int,
    hole: bool = False,
    navigable: bool = True,
    autoshader: bool = True,
) -> int:
    """Empacota uma célula do control map de 32 bits no formato Terrain3D."""
    return (
        ((max(0, min(31, base_id)) & 0x1F) << 27)
        | ((max(0, min(31, overlay_id)) & 0x1F) << 22)
        | ((max(0, min(255, blend)) & 0xFF) << 14)
        | ((max(0, min(15, angle)) & 0x0F) << 10)
        | ((max(0, min(7, scale)) & 0x07) << 7)
        | ((1 if hole else 0) << 2)
        | ((1 if navigable else 0) << 1)
        | (1 if autoshader else 0)
    )


def _clamp01(value: float) -> float:
    return 0.0 if value < 0.0 else 1.0 if value > 1.0 else value


def _hash2d(ix: int, iy: int, seed: int) -> float:
    h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967296.0


def _value_noise(x: float, y: float, seed: int) -> float:
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    a = _hash2d(ix, iy, seed)
    b = _hash2d(ix + 1, iy, seed)
    c = _hash2d(ix, iy + 1, seed)
    d = _hash2d(ix + 1, iy + 1, seed)
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy


def _fbm(x: float, y: float, seed: int, octaves: int = 4) -> float:
    total, amp, freq, norm = 0.0, 1.0, 1.0, 0.0
    for i in range(octaves):
        total += _value_noise(x * freq, y * freq, seed + i * 97) * amp
        norm += amp
        amp *= 0.5
        freq *= 2.04
    return total / norm if norm > 0 else 0.0


def _validate_request(
    width: int,
    height: int,
    room_count: int,
    seed: int | str,
    system_key: str | None = None,
    biome: str | None = None,
    relief: float | None = None,
    wetness: float | None = None,
    water_level: float | None = None,
    foliage_density: float | None = None,
    intensity: float | None = None,
) -> None:
    for name, value in (("width", width), ("height", height), ("room_count", room_count)):
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"{name} precisa ser um número inteiro")
    if not MIN_DIMENSION <= width <= MAX_DIMENSION:
        raise ValueError(f"width precisa estar entre {MIN_DIMENSION} e {MAX_DIMENSION}")
    if not MIN_DIMENSION <= height <= MAX_DIMENSION:
        raise ValueError(f"height precisa estar entre {MIN_DIMENSION} e {MAX_DIMENSION}")
    if not 1 <= room_count <= MAX_ROOMS:
        raise ValueError(f"room_count precisa estar entre 1 e {MAX_ROOMS}")
    if isinstance(seed, bool) or not isinstance(seed, (int, str)):
        raise ValueError("seed precisa ser um inteiro ou texto")
    if isinstance(seed, str) and (not seed or len(seed) > 128):
        raise ValueError("seed em texto precisa ter entre 1 e 128 caracteres")
    if system_key is not None and system_key not in SYSTEM_BIOMES:
        raise ValueError("system_key não reconhecido")
    if biome is not None and system_key is not None and biome not in SYSTEM_BIOMES[system_key]:
        raise ValueError("biome não pertence ao sistema informado")
    for name, value in (
        ("relief", relief), ("wetness", wetness), ("water_level", water_level),
        ("foliage_density", foliage_density), ("intensity", intensity),
    ):
        if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not 0.0 <= float(value) <= 1.0):
            raise ValueError(f"{name} precisa estar entre 0 e 1")

    # Each room occupies a separate partition with room for a three-cell
    # interior and a one-cell margin on each side.
    capacity = (width // 5) * (height // 5)
    if room_count > capacity:
        raise ValueError(
            f"room_count excede a capacidade desta dimensão (máximo {capacity})"
        )


def _partition_shape(width: int, height: int, room_count: int) -> tuple[int, int]:
    max_columns = width // 5
    max_rows = height // 5
    candidates = [
        (columns, rows)
        for columns in range(1, max_columns + 1)
        for rows in range(1, max_rows + 1)
        if columns * rows >= room_count
    ]
    return min(
        candidates,
        key=lambda shape: (
            abs((width / shape[0]) - (height / shape[1])),
            shape[0] * shape[1] - room_count,
        ),
    )


def generate_tactical_map(
    *,
    width: int = 32,
    height: int = 24,
    room_count: int = 8,
    seed: int | str = 0,
    system_key: str | None = None,
    biome: str | None = None,
    relief: float | None = None,
    wetness: float | None = None,
    water_level: float | None = None,
    foliage_density: float | None = None,
    intensity: float | None = None,
    variation_value: str | None = None,
) -> dict[str, Any]:
    """Gera um documento de mapa versionado com relevo Terrain3D, bioma e variações por sistema."""
    _validate_request(
        width, height, room_count, seed,
        system_key=system_key, biome=biome, relief=relief, wetness=wetness,
        water_level=water_level, foliage_density=foliage_density, intensity=intensity,
    )
    rng = random.Random(seed)
    noise_seed = rng.randint(1, 2**30)
    active_system = system_key or "one-ring"
    biome_table = SYSTEM_BIOMES[active_system]
    active_biome = biome if biome in biome_table else next(iter(biome_table.keys()))
    preset = biome_table[active_biome]

    eff_intensity = float(intensity) if intensity is not None else 0.35
    eff_water = float(water_level) if water_level is not None else float(preset["water"])
    eff_relief = _clamp01((float(relief) if relief is not None else float(preset["relief"])) + eff_intensity * 0.12)
    eff_wetness = _clamp01((float(wetness) if wetness is not None else float(preset["wetness"])) + eff_intensity * 0.18)
    eff_foliage = float(foliage_density) if foliage_density is not None else 0.4

    columns, rows = _partition_shape(width, height, room_count)
    partition_width = width // columns
    partition_height = height // rows

    rooms: list[dict[str, int | str]] = []
    room_centers: list[tuple[int, int]] = []
    for index in range(room_count):
        grid_x = index % columns
        grid_y = index // columns
        x_start = grid_x * partition_width
        y_start = grid_y * partition_height
        x_end = width if grid_x == columns - 1 else (grid_x + 1) * partition_width
        y_end = height if grid_y == rows - 1 else (grid_y + 1) * partition_height
        available_width = x_end - x_start - 2
        available_height = y_end - y_start - 2
        room_width = rng.randint(3, available_width)
        room_height = rng.randint(3, available_height)
        x = rng.randint(x_start + 1, x_end - room_width - 1)
        y = rng.randint(y_start + 1, y_end - room_height - 1)
        rooms.append({
            "id": f"room-{index + 1}",
            "x": x,
            "y": y,
            "width": room_width,
            "height": room_height,
        })
        room_centers.append((x + room_width // 2, y + room_height // 2))

    room_tiles: set[tuple[int, int]] = set()
    for room in rooms:
        for tile_y in range(int(room["y"]), int(room["y"]) + int(room["height"])):
            for tile_x in range(int(room["x"]), int(room["x"]) + int(room["width"])):
                room_tiles.add((tile_x, tile_y))

    corridors: list[dict[str, Any]] = []
    corridor_tiles: set[tuple[int, int]] = set()
    for index in range(1, room_count):
        parent_index = index - 1 if index % columns else index - columns
        start_x, start_y = room_centers[parent_index]
        end_x, end_y = room_centers[index]
        bend_x_first = bool(rng.getrandbits(1))
        points: list[tuple[int, int]] = [(start_x, start_y)]
        if bend_x_first:
            points.extend(((end_x, start_y), (end_x, end_y)))
        else:
            points.extend(((start_x, end_y), (end_x, end_y)))
        path: list[tuple[int, int]] = []
        for (x1, y1), (x2, y2) in zip(points, points[1:]):
            dx = 0 if x1 == x2 else (1 if x2 > x1 else -1)
            dy = 0 if y1 == y2 else (1 if y2 > y1 else -1)
            x, y = x1, y1
            while (x, y) != (x2, y2):
                if (x, y) not in path:
                    path.append((x, y))
                x += dx
                y += dy
            if (x, y) not in path:
                path.append((x, y))
        corridor_tiles.update(path)
        corridors.append({
            "id": f"corridor-{index}",
            "connects": [f"room-{parent_index + 1}", f"room-{index + 1}"],
            "path": [{"x": x, "y": y} for x, y in path],
        })

    # Relevo procedural estilo Terrain3D: nivelado dentro de salas e corredores.
    heightmap: list[float] = []
    wetness_map: list[float] = []
    control_map: list[int] = []
    elevation_cells: list[dict[str, Any]] = []
    foliage_items: list[dict[str, Any]] = []
    foliage_kinds = list(preset["foliage"])
    max_foliage = min(180, max(0, int(width * height * 0.08 * eff_foliage)))

    for y in range(height):
        ny = y / max(1, height - 1)
        for x in range(width):
            nx = x / max(1, width - 1)
            raw_h = _fbm(nx * 3.0 * (width / height), ny * 3.0, noise_seed, 4)
            h = _clamp01(0.48 + (raw_h - 0.5) * (0.28 + eff_relief * 0.92))
            wet = _clamp01(eff_wetness * 0.8 + (_fbm(nx * 4.0, ny * 4.0, noise_seed + 313, 2) - 0.5) * 0.5)
            in_room = (x, y) in room_tiles
            in_corridor = (x, y) in corridor_tiles
            if in_room or in_corridor:
                h = max(eff_water + 0.08, 0.5)
                base_id, overlay_id, blend, autoshader = 6, 1, 60, False
            else:
                if h <= eff_water:
                    base_id, overlay_id, blend, autoshader = 5, 4, int(wet * 180), True
                elif h >= 0.76:
                    base_id, overlay_id, blend, autoshader = 2, 3, int((h - 0.76) * 900), True
                else:
                    base_id, overlay_id, blend, autoshader = 0, (4 if wet > 0.65 else 1), int(wet * 190), True
            angle = int(_hash2d(x, y, noise_seed + 511) * 16)
            scale = int(_hash2d(x, y, noise_seed + 907) * 5) + 1
            packed = encode_control(
                base_id=base_id, overlay_id=overlay_id, blend=blend,
                angle=angle, scale=scale, hole=False,
                navigable=(in_room or in_corridor or h > eff_water + 0.02),
                autoshader=autoshader,
            )
            rh = round(h, 3)
            rw = round(wet, 3)
            heightmap.append(rh)
            wetness_map.append(rw)
            control_map.append(packed)
            elevation_cells.append({"x": x, "y": y, "height": rh, "wetness": rw, "control": packed})
            if (
                not in_room and not in_corridor and h > eff_water + 0.03
                and len(foliage_items) < max_foliage and rng.random() < eff_foliage * 0.16
            ):
                foliage_items.append({
                    "id": f"fol-{len(foliage_items) + 1}",
                    "kind": rng.choice(foliage_kinds),
                    "x": x,
                    "y": y,
                    "scale": round(0.7 + rng.random() * 0.6, 2),
                })

    terrain_cells = [
        {
            "x": x,
            "y": y,
            "kind": (
                "room" if (x, y) in room_tiles
                else "corridor" if (x, y) in corridor_tiles
                else "water" if heightmap[y * width + x] <= eff_water
                else "mountain" if heightmap[y * width + x] >= 0.78
                else "forest" if any(item["x"] == x and item["y"] == y for item in foliage_items)
                else "wall"
            ),
        }
        for y in range(height)
        for x in range(width)
    ]
    return {
        "version": 1,
        "generator": "procedural-tactical-v2-terrain3d",
        "seed": seed,
        "width": width,
        "height": height,
        "grid_kind": "square",
        "system_key": system_key,
        "biome": active_biome,
        "variation": {
            "key": preset["variation_key"],
            "value": variation_value,
            "intensity": round(eff_intensity, 3),
        },
        "terrain_map": {
            "cols": width,
            "rows": height,
            "water_level": round(eff_water, 3),
            "relief": round(eff_relief, 3),
            "wetness": round(eff_wetness, 3),
            "foliage_density": round(eff_foliage, 3),
            "heightmap": heightmap,
            "wetness_map": wetness_map,
            "control_map": control_map,
        },
        "layers": [
            {"id": "terrain", "type": "terrain", "cells": terrain_cells},
            {"id": "rooms", "type": "rooms", "items": rooms},
            {"id": "corridors", "type": "corridors", "items": corridors},
            {"id": "elevation", "type": "elevation", "cells": elevation_cells},
            {"id": "foliage", "type": "foliage", "items": foliage_items},
        ],
    }
