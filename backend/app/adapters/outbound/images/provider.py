"""Adaptador genérico do provedor de imagens, desligado por padrão, e a escolha do adaptador.

Contrato: ``POST IMAGE_GEN_URL`` com ``{"model", "prompt", "width", "height"}`` e a chave em
``Authorization``. A resposta é a própria imagem ou um JSON com ``image_base64`` (ou
``data[0].b64_json``). Endereços devolvidos pelo provedor nunca são abertos e redirecionamentos
não são seguidos, então uma resposta não alcança a rede interna. A chave não entra em logs,
erros nem respostas.
"""

from __future__ import annotations

import base64
import binascii
import json
import os
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import httpx  # noqa: F401  (os testes trocam o transporte por aqui)

from app.adapters.outbound.images.gemini import GeminiImageGenerator
from app.adapters.outbound.images.http import paid_post
from app.adapters.outbound.local_url import is_loopback_url
from app.application.images.ports import GeneratedImage, GeneratorError, GeneratorUnavailable
from app.domain.campaign_images import MAX_BYTES

MAX_RESPONSE_BYTES = MAX_BYTES * 4 // 3 + 65_536
MAX_COST_MICRO = 15_000_000


@dataclass(frozen=True)
class HttpImageSettings:
    url: str
    provider: str
    model: str
    cost_micro: int
    timeout: float
    api_key: str = field(repr=False)

    @property
    def notice(self) -> str:
        return f"A descrição é enviada ao provedor {self.provider}. Não escreva dados pessoais."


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

    async def generate(self, prompt: str, width: int, height: int) -> GeneratedImage:
        settings = image_settings()
        content_type, body = await paid_post(
            settings.url, {"Authorization": f"Bearer {settings.api_key}"},
            {"model": settings.model, "prompt": prompt, "width": width, "height": height},
            timeout=settings.timeout, limit=MAX_RESPONSE_BYTES,
        )
        return GeneratedImage(_decode(content_type, body))


class ConfiguredImageGenerator:
    """``IMAGE_GEN_PROVIDER=gemini`` usa o adaptador do Google; outro nome usa o genérico."""

    def _chosen(self) -> GeminiImageGenerator | HttpImageGenerator:
        if os.getenv("IMAGE_GEN_ENABLED", "false").strip().lower() != "true":
            raise GeneratorUnavailable()
        gemini = os.getenv("IMAGE_GEN_PROVIDER", "").strip().lower() == "gemini"
        return GeminiImageGenerator() if gemini else HttpImageGenerator()

    def settings(self):
        return self._chosen().settings()

    async def generate(self, prompt: str, width: int, height: int) -> GeneratedImage:
        return await self._chosen().generate(prompt, width, height)
