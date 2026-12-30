"""Tradução dos erros de domínio para respostas HTTP."""

from __future__ import annotations

import json
from collections.abc import Callable, Coroutine, Iterator
from contextlib import contextmanager
from typing import Any

from fastapi import HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute

from app.domain.errors import (
    Conflict,
    DomainError,
    Forbidden,
    InvalidInput,
    LimitExceeded,
    MalformedRequest,
    NotFound,
    RateLimited,
    ServiceUnavailable,
    Unauthenticated,
    UnexpectedUpstreamResponse,
)

HTTP_STATUS: dict[type[DomainError], int] = {
    MalformedRequest: 400,
    Unauthenticated: 401,
    Forbidden: 403,
    NotFound: 404,
    Conflict: 409,
    LimitExceeded: 413,
    InvalidInput: 422,
    RateLimited: 429,
    UnexpectedUpstreamResponse: 502,
    ServiceUnavailable: 503,
}


def http_status(error: DomainError) -> int:
    for error_type in type(error).__mro__:
        if error_type in HTTP_STATUS:
            return HTTP_STATUS[error_type]
    return 500


def to_http_exception(error: DomainError) -> HTTPException:
    headers = None
    if isinstance(error, RateLimited) and error.retry_after_seconds is not None:
        headers = {"Retry-After": error.retry_after_seconds}
    return HTTPException(status_code=http_status(error), detail=error.message, headers=headers)


@contextmanager
def domain_errors_as_http() -> Iterator[None]:
    """Para código legado que ainda fala em ``HTTPException``."""
    try:
        yield
    except DomainError as error:
        raise to_http_exception(error) from error


def _renderable(value: Any) -> bool:
    """Diz se o valor cabe no JSON estrito e em UTF-8, como a resposta exige."""
    try:
        json.dumps(jsonable_encoder(value), ensure_ascii=False, allow_nan=False).encode("utf-8")
    except (ValueError, TypeError, RecursionError):
        return False
    return True


def renderable_errors(errors: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Tira de cada erro de validação o que impediria a resposta 422.

    ``input`` e ``ctx`` repetem o que o cliente mandou, e NaN, Infinity ou um
    surrogate solto neles viravam 500. ``loc`` pode trazer o nome de um campo
    desconhecido, que passa pela mesma limpeza. Os demais erros saem intactos.
    """
    safe = []
    for error in errors:
        item = {key: value for key, value in error.items() if key not in ("input", "ctx") or _renderable(value)}
        item["loc"] = tuple(part if _renderable(part) else "?" for part in error.get("loc", ()))
        safe.append(item)
    return safe


class DomainErrorRoute(APIRoute):
    """Rota que converte erros de domínio em HTTP, mesmo quando o roteador é montado num app de teste.

    Ela também limpa os erros de validação que não caberiam na resposta.
    """

    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                with domain_errors_as_http():
                    return await handler(request)
            except RequestValidationError as error:
                # O formato do 422 continua a cargo do FastAPI.
                raise RequestValidationError(renderable_errors(error.errors())) from error

        return handle
