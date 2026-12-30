"""Armazenamento das imagens: bucket privado e tabela, gravados com a chave de serviço.

Só é chamado depois que a rota confirmou o narrador com o token do próprio usuário.
"""

from __future__ import annotations

import os

import httpx

from app.application.images.ports import Row
from app.domain.errors import Conflict, ServiceUnavailable

BUCKET = "campaign-images"
UNAVAILABLE = "Armazenamento de imagens indisponível."
TIMEOUT_SECONDS = 20


class SupabaseImageStore:
    def is_configured(self) -> bool:
        return bool(os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_SERVICE_ROLE_KEY"))

    async def _send(self, method: str, path: str, **kwargs) -> httpx.Response:
        base, key = os.getenv("SUPABASE_URL", "").rstrip("/"), os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
        if not base or not key:
            raise ServiceUnavailable(UNAVAILABLE)
        headers = {"apikey": key, "Authorization": f"Bearer {key}", **kwargs.pop("headers", {})}
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
                response = await client.request(method, f"{base}{path}", headers=headers, **kwargs)
        except httpx.HTTPError as error:
            raise ServiceUnavailable(UNAVAILABLE) from error
        if response.status_code == 409:
            raise Conflict("Esta imagem já foi gravada. Atualize a lista.")
        if response.status_code >= 400:
            raise ServiceUnavailable(UNAVAILABLE)
        return response

    async def _first(self, params: dict[str, str]) -> Row | None:
        rows = (await self._send("GET", "/rest/v1/campaign_images", params={**params, "limit": "1"})).json()
        return rows[0] if rows else None

    async def find_operation(self, campaign_id: str, operation_id: str) -> Row | None:
        return await self._first({"campaign_id": f"eq.{campaign_id}", "operation_id": f"eq.{operation_id}"})

    async def find(self, campaign_id: str, image_id: str) -> Row | None:
        return await self._first({"campaign_id": f"eq.{campaign_id}", "id": f"eq.{image_id}"})

    async def put(self, path: str, data: bytes, mime: str) -> None:
        await self._send("POST", f"/storage/v1/object/{BUCKET}/{path}", content=data, headers={"Content-Type": mime})

    async def insert(self, row: Row) -> Row:
        response = await self._send("POST", "/rest/v1/campaign_images", json=row, headers={"Prefer": "return=representation"})
        return response.json()[0]

    async def delete(self, campaign_id: str, image_id: str, path: str) -> None:
        # O arquivo sai primeiro: se a remoção falhar, o registro continua e a exclusão pode ser repetida.
        await self.remove_object(path)
        await self._send("DELETE", "/rest/v1/campaign_images", params={"id": f"eq.{image_id}", "campaign_id": f"eq.{campaign_id}"})

    async def remove_object(self, path: str) -> None:
        await self._send("DELETE", f"/storage/v1/object/{BUCKET}", json={"prefixes": [path]})
