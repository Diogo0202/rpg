"""Adaptador do Google Gemini para imagens, desligado por padrão.

Contrato de ``generateContent`` (aistudio.google.com/docs/image-generation): o pedido vai com a
chave em ``x-goog-api-key`` e a imagem volta em ``candidates[].content.parts[].inlineData``. Partes
com ``thought`` são rascunhos. O raciocínio é cobrado mesmo sem ser devolvido e o modelo não aceita
``maxOutputTokens``: a reserva tem folga e a liquidação segue o ``usageMetadata`` da resposta.
"""

from __future__ import annotations

import base64
import binascii
import json
import math
import os
import re
from dataclasses import dataclass, field

from app.adapters.outbound.images.http import paid_post
from app.adapters.outbound.local_url import is_loopback_url
from app.application.images.ports import GeneratedImage, GeneratorError, GeneratorUnavailable
from app.domain.campaign_images import MAX_BYTES

BASE_URL = "https://generativelanguage.googleapis.com"
DEFAULT_MODEL = "gemini-nano-banana-3"
# O modelo entra no caminho da URL: só letras minúsculas, números, ponto e hífen.
MODEL_NAME = re.compile(r"gemini-[a-z0-9][a-z0-9.-]{0,60}")
# Proporções aceitas pelo Gemini para os três formatos da tela. O tamanho é sempre 1K.
ASPECT_RATIOS = {(1024, 1024): "1:1", (1536, 1024): "3:2", (1024, 1536): "2:3"}
# Preços oficiais em dólar por milhão de tokens (1 token a US$ 1 por milhão = 1 micro-USD).
# Valem como piso: a variável só pode aumentar.
INPUT_USD, IMAGE_USD, TEXT_USD = 1.50, 30.0, 7.50
IMAGE_TOKENS = 1120
# A reserva cobre a imagem, o texto do pedido e o raciocínio, com folga.
MINIMUM_RESERVE_MICRO, DEFAULT_RESERVE_MICRO = 100_000, 150_000
MAXIMUM_RESERVE_MICRO = 15_000_000
# A resposta pode trazer rascunhos junto da imagem final.
MAX_RESPONSE_BYTES = MAX_BYTES * 4 + 65_536
BLOCKED_REASONS = frozenset({
    "SAFETY", "IMAGE_SAFETY", "PROHIBITED_CONTENT", "IMAGE_PROHIBITED_CONTENT", "BLOCKLIST", "SPII",
    "RECITATION", "IMAGE_RECITATION",
})
BLOCKED = "O Google bloqueou o pedido por segurança ou política de conteúdo. Mude a descrição e tente de novo."
NO_IMAGE = "O Google respondeu sem imagem. Reescreva a descrição e tente de novo."


@dataclass(frozen=True)
class GeminiSettings:
    base_url: str
    model: str
    cost_micro: int
    timeout: float
    input_usd: float
    image_usd: float
    text_usd: float
    api_key: str = field(repr=False)
    provider: str = "gemini"
    notice: str = "A descrição é enviada ao Google. Não escreva dados pessoais."


def _price(name: str, floor: float) -> float:
    value = float(os.getenv(name, "").strip() or floor)
    if not math.isfinite(value) or value > 1000:
        raise ValueError(name)
    return max(value, floor)


def gemini_settings() -> GeminiSettings:
    key = os.getenv("IMAGE_GEN_API_KEY", "").strip()
    model = os.getenv("IMAGE_GEN_MODEL", "").strip() or DEFAULT_MODEL
    override = os.getenv("IMAGE_GEN_URL", "").strip().rstrip("/")
    try:
        reserve = int(os.getenv("IMAGE_GEN_COST_MICRO_USD", "").strip() or DEFAULT_RESERVE_MICRO)
        timeout = float(os.getenv("IMAGE_GEN_TIMEOUT_SECONDS", "").strip() or "40")
        prices = (_price("IMAGE_GEN_INPUT_USD_PER_MILLION", INPUT_USD), _price("IMAGE_GEN_IMAGE_USD_PER_MILLION", IMAGE_USD),
                  _price("IMAGE_GEN_TEXT_USD_PER_MILLION", TEXT_USD))
    except ValueError as error:
        raise GeneratorUnavailable() from error
    # Outro endereço só vale na própria máquina (testes): a chave não sai para terceiros.
    if (not key or not MODEL_NAME.fullmatch(model) or (override and not is_loopback_url(override))
            or not 0 < reserve <= MAXIMUM_RESERVE_MICRO or not 0 < timeout <= 45):
        raise GeneratorUnavailable()
    return GeminiSettings(override or BASE_URL, model, max(reserve, MINIMUM_RESERVE_MICRO), timeout, *prices, api_key=key)


def _count(usage: dict, name: str) -> int:
    value = usage.get(name, 0)
    if type(value) is not int or not 0 <= value <= 100_000_000:
        raise ValueError(name)
    return value


def usage_cost(settings: GeminiSettings, usage: object, *, has_image: bool) -> tuple[int | None, int, int]:
    """``(custo, tokens de entrada, tokens de saída)``. Sem ``usageMetadata`` legível o custo é ``None``."""
    if not isinstance(usage, dict) or not usage:
        return None, 0, 0
    try:
        prompt = _count(usage, "promptTokenCount") + _count(usage, "toolUsePromptTokenCount")
        answer, thoughts, total = (_count(usage, name) for name in ("candidatesTokenCount", "thoughtsTokenCount", "totalTokenCount"))
        details = usage.get("candidatesTokensDetails") or []
        image = sum(_count(item, "tokenCount") for item in details if item.get("modality") == "IMAGE")
    except (ValueError, TypeError, AttributeError):
        return None, 0, 0
    # Sem o detalhe por tipo, a saída inteira paga o preço de imagem, o mais alto.
    image = image or answer
    text = max(answer - image, 0)
    # Tokens que só aparecem no total também pagam o preço mais alto.
    extra = max(total - prompt - max(answer, image) - thoughts, 0)
    cost = math.ceil(prompt * settings.input_usd + (image + extra) * settings.image_usd + (text + thoughts) * settings.text_usd)
    if has_image:
        cost = max(cost, math.ceil(IMAGE_TOKENS * settings.image_usd))
    return cost, prompt, max(answer, image) + thoughts + extra


def read_response(settings: GeminiSettings, body: bytes) -> GeneratedImage:
    try:
        payload = json.loads(body)
        candidates = payload.get("candidates") or []
        parts = [part for candidate in candidates for part in (candidate.get("content") or {}).get("parts") or []]
        encoded = next((part["inlineData"]["data"] for part in parts
                        if not part.get("thought") and (part.get("inlineData") or {}).get("data")), None)
        blocked = bool((payload.get("promptFeedback") or {}).get("blockReason")) or any(
            candidate.get("finishReason") in BLOCKED_REASONS for candidate in candidates)
        usage = payload.get("usageMetadata")
    except (ValueError, TypeError, KeyError, AttributeError) as error:
        raise GeneratorError("O Google devolveu uma resposta que o sistema não reconhece.", charged=True) from error
    cost, input_tokens, output_tokens = usage_cost(settings, usage, has_image=encoded is not None)
    spent = {"cost_micro": cost, "input_tokens": input_tokens, "output_tokens": output_tokens}
    if encoded is None:
        raise GeneratorError(BLOCKED if blocked else NO_IMAGE, charged=True, **spent)
    try:
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, TypeError, binascii.Error) as error:
        raise GeneratorError("O Google não devolveu uma imagem legível.", charged=True, **spent) from error
    return GeneratedImage(data, **spent)


class GeminiImageGenerator:
    def settings(self) -> GeminiSettings:
        return gemini_settings()

    async def generate(self, prompt: str, width: int, height: int) -> GeneratedImage:
        settings = gemini_settings()
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseModalities": ["IMAGE"],
                "imageConfig": {"aspectRatio": ASPECT_RATIOS[(width, height)], "imageSize": "1K"},
            },
        }
        _, body = await paid_post(f"{settings.base_url}/v1/models/{settings.model}:generateContent",
                                  {"x-goog-api-key": settings.api_key}, payload,
                                  timeout=settings.timeout, limit=MAX_RESPONSE_BYTES)
        return read_response(settings, body)
