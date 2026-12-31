"""Estorno da reserva: só quando o provedor não pôde ter cobrado."""
from __future__ import annotations

import asyncio

import httpx
import pytest

from app.adapters.outbound.ai import provider as ai_provider
from app.application.ai.paid_generation import PaidGeneration
from app.application.ai.ports import Actor

CONTEXT = {"expression": "2+2", "values": {}, "server_result": 4}
ACTOR = Actor("20000000-0000-4000-8000-000000000001", True, True)


class Ledger:
    def __init__(self):
        self.calls = []

    async def reserve(self, *args):
        self.calls.append("reserve")
        return {"admitted": True}

    async def dispatch(self, operation):
        return True

    async def settle(self, operation, micro, input_tokens, output_tokens):
        self.calls.append(("settle", micro))
        return True

    async def mark_uncertain(self, operation):
        self.calls.append("uncertain")
        return True

    async def cancel(self, operation):
        self.calls.append("cancel")
        return True


@pytest.fixture
def enabled(monkeypatch):
    monkeypatch.setenv("AI_ENABLED", "true")
    monkeypatch.setenv("OPENAI_API_KEY", "chave-falsa")
    monkeypatch.setenv("AI_INPUT_USD_PER_MILLION", str(ai_provider.BASE_INPUT_PRICE))
    monkeypatch.setenv("AI_OUTPUT_USD_PER_MILLION", str(ai_provider.BASE_OUTPUT_PRICE))


def run(monkeypatch, handler):
    real = httpx.AsyncClient
    monkeypatch.setattr(ai_provider.httpx, "AsyncClient", lambda **kwargs: real(transport=httpx.MockTransport(handler), **kwargs))
    ledger = Ledger()
    with pytest.raises(ai_provider.AIProviderError):
        asyncio.run(PaidGeneration(ledger, ai_provider.OpenAiProvider()).run("c", ACTOR, "math_tutor", CONTEXT, None, "op"))
    return ledger.calls[1:]


@pytest.mark.parametrize("status", sorted(ai_provider.REJECTED_STATUSES))
def test_refused_request_returns_the_whole_reserve(monkeypatch, enabled, status):
    assert run(monkeypatch, lambda request: httpx.Response(status, json={})) == [("settle", 0)]


@pytest.mark.parametrize("status", [500, 502, 503])
def test_server_error_keeps_the_reserve(monkeypatch, enabled, status):
    assert run(monkeypatch, lambda request: httpx.Response(status, json={})) == ["uncertain"]


@pytest.mark.parametrize("error,expected", [
    (httpx.ConnectError, [("settle", 0)]),
    (httpx.ReadTimeout, ["uncertain"]),
    (httpx.ConnectTimeout, ["uncertain"]),
])
def test_network_failures(monkeypatch, enabled, error, expected):
    def handler(request):
        raise error("falha", request=request)

    assert run(monkeypatch, handler) == expected


def test_alternative_url_only_accepts_the_local_machine(monkeypatch, enabled):
    monkeypatch.setenv("AI_API_URL", "http://127.0.0.1:9/v1/responses")
    assert ai_provider._api_url() == "http://127.0.0.1:9/v1/responses"
    assert ai_provider.provider_settings().enabled
    monkeypatch.setenv("AI_API_URL", "https://outro.example/v1")
    with pytest.raises(ai_provider.AIUnavailable):
        ai_provider.provider_settings()
