"""Envio, geração e exclusão de imagens da campanha.

Só narradores chegam aqui. A geração usa o mesmo orçamento mensal da IA: reserva antes de chamar,
e a mesma chave de operação nunca chama, cobra nem grava duas vezes.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
from dataclasses import dataclass
from uuid import UUID, uuid4, uuid5

from app.application.ai.ports import Actor, AiPrivateStore
from app.application.images.ports import GeneratorError, GeneratorUnavailable, ImageGenerator, ImageStore, Row
from app.domain.campaign_images import EXTENSIONS, CheckedImage, check_image
from app.domain.errors import (
    Conflict,
    DomainError,
    Forbidden,
    InvalidInput,
    NotFound,
    RateLimited,
    ServiceUnavailable,
    UnexpectedUpstreamResponse,
)

LOGGER = logging.getLogger(__name__)
MANAGER_ONLY = "Só o dono ou um mestre da campanha envia, gera ou apaga imagens."
DISABLED = "A geração de imagens está desligada neste servidor. O envio de arquivo continua disponível."
STORAGE_OFF = "O armazenamento de imagens não está configurado neste servidor."
BUSY_REASONS = frozenset({"budget", "busy", "rate"})
SIZES = frozenset({(1024, 1024), (1536, 1024), (1024, 1536)})


@dataclass(frozen=True)
class GenerateOrder:
    prompt: str
    title: str
    width: int
    height: int
    idempotency_key: UUID


class ImageService:
    def __init__(self, store: ImageStore, generator: ImageGenerator, ledger: AiPrivateStore) -> None:
        self._store = store
        self._generator = generator
        self._ledger = ledger

    def config(self, actor: Actor) -> Row:
        self._require_manager(actor)
        try:
            settings = self._generator.settings()
        except GeneratorUnavailable:
            return {"upload": self._store.is_configured(), "generation": False}
        return {"upload": self._store.is_configured(), "generation": self._store.is_configured(),
                "provider": settings.provider, "model": settings.model}

    async def upload(self, campaign_id: UUID, actor: Actor, data: bytes, declared: str | None, title: str, license_text: str) -> Row:
        self._require_manager(actor)
        self._require_storage()
        image = check_image(data, declared)
        return await self._save(campaign_id, actor, image, {
            "title": self._title(title), "license": license_text.strip(), "origin": "upload",
        })

    async def generate(self, campaign_id: UUID, actor: Actor, order: GenerateOrder) -> Row:
        self._require_manager(actor)
        self._require_storage()
        prompt, title = order.prompt.strip(), self._title(order.title)
        if len(prompt) < 3:
            raise InvalidInput("Descreva a imagem com pelo menos 3 caracteres.")
        if (order.width, order.height) not in SIZES:
            raise InvalidInput("Tamanho de imagem não oferecido.")
        operation_id = str(uuid5(campaign_id, f"image:{actor.id}:{order.idempotency_key}"))
        done = await self._store.find_operation(str(campaign_id), operation_id)
        if done:
            return done
        try:
            settings = self._generator.settings()
        except GeneratorUnavailable as error:
            raise ServiceUnavailable(DISABLED) from error
        await self._reserve(campaign_id, actor, operation_id, settings.cost_micro)
        if await self._ledger.dispatch(operation_id) is not True:
            await self._ledger.cancel(operation_id)
            raise ServiceUnavailable("A reserva da geração não pôde ser confirmada.")

        charged: bool | None = None
        try:
            raw = await self._generator.generate(prompt, order.width, order.height)
            charged = True
            try:
                image = check_image(raw)
            except DomainError as error:
                raise UnexpectedUpstreamResponse(f"O provedor não devolveu uma imagem aceita. {error.message}") from error
            row = await self._save(campaign_id, actor, image, {
                "title": title, "license": "", "origin": "generated", "provider": settings.provider,
                "model": settings.model, "prompt": prompt, "params": {"width": order.width, "height": order.height},
                "operation_id": operation_id,
            })
        except GeneratorError as error:
            charged = error.charged
            if error.retry_after is not None:
                raise RateLimited(error.message, retry_after_seconds=error.retry_after) from error
            raise UnexpectedUpstreamResponse(error.message) from error
        finally:
            await asyncio.shield(self._close_operation(operation_id, settings.cost_micro, charged))
        return row

    async def delete(self, campaign_id: UUID, actor: Actor, image_id: UUID) -> None:
        self._require_manager(actor)
        self._require_storage()
        row = await self._store.find(str(campaign_id), str(image_id))
        if not row:
            raise NotFound("Imagem não encontrada nesta campanha.")
        await self._store.delete(str(campaign_id), str(image_id), row["storage_path"])

    async def _save(self, campaign_id: UUID, actor: Actor, image: CheckedImage, fields: Row) -> Row:
        image_id = str(uuid4())
        path = f"{campaign_id}/{image_id}.{EXTENSIONS[image.mime]}"
        await self._store.put(path, image.data, image.mime)
        try:
            return await self._store.insert({
                **fields, "id": image_id, "campaign_id": str(campaign_id), "storage_path": path, "mime": image.mime,
                "bytes": len(image.data), "width": image.width, "height": image.height,
                "sha256": hashlib.sha256(image.data).hexdigest(), "author_id": actor.id,
            })
        except BaseException:
            # Sem registro o arquivo ficaria sem dono e sem procedência.
            await self._store.remove_object(path)
            raise

    async def _reserve(self, campaign_id: UUID, actor: Actor, operation_id: str, cost_micro: int) -> None:
        reserve = await self._ledger.reserve(str(campaign_id), actor.id, operation_id, cost_micro)
        if isinstance(reserve, dict) and reserve.get("admitted"):
            return
        reason = reserve.get("reason") if isinstance(reserve, dict) else None
        if reason == "duplicate":
            raise Conflict("Este pedido já foi enviado. Nenhuma nova chamada foi feita.")
        message = "Orçamento mensal ou limite de geração atingido. Aguarde antes de tentar de novo."
        if reason in BUSY_REASONS:
            raise RateLimited(message, retry_after_seconds="60")
        raise ServiceUnavailable(message)

    async def _close_operation(self, operation_id: str, cost_micro: int, charged: bool | None) -> None:
        try:
            if charged is None:
                await self._ledger.mark_uncertain(operation_id)
            elif await self._ledger.settle(operation_id, cost_micro if charged else 0, 0, 0) is not True:
                await self._ledger.mark_uncertain(operation_id)
        except Exception:
            LOGGER.warning("image_generation settlement=unavailable")

    def _require_storage(self) -> None:
        if not self._store.is_configured():
            raise ServiceUnavailable(STORAGE_OFF)

    @staticmethod
    def _require_manager(actor: Actor) -> None:
        if not actor.manager:
            raise Forbidden(MANAGER_ONLY)

    @staticmethod
    def _title(title: str) -> str:
        cleaned = " ".join(title.split())
        if not 1 <= len(cleaned) <= 120:
            raise InvalidInput("Dê um título de até 120 caracteres à imagem.")
        return cleaned
