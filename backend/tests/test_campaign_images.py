"""ATL-10: conferência pelos bytes, permissões, provedor falso, orçamento e repetição."""
from __future__ import annotations

import base64
import json
import logging
import struct
import zlib

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.adapters.inbound.http import campaign_images as route
from app.adapters.outbound.images import provider as image_provider
from app.application.ai.ports import Actor
from app.application.images.ports import QuotaExceeded
from app.domain import campaign_images as domain
from app.domain.errors import InvalidInput, LimitExceeded

C = "10000000-0000-4000-8000-000000000001"
U = "20000000-0000-4000-8000-000000000001"
KEY = "chave-falsa-de-imagem"
URL = "http://127.0.0.1:9/generate"


def chunk(kind: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))


def png(width=2, height=3, extra=b"", tail=b"") -> bytes:
    pixels = zlib.compress(b"".join(b"\x00" + b"\x00" * width for _ in range(height)))
    header = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + extra + chunk(b"IDAT", pixels) + chunk(b"IEND", b"") + tail


def segment(marker: int, body: bytes) -> bytes:
    return bytes([0xFF, marker]) + struct.pack(">H", len(body) + 2) + body


def jpeg(width=8, height=4, orientation=6, tail=b"") -> bytes:
    exif = domain._orientation_segment(orientation)[4:] + b"GPS-SECRETO"
    frame = struct.pack(">BHHB", 8, height, width, 1) + b"\x01\x11\x00"
    return (b"\xff\xd8" + segment(0xE1, exif) + segment(0xFE, b"comentario-secreto") + segment(0xC0, frame)
            + segment(0xDA, b"\x01\x01\x00\x00\x3f\x00") + b"\x12\x34\xff\xd9" + tail)


def webp(width=5, height=7) -> bytes:
    bits = (width - 1) | ((height - 1) << 14)
    def part(kind, body):
        return kind + struct.pack("<I", len(body)) + body + (b"\x00" if len(body) & 1 else b"")
    vp8x = bytes([0x0C, 0, 0, 0]) + (width - 1).to_bytes(3, "little") + (height - 1).to_bytes(3, "little")
    body = b"WEBP" + part(b"VP8X", vp8x) + part(b"VP8L", b"\x2f" + struct.pack("<I", bits)) + part(b"EXIF", b"GPS-SECRETO") + part(b"XMP ", b"autor-secreto")
    return b"RIFF" + struct.pack("<I", len(body)) + body


@pytest.mark.parametrize("data,mime,size", [(png(), "image/png", (2, 3)), (jpeg(), "image/jpeg", (8, 4)), (webp(), "image/webp", (5, 7))])
def test_reads_type_and_size_from_the_bytes(data, mime, size):
    image = domain.check_image(data, mime)
    assert (image.mime, image.width, image.height) == (mime, *size)


def test_metadata_and_trailing_bytes_are_removed_and_orientation_stays():
    cleaned = domain.check_image(png(extra=chunk(b"tEXt", b"GPS-SECRETO"), tail=b"<script>")).data
    assert b"GPS-SECRETO" not in cleaned and b"<script>" not in cleaned
    cleaned = domain.check_image(jpeg(tail=b"<script>")).data
    assert b"GPS-SECRETO" not in cleaned and b"comentario" not in cleaned and b"<script>" not in cleaned
    assert domain._orientation(cleaned[6:6 + struct.unpack(">H", cleaned[4:6])[0] - 2]) == 6
    cleaned = domain.check_image(webp()).data
    assert b"GPS-SECRETO" not in cleaned and b"autor-secreto" not in cleaned
    assert struct.unpack("<I", cleaned[4:8])[0] + 8 == len(cleaned) and cleaned[20] & 0x0C == 0


@pytest.mark.parametrize("data", [
    b"", b"<svg onload=alert(1)>", b"GIF89a....", b"%PDF-1.7", png()[:40], jpeg()[:-6], webp()[:30],
    b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 2, 2, 8, 0, 0, 0, 0)) + chunk(b"IEND", b""),
    b"RIFF\x04\x00\x00\x00WEBP", b"\xff\xd8\xff\xd9",
])
def test_rejects_what_is_not_a_complete_image(data):
    with pytest.raises(InvalidInput):
        domain.check_image(data)


def test_declared_type_has_to_match_and_limits_apply():
    with pytest.raises(InvalidInput):
        domain.check_image(png(), "image/jpeg")
    with pytest.raises(LimitExceeded):
        domain.check_image(png(width=domain.MAX_SIDE + 1, height=1))
    with pytest.raises(LimitExceeded):
        domain.check_image(png() + b"0" * domain.MAX_BYTES)


class Store:
    def __init__(self):
        self.objects, self.rows, self.fail_insert = {}, [], False
        self.slots, self.full, self.stale = {}, None, []

    async def reserve(self, campaign, image, size):
        if self.full:
            raise QuotaExceeded(self.full)
        self.slots[image] = size

    async def release(self, image):
        self.slots.pop(image, None)

    async def leftovers(self, campaign):
        return self.stale

    async def usage(self, campaign):
        mega = 1024 * 1024
        return {"images": 200, "bytes": 250 * mega, "account_bytes": 1024 * mega,
                "max_images": 200, "max_bytes": 250 * mega, "max_account_bytes": 1024 * mega}

    def is_configured(self):
        return True

    async def find_operation(self, campaign, operation):
        return next((row for row in self.rows if row.get("operation_id") == operation), None)

    async def find(self, campaign, image):
        return next((row for row in self.rows if row["id"] == image and row["campaign_id"] == campaign), None)

    async def put(self, path, data, mime):
        self.objects[path] = data

    async def insert(self, row):
        if self.fail_insert:
            raise RuntimeError("banco fora")
        self.rows.append(row)
        return row

    async def delete(self, campaign, image, path):
        self.objects.pop(path)
        self.rows = [row for row in self.rows if row["id"] != image]
        self.slots.pop(image, None)

    async def remove_object(self, path):
        self.objects.pop(path, None)


class Ledger:
    def __init__(self):
        self.events, self.admit, self.operations, self.kinds, self.tokens = [], {"admitted": True}, set(), [], []

    async def reserve(self, campaign, user, operation, micro, kind="text"):
        self.kinds.append(kind)
        if operation in self.operations:
            return {"admitted": False, "reason": "duplicate"}
        if self.admit.get("admitted"):
            self.operations.add(operation)
        self.events.append(("reserve", micro))
        return self.admit

    async def dispatch(self, operation):
        return True

    async def settle(self, operation, micro, input_tokens, output_tokens):
        self.tokens.append((input_tokens, output_tokens))
        self.events.append(("settle", micro))
        return True

    async def mark_uncertain(self, operation):
        self.events.append(("uncertain",))
        return True

    async def cancel(self, operation):
        self.events.append(("cancel",))
        return True


class World:
    def __init__(self, monkeypatch, manager=True):
        self.store, self.ledger, self.calls = Store(), Ledger(), []
        self.reply = lambda request: httpx.Response(200, json={"image_base64": base64.b64encode(png()).decode()})
        app = FastAPI()
        app.include_router(route.router)
        app.dependency_overrides[route.campaign_actor] = lambda: Actor(U, manager, True)
        app.dependency_overrides[route.image_store] = lambda: self.store
        app.dependency_overrides[route.ai_private_store] = lambda: self.ledger
        self.client = TestClient(app)
        real = httpx.AsyncClient

        def handler(request):
            self.calls.append(request)
            return self.reply(request)

        monkeypatch.setattr(image_provider.httpx, "AsyncClient",
                            lambda **kwargs: real(transport=httpx.MockTransport(handler), **kwargs))

    def generate(self, key="30000000-0000-4000-8000-000000000001", **extra):
        return self.client.post(f"/api/v1/campaigns/{C}/images/generate",
                                json={"prompt": "Uma cripta úmida", "title": "Cripta", "idempotency_key": key, **extra})

    def upload(self, data=None, mime="image/png", title="Planta"):
        return self.client.post(f"/api/v1/campaigns/{C}/images", params={"title": title, "license": "CC0"},
                                content=png() if data is None else data, headers={"Content-Type": mime})


@pytest.fixture
def enabled(monkeypatch):
    for name, value in {"IMAGE_GEN_ENABLED": "true", "IMAGE_GEN_URL": URL, "IMAGE_GEN_API_KEY": KEY, "IMAGE_GEN_MODEL": "modelo-falso",
                        "IMAGE_GEN_PROVIDER": "falso", "IMAGE_GEN_COST_MICRO_USD": "40000"}.items():
        monkeypatch.setenv(name, value)


def test_off_by_default_but_upload_works(monkeypatch):
    monkeypatch.delenv("IMAGE_GEN_ENABLED", raising=False)
    world = World(monkeypatch)
    config = world.client.get(f"/api/v1/campaigns/{C}/images/config").json()
    assert (config["upload"], config["generation"], config["usage"]["max_images"]) == (True, False, 200)
    refused = world.generate()
    assert refused.status_code == 503 and "desligada" in refused.json()["detail"]
    assert world.calls == [] and world.ledger.events == []
    row = world.upload().json()
    assert (row["origin"], row["author_id"], row["license"], row["mime"]) == ("upload", U, "CC0", "image/png")
    assert row["storage_path"] == f"{C}/{row['id']}.png" and len(row["sha256"]) == 64


def test_only_managers(monkeypatch, enabled):
    world = World(monkeypatch, manager=False)
    for response in (world.upload(), world.generate(), world.client.get(f"/api/v1/campaigns/{C}/images/config"),
                     world.client.delete(f"/api/v1/campaigns/{C}/images/{C}")):
        assert response.status_code == 403
    assert world.calls == [] and world.store.objects == {}


def test_upload_refuses_a_file_that_lies_about_its_type(monkeypatch):
    world = World(monkeypatch)
    assert world.upload(b"<html>", "image/png").status_code == 422
    assert world.upload(png(), "image/webp").status_code == 422
    assert world.store.objects == {}


def test_generation_keeps_provenance_charges_once_and_repeats_for_free(monkeypatch, enabled, caplog):
    world = World(monkeypatch)
    with caplog.at_level(logging.DEBUG):
        first = world.generate(width=1536, height=1024)
    assert first.status_code == 201, first.text
    row = first.json()
    assert {key: row[key] for key in ("origin", "provider", "model", "prompt", "params", "author_id")} == {
        "origin": "generated", "provider": "falso", "model": "modelo-falso", "prompt": "Uma cripta úmida",
        "params": {"width": 1536, "height": 1024}, "author_id": U}
    assert world.calls[0].headers["authorization"] == f"Bearer {KEY}"
    assert world.ledger.events == [("reserve", 40000), ("settle", 40000)]
    again = world.generate(width=1536, height=1024)
    assert again.json()["id"] == row["id"]
    assert len(world.calls) == 1 and len(world.store.rows) == 1 and len(world.ledger.events) == 2
    assert KEY not in caplog.text and KEY not in first.text


def test_raw_image_and_openai_shaped_answers_are_accepted(monkeypatch, enabled):
    world = World(monkeypatch)
    world.reply = lambda request: httpx.Response(200, content=png(), headers={"content-type": "image/png"})
    assert world.generate().status_code == 201
    world.reply = lambda request: httpx.Response(200, json={"data": [{"b64_json": base64.b64encode(webp()).decode()}]})
    assert world.generate("30000000-0000-4000-8000-000000000002").json()["mime"] == "image/webp"


def timeout(request):
    raise httpx.ReadTimeout("parado", request=request)


def refused(request):
    raise httpx.ConnectError("recusado", request=request)


@pytest.mark.parametrize("reply,status,closing", [
    (timeout, 502, ("uncertain",)),
    (refused, 502, ("settle", 0)),
    (lambda request: httpx.Response(429, headers={"Retry-After": "17"}), 429, ("settle", 0)),
    (lambda request: httpx.Response(401, json={}), 502, ("settle", 0)),
    (lambda request: httpx.Response(503, json={}), 502, ("uncertain",)),
    (lambda request: httpx.Response(302, headers={"location": "http://169.254.169.254/latest"}), 502, ("uncertain",)),
    (lambda request: httpx.Response(200, json={"url": "http://169.254.169.254/latest"}), 502, ("settle", 40000)),
    (lambda request: httpx.Response(200, content=b"<html>ops</html>", headers={"content-type": "image/png"}), 502, ("settle", 40000)),
    (lambda request: httpx.Response(200, content=b"0" * (image_provider.MAX_RESPONSE_BYTES + 1)), 502, ("settle", 40000)),
])
def test_provider_failures(monkeypatch, enabled, caplog, reply, status, closing):
    world = World(monkeypatch)
    world.reply = reply
    with caplog.at_level(logging.DEBUG):
        response = world.generate()
    assert response.status_code == status, response.text
    assert world.ledger.events == [("reserve", 40000), closing]
    assert world.store.rows == [] and world.store.objects == {}
    assert len(world.calls) == 1, "nenhum endereço devolvido pelo provedor é aberto"
    assert KEY not in caplog.text and KEY not in response.text
    if status == 429:
        assert response.headers["retry-after"] == "17"
    repeat = world.generate()
    assert repeat.status_code == 409 and len(world.calls) == 1


def test_oversized_dimensions_from_the_provider_are_charged_and_dropped(monkeypatch, enabled):
    world = World(monkeypatch)
    world.reply = lambda request: httpx.Response(200, content=png(domain.MAX_SIDE + 1, 1), headers={"content-type": "image/png"})
    assert world.generate().status_code == 502
    assert world.ledger.events[-1] == ("settle", 40000) and world.store.objects == {}


def test_budget_refusal_never_reaches_the_provider(monkeypatch, enabled):
    world = World(monkeypatch)
    world.ledger.admit = {"admitted": False, "reason": "budget"}
    assert world.generate().status_code == 429
    assert world.calls == []


def test_storage_failure_leaves_no_orphan_and_still_charges(monkeypatch, enabled):
    world = World(monkeypatch)
    world.store.fail_insert = True
    with pytest.raises(RuntimeError):
        world.generate()
    assert world.store.objects == {} and world.ledger.events[-1] == ("settle", 40000)


def test_delete_removes_file_and_record(monkeypatch):
    world = World(monkeypatch)
    row = world.upload().json()
    assert world.client.delete(f"/api/v1/campaigns/{C}/images/{row['id']}").status_code == 204
    assert world.store.rows == [] and world.store.objects == {}
    assert world.client.delete(f"/api/v1/campaigns/{C}/images/{row['id']}").status_code == 404


@pytest.mark.parametrize("name,value", [
    ("IMAGE_GEN_ENABLED", "false"), ("IMAGE_GEN_URL", "http://exemplo.example/generate"), ("IMAGE_GEN_URL", "file:///etc/passwd"),
    ("IMAGE_GEN_API_KEY", ""), ("IMAGE_GEN_MODEL", ""), ("IMAGE_GEN_COST_MICRO_USD", "0"), ("IMAGE_GEN_COST_MICRO_USD", "x"),
])
def test_incomplete_configuration_stays_off(monkeypatch, enabled, name, value):
    monkeypatch.setenv(name, value)
    with pytest.raises(image_provider.GeneratorUnavailable):
        image_provider.image_settings()


def test_only_the_upload_route_accepts_more_than_one_megabyte(monkeypatch):
    from app import security
    assert security.IMAGE_BODY_LIMIT == domain.MAX_BYTES
    assert security._IMAGE_UPLOAD.fullmatch(f"/api/v1/campaigns/{C}/images")
    assert not security._IMAGE_UPLOAD.fullmatch(f"/api/v1/campaigns/{C}/images/generate")
    assert not security._IMAGE_UPLOAD.fullmatch(f"/api/v1/campaigns/{C}/ai/tutor")


@pytest.mark.parametrize("scope,fragment", [
    ("campaign_images", "200 de 200 imagens"), ("campaign_bytes", "250 MB de 250 MB"), ("account_bytes", "1,0 GB de 1,0 GB"),
])
def test_full_quota_refuses_before_storing_or_paying(monkeypatch, enabled, scope, fragment):
    world = World(monkeypatch)
    world.store.full = scope
    for response in (world.upload(), world.generate()):
        assert response.status_code == 413 and fragment in response.json()["detail"]
    assert world.calls == [] and world.ledger.events == [] and world.store.objects == {} and world.store.rows == []


def test_generation_holds_the_largest_file_and_frees_it_when_nothing_is_saved(monkeypatch, enabled):
    world = World(monkeypatch)
    held = []

    def refused(request):
        held.extend(world.store.slots.values())
        return httpx.Response(500)

    world.reply = refused
    assert world.generate().status_code == 502
    assert held == [domain.MAX_BYTES] and world.store.slots == {}
    world.ledger.admit = {"admitted": False, "reason": "budget"}
    assert world.generate(key="30000000-0000-4000-8000-000000000002").status_code == 429
    assert world.store.slots == {}


def test_refused_record_removes_the_file_and_frees_the_slot(monkeypatch):
    world = World(monkeypatch)
    world.store.fail_insert = True
    with pytest.raises(RuntimeError):
        world.upload()
    assert world.store.objects == {} and world.store.slots == {}


def test_leftover_files_are_removed_before_the_next_upload(monkeypatch):
    world = World(monkeypatch)
    old = "40000000-0000-4000-8000-000000000001"
    world.store.objects[f"antiga/{old}.webp"] = b"x"
    world.store.slots[old] = 1
    world.store.stale = [{"campaign_id": "antiga", "image_id": old}]
    assert world.upload().status_code == 201
    assert f"antiga/{old}.webp" not in world.store.objects and old not in world.store.slots


def test_upload_and_generation_have_their_own_rate_limits():
    from app import security
    upload, generate = f"/api/v1/campaigns/{C}/images", f"/api/v1/campaigns/{C}/images/generate"
    assert security._category(upload, "POST") == security._category(f"{upload}/", "POST") == "image_upload"
    assert security._category(generate, "POST") == "image_generation"
    assert security._category(f"{upload}/config", "GET") == "default"
    assert security._USER_LIMITS["image_upload"] == security.Limit(10, 60)
    assert security._USER_LIMITS["image_generation"] == security.Limit(5, 60)
    limiter = security.BoundedRateLimiter()
    admitted = [limiter.consume(("uid:a", "image_upload"), security._USER_LIMITS["image_upload"])[0] for _ in range(11)]
    assert admitted == [True] * 10 + [False]
