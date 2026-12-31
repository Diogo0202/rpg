"""Chamada paga a um provedor de imagens: o que cada falha faz com a reserva.

O endereço vem da configuração do servidor. Redirecionamentos não são seguidos e a resposta tem
tamanho máximo. A chave vai só no cabeçalho e nunca aparece em log ou erro.
"""

from __future__ import annotations

import asyncio
import logging

import httpx

from app.application.images.ports import GeneratorError

LOGGER = logging.getLogger("app.images")
REJECTED_STATUSES = frozenset({400, 401, 403, 404, 422})


async def paid_post(url: str, headers: dict[str, str], payload: dict, *, timeout: float, limit: int) -> tuple[str, bytes]:
    """Devolve ``(content-type, corpo)`` de uma resposta 2xx ou levanta ``GeneratorError``."""
    try:
        async with asyncio.timeout(timeout):
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
                async with client.stream("POST", url, headers=headers, json=payload) as response:
                    status = response.status_code
                    if status == 429:
                        retry = response.headers.get("Retry-After", "")
                        raise GeneratorError("O provedor pediu para aguardar antes de gerar de novo.", charged=False,
                                             retry_after=retry if retry.isdigit() else "60")
                    if status in REJECTED_STATUSES:
                        raise GeneratorError(f"O provedor recusou o pedido ({status}).", charged=False)
                    if status >= 300:
                        raise GeneratorError(f"O provedor falhou ({status}).", charged=None)
                    chunks, total = [], 0
                    async for chunk in response.aiter_bytes():
                        total += len(chunk)
                        if total > limit:
                            raise GeneratorError("A imagem devolvida pelo provedor é grande demais.", charged=True)
                        chunks.append(chunk)
                    return response.headers.get("content-type", ""), b"".join(chunks)
    except GeneratorError as error:
        LOGGER.warning("image_generation status=failed charged=%s", error.charged)
        raise
    except httpx.ConnectError as error:
        raise GeneratorError("Não foi possível falar com o provedor.", charged=False) from error
    except (TimeoutError, httpx.TimeoutException) as error:
        raise GeneratorError("O provedor não respondeu a tempo.", charged=None) from error
    except httpx.HTTPError as error:
        raise GeneratorError("A comunicação com o provedor falhou.", charged=None) from error
