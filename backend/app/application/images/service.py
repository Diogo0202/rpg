"""Envio, geração e exclusão de imagens da campanha.

Só narradores chegam aqui. A geração tem orçamento mensal próprio, separado da IA de texto: reserva antes de chamar,
e a mesma chave de operação nunca chama, cobra nem grava duas vezes.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
from dataclasses import dataclass
from uuid import UUID, uuid4, uuid5

from app.application.ai.ports import Actor, AiPrivateStore
from app.application.images.ports import (
    GeneratedImage,
    GeneratorError,
    GeneratorUnavailable,
    ImageGenerator,
    ImageStore,
    QuotaExceeded,
    Row,
)
from app.domain.campaign_images import EXTENSIONS, MAX_BYTES, CheckedImage, check_image
from app.domain.errors import (
    Conflict,
    DomainError,
    Forbidden,
    InvalidInput,
    LimitExceeded,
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
IMAGE_MONTHLY_BUDGET_USD = 15
SIZES = frozenset({(1024, 1024), (1536, 1024), (1024, 1536)})


def _size(value: int) -> str:
    megabytes = value / (1024 * 1024)
    return f"{megabytes / 1024:.1f} GB".replace(".", ",") if megabytes >= 1024 else f"{megabytes:.0f} MB"


def quota_message(scope: str, usage: Row) -> str:
    if scope == "campaign_images":
        return f"A campanha já usa {usage['images']} de {usage['max_images']} imagens. Apague uma antes de enviar ou gerar outra."
    if scope == "campaign_bytes":
        return (f"Falta espaço na campanha: {_size(usage['bytes'])} de {_size(usage['max_bytes'])} em uso. "
                "Apague imagens antes de continuar.")
    return (f"Falta espaço na conta do dono da campanha: {_size(usage['account_bytes'])} de "
            f"{_size(usage['max_account_bytes'])} em uso, somando as campanhas. Apague imagens antes de continuar.")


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

    async def config(self, campaign_id: UUID, actor: Actor) -> Row:
        self._require_manager(actor)
        stored = self._store.is_configured()
        usage = {"budget_monthly_usd": IMAGE_MONTHLY_BUDGET_USD}
        if stored:
            usage["usage"] = await self._store.usage(str(campaign_id))
        try:
            settings = self._generator.settings()
        except GeneratorUnavailable:
            return {"upload": stored, "generation": False, **usage}
        return {"upload": stored, "generation": stored, "provider": settings.provider,
                "model": settings.model, "notice": settings.notice, **usage}

    async def upload(self, campaign_id: UUID, actor: Actor, data: bytes, declared: str | None, title: str, license_text: str) -> Row:
        self._require_manager(actor)
        self._require_storage()
        image = check_image(data, declared)
        fields = {"title": self._title(title), "license": license_text.strip(), "origin": "upload"}
        await self._purge(campaign_id)
        image_id = str(uuid4())
        await self._reserve_slot(campaign_id, image_id, len(image.data))
        return await self._save(campaign_id, actor, image_id, image, fields)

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
        # A vaga vem antes do dinheiro: sem espaço para o maior arquivo aceito, o provedor não é chamado.
        await self._purge(campaign_id)
        image_id = str(uuid4())
        await self._reserve_slot(campaign_id, image_id, MAX_BYTES)
        try:
            await self._reserve(campaign_id, actor, operation_id, settings.cost_micro)
            if await self._ledger.dispatch(operation_id) is not True:
                await self._ledger.cancel(operation_id)
                raise ServiceUnavailable("A reserva da geração não pôde ser confirmada.")
        except BaseException:
            await self._store.release(image_id)
            raise

        charged: bool | None = None
        spent: GeneratedImage | GeneratorError | None = None
        saving = False
        try:
            spent = generated = await self._generator.generate(prompt, order.width, order.height)
            charged = True
            try:
                image = check_image(generated.data)
            except DomainError as error:
                raise UnexpectedUpstreamResponse(f"O provedor não devolveu uma imagem aceita. {error.message}") from error
            saving = True
            row = await self._save(campaign_id, actor, image_id, image, {
                "title": title, "license": "", "origin": "generated", "provider": settings.provider,
                "model": settings.model, "prompt": prompt, "params": {"width": order.width, "height": order.height},
                "operation_id": operation_id,
            })
        except GeneratorError as error:
            charged, spent = error.charged, error
            if error.retry_after is not None:
                raise RateLimited(error.message, retry_after_seconds=error.retry_after) from error
            raise UnexpectedUpstreamResponse(error.message) from error
        finally:
            await asyncio.shield(self._close_operation(operation_id, settings.cost_micro, charged, spent))
            if not saving:
                await asyncio.shield(self._release(image_id))
        return row

    async def delete(self, campaign_id: UUID, actor: Actor, image_id: UUID) -> None:
        self._require_manager(actor)
        self._require_storage()
        row = await self._store.find(str(campaign_id), str(image_id))
        if not row:
            raise NotFound("Imagem não encontrada nesta campanha.")
        await self._store.delete(str(campaign_id), str(image_id), row["storage_path"])

    async def _save(self, campaign_id: UUID, actor: Actor, image_id: str, image: CheckedImage, fields: Row) -> Row:
        """Grava arquivo e registro numa vaga já reservada."""
        path = f"{campaign_id}/{image_id}.{EXTENSIONS[image.mime]}"
        try:
            await self._store.put(path, image.data, image.mime)
            return await self._store.insert({
                **fields, "id": image_id, "campaign_id": str(campaign_id), "storage_path": path, "mime": image.mime,
                "bytes": len(image.data), "width": image.width, "height": image.height,
                "sha256": hashlib.sha256(image.data).hexdigest(), "author_id": actor.id,
            })
        except BaseException:
            # Sem registro o arquivo ficaria sem dono e sem procedência. A vaga só é liberada depois
            # que o arquivo sai; se a remoção falhar, a limpeza a encontra.
            await asyncio.shield(self._discard(image_id, path))
            raise

    async def _discard(self, image_id: str, path: str) -> None:
        try:
            await self._store.remove_object(path)
            await self._store.release(image_id)
        except Exception:
            LOGGER.warning("campaign_image cleanup=pending")

    async def _release(self, image_id: str) -> None:
        try:
            await self._store.release(image_id)
        except Exception:
            LOGGER.warning("campaign_image release=pending")

    async def _purge(self, campaign_id: UUID) -> None:
        """Remove arquivos sem registro (campanha apagada, envio interrompido) antes de contar a cota."""
        try:
            for leftover in await self._store.leftovers(str(campaign_id)):
                stem = f"{leftover['campaign_id']}/{leftover['image_id']}"
                for extension in EXTENSIONS.values():
                    await self._store.remove_object(f"{stem}.{extension}")
                await self._store.release(leftover["image_id"])
        except Exception:
            LOGGER.warning("campaign_image purge=unavailable")

    async def _reserve_slot(self, campaign_id: UUID, image_id: str, size: int) -> None:
        try:
            await self._store.reserve(str(campaign_id), image_id, size)
        except QuotaExceeded as error:
            raise LimitExceeded(quota_message(error.scope, await self._store.usage(str(campaign_id)))) from error

    async def _reserve(self, campaign_id: UUID, actor: Actor, operation_id: str, cost_micro: int) -> None:
        reserve = await self._ledger.reserve(str(campaign_id), actor.id, operation_id, cost_micro, kind="image")
        if isinstance(reserve, dict) and reserve.get("admitted"):
            return
        reason = reserve.get("reason") if isinstance(reserve, dict) else None
        if reason == "duplicate":
            raise Conflict("Este pedido já foi enviado. Nenhuma nova chamada foi feita.")
        message = "Orçamento mensal de imagens ou limite de geração atingido. Aguarde antes de tentar de novo."
        if reason in BUSY_REASONS:
            raise RateLimited(message, retry_after_seconds="60")
        raise ServiceUnavailable(message)

    async def _close_operation(
        self, operation_id: str, reserve_micro: int, charged: bool | None, spent: GeneratedImage | GeneratorError | None,
    ) -> None:
        """Cobra o consumo informado pelo provedor; sem ele, a reserva inteira."""
        cost = 0
        if charged:
            cost = spent.cost_micro if spent and spent.cost_micro is not None else reserve_micro
        try:
            if charged is None:
                await self._ledger.mark_uncertain(operation_id)
            elif await self._ledger.settle(
                operation_id, cost, spent.input_tokens if spent else 0, spent.output_tokens if spent else 0,
            ) is not True:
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
