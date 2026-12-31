"""Rotas das imagens da campanha. O arquivo chega como corpo bruto, sem multipart."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StrictInt, StrictStr

from app.adapters.inbound.http.ai_assistance import ai_private_store, campaign_actor
from app.adapters.inbound.http.errors import DomainErrorRoute
from app.adapters.outbound.images.provider import ConfiguredImageGenerator
from app.adapters.outbound.supabase.image_store import SupabaseImageStore
from app.application.ai.ports import Actor, AiPrivateStore
from app.application.images.ports import ImageGenerator, ImageStore
from app.application.images.service import GenerateOrder, ImageService

router = APIRouter(prefix="/api/v1/campaigns/{campaign_id}/images", tags=["campaign-images"], route_class=DomainErrorRoute)


def image_store() -> ImageStore:
    return SupabaseImageStore()


def image_generator() -> ImageGenerator:
    return ConfiguredImageGenerator()


def image_service(
    store: ImageStore = Depends(image_store), generator: ImageGenerator = Depends(image_generator),
    ledger: AiPrivateStore = Depends(ai_private_store),
) -> ImageService:
    return ImageService(store, generator, ledger)


Service = Depends(image_service)
CurrentActor = Depends(campaign_actor)


class Generation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: StrictStr = Field(min_length=3, max_length=2000)
    title: StrictStr = Field(min_length=1, max_length=120)
    width: StrictInt = 1024
    height: StrictInt = 1024
    idempotency_key: UUID


@router.get("/config")
async def images_config(campaign_id: UUID, actor: Actor = CurrentActor, service: ImageService = Service) -> dict[str, Any]:
    return await service.config(campaign_id, actor)


@router.post("", status_code=201)
async def upload_image(
    campaign_id: UUID, request: Request, title: str = Query(max_length=120), license: str = Query(default="", max_length=200),
    actor: Actor = CurrentActor, service: ImageService = Service,
) -> dict[str, Any]:
    declared = request.headers.get("content-type", "").split(";")[0].strip().lower()
    return await service.upload(campaign_id, actor, await request.body(), declared, title, license)


@router.post("/generate", status_code=201)
async def generate_image(
    campaign_id: UUID, payload: Generation, actor: Actor = CurrentActor, service: ImageService = Service,
) -> dict[str, Any]:
    order = GenerateOrder(payload.prompt, payload.title, payload.width, payload.height, payload.idempotency_key)
    return await service.generate(campaign_id, actor, order)


@router.delete("/{image_id}", status_code=204)
async def delete_image(campaign_id: UUID, image_id: UUID, actor: Actor = CurrentActor, service: ImageService = Service) -> None:
    await service.delete(campaign_id, actor, image_id)
