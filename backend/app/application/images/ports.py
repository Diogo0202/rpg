"""Portas das imagens da campanha."""

from __future__ import annotations

from typing import Any, Protocol

Row = dict[str, Any]


class GeneratorUnavailable(Exception):
    """A geração está desligada ou a configuração está incompleta."""


class GeneratorError(Exception):
    """Falha do provedor de imagens.

    ``charged`` diz o que o livro do orçamento deve fazer: ``False`` devolve a reserva (o pedido
    foi recusado ou não chegou), ``True`` cobra (o provedor respondeu, mesmo que mal) e ``None``
    mantém a reserva porque não se sabe se houve cobrança.
    """

    def __init__(self, message: str, *, charged: bool | None, retry_after: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.charged = charged
        self.retry_after = retry_after


class ImageSettings(Protocol):
    provider: str
    model: str
    cost_micro: int


class ImageGenerator(Protocol):
    def settings(self) -> ImageSettings:
        """Levanta ``GeneratorUnavailable`` quando a geração não está ligada."""

    async def generate(self, prompt: str, width: int, height: int) -> bytes: ...


class ImageStore(Protocol):
    def is_configured(self) -> bool: ...

    async def find_operation(self, campaign_id: str, operation_id: str) -> Row | None: ...

    async def find(self, campaign_id: str, image_id: str) -> Row | None: ...

    async def put(self, path: str, data: bytes, mime: str) -> None: ...

    async def insert(self, row: Row) -> Row: ...

    async def delete(self, campaign_id: str, image_id: str, path: str) -> None: ...

    async def remove_object(self, path: str) -> None: ...
