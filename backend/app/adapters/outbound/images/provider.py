"""Adaptador genérico do provedor de imagens, desligado por padrão.

Contrato: ``POST IMAGE_GEN_URL`` com ``{"model", "prompt", "width", "height"}`` e a chave em
``Authorization``. A resposta é a própria imagem ou um JSON com ``image_base64`` (ou
``data[0].b64_json``). Endereços devolvidos pelo provedor nunca são abertos e redirecionamentos
não são seguidos, então uma resposta não alcança a rede interna. A chave não entra em logs,
erros nem respostas.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import json
import logging
import os
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import httpx

from app.adapters.outbound.local_url import is_loopback_url
from app.application.images.ports import GeneratorError, GeneratorUnavailable
from app.domain.campaign_images import MAX_BYTES

LOGGER = logging.getLogger(__name__)
MAX_RESPONSE_BYTES = MAX_BYTES * 4 // 3 + 65_536
MAX_COST_MICRO = 30_000_000
REJECTED_STATUSES = frozenset({400, 401, 403, 404, 422})


@dataclass(frozen=True)
class HttpImageSettings:
    url: str
    provider: str
    model: str
    cost_micro: int
    timeout: float
    api_key: str = field(repr=False)


def image_settings() -> HttpImageSettings:
    if os.getenv("IMAGE_GEN_ENABLED", "false").strip().lower() != "true":
        raise GeneratorUnavailable()
    url, key, model, provider = (os.getenv(name, "").strip() for name in (
        "IMAGE_GEN_URL", "IMAGE_GEN_API_KEY", "IMAGE_GEN_MODEL", "IMAGE_GEN_PROVIDER"))
    parsed = urlsplit(url)
    secure = parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password
    try:
        cost = int(os.getenv("IMAGE_GEN_COST_MICRO_USD", ""))
        timeout = float(os.getenv("IMAGE_GEN_TIMEOUT_SECONDS", "40"))
    except ValueError as error:
        raise GeneratorUnavailable() from error
    if (not (secure or is_loopback_url(url)) or not key or not 1 <= len(model) <= 120 or not 1 <= len(provider) <= 80
            or not 0 < cost <= MAX_COST_MICRO or not 0 < timeout <= 45):
        raise GeneratorUnavailable()
    return HttpImageSettings(url, provider, model, cost, timeout, key)


def _decode(content_type: str, body: bytes) -> bytes:
    if content_type.startswith("image/"):
        return body
    try:
        payload = json.loads(body)
        encoded = payload.get("image_base64") or payload["data"][0]["b64_json"]
        return base64.b64decode(encoded, validate=True)
    except (ValueError, TypeError, KeyError, IndexError, AttributeError, binascii.Error) as error:
        raise GeneratorError("O provedor não devolveu uma imagem.", charged=True) from error


class HttpImageGenerator:
    def settings(self) -> HttpImageSettings:
        return image_settings()

    async def generate(self, prompt: str, width: int, height: int) -> bytes:
        settings = image_settings()
        headers = {"Authorization": f"Bearer {settings.api_key}"}
        payload = {"model": settings.model, "prompt": prompt, "width": width, "height": height}
        try:
            async with asyncio.timeout(settings.timeout):
                async with httpx.AsyncClient(timeout=settings.timeout, follow_redirects=False) as client:
                    async with client.stream("POST", settings.url, headers=headers, json=payload) as response:
                        status = response.status_code
                        if status == 429:
                            retry = response.headers.get("Retry-After", "")
                            raise GeneratorError("O provedor pediu para aguardar antes de gerar de novo.", charged=False,
                                                 retry_after=retry if retry.isdigit() else "60")
                        if status in REJECTED_STATUSES:
                            raise GeneratorError(f"O provedor recusou o pedido ({status}).", charged=False)
                        if status >= 500 or status >= 300:
                            raise GeneratorError(f"O provedor falhou ({status}).", charged=None)
                        chunks, total = [], 0
                        async for chunk in response.aiter_bytes():
                            total += len(chunk)
                            if total > MAX_RESPONSE_BYTES:
                                raise GeneratorError("A imagem devolvida pelo provedor é grande demais.", charged=True)
                            chunks.append(chunk)
                        return _decode(response.headers.get("content-type", ""), b"".join(chunks))
        except GeneratorError as error:
            LOGGER.warning("image_generation status=failed charged=%s", error.charged)
            raise
        except httpx.ConnectError as error:
            raise GeneratorError("Não foi possível falar com o provedor.", charged=False) from error
        except (TimeoutError, httpx.TimeoutException) as error:
            raise GeneratorError("O provedor não respondeu a tempo.", charged=None) from error
        except httpx.HTTPError as error:
            raise GeneratorError("A comunicação com o provedor falhou.", charged=None) from error
