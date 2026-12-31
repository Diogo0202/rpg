"""Portas das imagens da campanha."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

from app.domain.errors import LimitExceeded

Row = dict[str, Any]


class GeneratorUnavailable(Exception):
    """A geração está desligada ou a configuração está incompleta."""


class GeneratorError(Exception):
    """Falha do provedor de imagens.

    ``charged`` diz o que o livro do orçamento deve fazer: ``False`` devolve a reserva (o pedido
    foi recusado ou não chegou), ``True`` cobra (o provedor respondeu, mesmo que mal) e ``None``
    mantém a reserva porque não se sabe se houve cobrança.
    """

    def __init__(
        self, message: str, *, charged: bool | None, retry_after: str | None = None,
        cost_micro: int | None = None, input_tokens: int = 0, output_tokens: int = 0,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.charged = charged
        self.retry_after = retry_after
        self.cost_micro = cost_micro
        self.input_tokens = input_tokens
        self.output_tokens = output_tokens


class QuotaExceeded(LimitExceeded):
    """Não há vaga. ``scope``: campaign_images, campaign_bytes ou account_bytes."""

    def __init__(self, scope: str) -> None:
        super().__init__("Cota de imagens atingida.")
        self.scope = scope


@dataclass(frozen=True)
class GeneratedImage:
    """A imagem e o consumo informado. ``cost_micro`` nulo cobra a reserva."""

    data: bytes
    cost_micro: int | None = None
    input_tokens: int = 0
    output_tokens: int = 0


class ImageSettings(Protocol):
    provider: str
    model: str
    cost_micro: int
    """Quanto reservar por imagem."""
    notice: str
    """Aviso da tela sobre para onde a descrição vai."""


class ImageGenerator(Protocol):
    def settings(self) -> ImageSettings:
        """Levanta ``GeneratorUnavailable`` quando a geração não está ligada."""

    async def generate(self, prompt: str, width: int, height: int) -> GeneratedImage: ...


class ImageStore(Protocol):
    def is_configured(self) -> bool: ...

    async def find_operation(self, campaign_id: str, operation_id: str) -> Row | None: ...

    async def find(self, campaign_id: str, image_id: str) -> Row | None: ...

    async def reserve(self, campaign_id: str, image_id: str, size: int) -> None:
        """Ocupa a vaga na cota ou levanta ``QuotaExceeded``."""

    async def release(self, image_id: str) -> None: ...

    async def leftovers(self, campaign_id: str) -> list[Row]: ...

    async def usage(self, campaign_id: str) -> Row: ...

    async def put(self, path: str, data: bytes, mime: str) -> None: ...

    async def insert(self, row: Row) -> Row: ...

    async def delete(self, campaign_id: str, image_id: str, path: str) -> None: ...

    async def remove_object(self, path: str) -> None: ...
