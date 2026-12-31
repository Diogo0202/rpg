"""Gemini para imagens (ATL-10): contrato, consumo e falhas, sempre com o Google falso."""
from __future__ import annotations

import base64
import json
import logging

import httpx
import pytest

from app.adapters.outbound.images import gemini
from tests.test_campaign_images import C, World, png

KEY = "chave-falsa-do-google"
RESERVE = 150_000
# 12 de entrada a 1,50; 1120 de imagem a 30; 40 de texto e 500 de raciocínio a 7,50.
USAGE = {
    "promptTokenCount": 12, "candidatesTokenCount": 1160, "thoughtsTokenCount": 500, "totalTokenCount": 1672,
    "candidatesTokensDetails": [{"modality": "IMAGE", "tokenCount": 1120}, {"modality": "TEXT", "tokenCount": 40}],
}
COST = 18 + 33_600 + 4_050


def inline(data, mime="image/png", **extra):
    return {"inlineData": {"mimeType": mime, "data": base64.b64encode(data).decode()}, **extra}


def answer(*parts, usage=USAGE, finish="STOP"):
    body = {"candidates": [{"content": {"parts": list(parts)}, "finishReason": finish}]}
    if usage is not None:
        body["usageMetadata"] = usage
    return httpx.Response(200, json=body)


@pytest.fixture
def google(monkeypatch):
    for name in ("IMAGE_GEN_URL", "IMAGE_GEN_MODEL", "IMAGE_GEN_COST_MICRO_USD", "IMAGE_GEN_TIMEOUT_SECONDS",
                 "IMAGE_GEN_INPUT_USD_PER_MILLION", "IMAGE_GEN_IMAGE_USD_PER_MILLION", "IMAGE_GEN_TEXT_USD_PER_MILLION"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("IMAGE_GEN_ENABLED", "true")
    monkeypatch.setenv("IMAGE_GEN_PROVIDER", "gemini")
    monkeypatch.setenv("IMAGE_GEN_API_KEY", KEY)


def test_request_shape_drafts_text_and_real_usage(monkeypatch, google, caplog):
    caplog.set_level(logging.DEBUG)
    world = World(monkeypatch)
    world.reply = lambda request: answer(
        inline(png(8, 8), thought=True), {"text": "pensando", "thought": True}, {"text": "Aqui está."}, inline(png(1264, 848)))
    response = world.generate(width=1536, height=1024)
    assert response.status_code == 201, response.text
    row = response.json()
    assert (row["width"], row["height"], row["provider"], row["model"]) == (1264, 848, "gemini", "gemini-nano-banana-3")
    assert row["params"] == {"width": 1536, "height": 1024}
    request = world.calls[0]
    assert str(request.url) == "https://generativelanguage.googleapis.com/v1/models/gemini-nano-banana-3:generateContent"
    assert request.headers["x-goog-api-key"] == KEY and "authorization" not in request.headers
    assert json.loads(request.content) == {
        "contents": [{"parts": [{"text": "Uma cripta úmida"}]}],
        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "3:2", "imageSize": "1K"}},
    }
    assert world.ledger.events == [("reserve", RESERVE), ("settle", COST)] and world.ledger.kinds == ["image"]
    assert world.ledger.tokens == [(12, 1660)]
    assert KEY not in caplog.text and KEY not in response.text


@pytest.mark.parametrize("size,ratio", [((1024, 1024), "1:1"), ((1536, 1024), "3:2"), ((1024, 1536), "2:3")])
def test_screen_formats_map_to_supported_ratios(monkeypatch, google, size, ratio):
    world = World(monkeypatch)
    world.reply = lambda request: answer(inline(png(4, 4)))
    assert world.generate(width=size[0], height=size[1]).status_code == 201
    assert json.loads(world.calls[0].content)["generationConfig"]["imageConfig"] == {"aspectRatio": ratio, "imageSize": "1K"}


@pytest.mark.parametrize("usage,cost", [
    (None, RESERVE),
    ({}, RESERVE),
    ({"promptTokenCount": "doze"}, RESERVE),
    # Sem detalhe por tipo, a saída inteira paga preço de imagem.
    ({"promptTokenCount": 10, "candidatesTokenCount": 1200}, 15 + 36_000),
    # Tokens que só aparecem no total também são cobrados.
    ({"promptTokenCount": 10, "candidatesTokenCount": 1120, "totalTokenCount": 1330}, 15 + 33_600 + 6_000),
    # Imagem devolvida nunca sai por menos que uma imagem 1K.
    ({"promptTokenCount": 10}, 33_600),
    # O consumo informado acima da reserva é cobrado inteiro.
    ({"promptTokenCount": 10, "candidatesTokenCount": 1120, "thoughtsTokenCount": 40_000,
      "candidatesTokensDetails": [{"modality": "IMAGE", "tokenCount": 1120}]}, 15 + 33_600 + 300_000),
])
def test_cost_follows_the_reported_usage(monkeypatch, google, usage, cost):
    world = World(monkeypatch)
    world.reply = lambda request: answer(inline(png()), usage=usage)
    assert world.generate().status_code == 201
    assert world.ledger.events[-1] == ("settle", cost)


@pytest.mark.parametrize("reply,message,cost", [
    (lambda: httpx.Response(200, json={"promptFeedback": {"blockReason": "SAFETY"},
                                       "usageMetadata": {"promptTokenCount": 10, "totalTokenCount": 10}}), "bloqueou", 15),
    (lambda: answer(usage={"promptTokenCount": 10, "thoughtsTokenCount": 100}, finish="IMAGE_SAFETY"), "bloqueou", 765),
    (lambda: answer({"text": "Não posso."}, usage=None), "sem imagem", RESERVE),
    (lambda: answer(inline(png(), thought=True), usage={"promptTokenCount": 10}), "sem imagem", 15),
    (lambda: answer({"inlineData": {"mimeType": "image/png", "data": "@@"}}), "imagem legível", COST),
    (lambda: answer(inline(b"<html>")), "imagem aceita", COST),
    (lambda: httpx.Response(200, content=b"nao e json"), "não reconhece", RESERVE),
    (lambda: httpx.Response(200, content=b"x" * (gemini.MAX_RESPONSE_BYTES + 1)), "grande demais", RESERVE),
])
def test_answers_without_a_usable_image_are_charged_by_usage(monkeypatch, google, reply, message, cost):
    world = World(monkeypatch)
    world.reply = lambda request: reply()
    response = world.generate()
    assert response.status_code == 502 and message in response.json()["detail"], response.text
    assert world.ledger.events[-1] == ("settle", cost)
    assert world.store.rows == [] and world.store.objects == {} and world.store.slots == {}


@pytest.mark.parametrize("status,http,closing", [
    (400, 502, ("settle", 0)), (401, 502, ("settle", 0)), (403, 502, ("settle", 0)), (404, 502, ("settle", 0)),
    (429, 429, ("settle", 0)), (500, 502, ("uncertain",)), (503, 502, ("uncertain",)),
])
def test_google_refusals_and_failures(monkeypatch, google, caplog, status, http, closing):
    world = World(monkeypatch)
    world.reply = lambda request: httpx.Response(status, json={"error": {"message": f"chave {KEY}"}})
    response = world.generate()
    assert response.status_code == http
    assert world.ledger.events[-1] == closing
    assert KEY not in response.text and KEY not in caplog.text


@pytest.mark.parametrize("name,value", [
    ("IMAGE_GEN_ENABLED", "false"), ("IMAGE_GEN_API_KEY", ""), ("IMAGE_GEN_MODEL", "gemini-x/../../v1beta"),
    ("IMAGE_GEN_MODEL", "gemini-x?key=1"), ("IMAGE_GEN_MODEL", "outro-modelo"), ("IMAGE_GEN_URL", "https://exemplo.example"),
    ("IMAGE_GEN_COST_MICRO_USD", "-1"), ("IMAGE_GEN_COST_MICRO_USD", "15000001"), ("IMAGE_GEN_IMAGE_USD_PER_MILLION", "nan"),
    ("IMAGE_GEN_TIMEOUT_SECONDS", "60"),
])
def test_bad_configuration_keeps_it_off(monkeypatch, google, name, value):
    monkeypatch.setenv(name, value)
    world = World(monkeypatch)
    assert world.generate().status_code == 503
    assert world.calls == [] and world.ledger.events == []


def test_official_prices_and_the_reserve_have_a_floor(monkeypatch, google):
    monkeypatch.setenv("IMAGE_GEN_IMAGE_USD_PER_MILLION", "1")
    monkeypatch.setenv("IMAGE_GEN_TEXT_USD_PER_MILLION", "10")
    monkeypatch.setenv("IMAGE_GEN_COST_MICRO_USD", "1")
    settings = gemini.gemini_settings()
    assert (settings.input_usd, settings.image_usd, settings.text_usd) == (1.5, 30.0, 10.0)
    assert settings.cost_micro == gemini.MINIMUM_RESERVE_MICRO
    assert KEY not in repr(settings)


def test_screen_learns_where_the_prompt_goes_and_the_budget(monkeypatch, google):
    config = World(monkeypatch).client.get(f"/api/v1/campaigns/{C}/images/config").json()
    assert "enviada ao Google" in config["notice"] and "dados pessoais" in config["notice"]
    assert (config["provider"], config["model"], config["budget_monthly_usd"]) == ("gemini", "gemini-nano-banana-3", 15)


def test_gemini_is_off_unless_enabled(monkeypatch):
    monkeypatch.delenv("IMAGE_GEN_ENABLED", raising=False)
    monkeypatch.setenv("IMAGE_GEN_PROVIDER", "gemini")
    monkeypatch.setenv("IMAGE_GEN_API_KEY", KEY)
    world = World(monkeypatch)
    assert world.generate().status_code == 503 and world.calls == []
    assert world.client.get(f"/api/v1/campaigns/{C}/images/config").json()["generation"] is False
