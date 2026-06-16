import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.ai_provider import AIProvider
from app.models.user import User
from app.schemas.settings import (
    ProviderCreate,
    ProviderResponse,
    ProviderUpdate,
    TestConnectionResult,
)
from app.services import settings_service

router = APIRouter(prefix="/settings", tags=["settings"])


def _to_provider_response(data: dict) -> ProviderResponse:
    return ProviderResponse(**data)


@router.get("/ai/providers", response_model=list[ProviderResponse])
async def list_providers(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    providers = await settings_service.list_providers(db, current_user.id)
    return [_to_provider_response(p) for p in providers]


@router.post("/ai/providers", response_model=ProviderResponse, status_code=status.HTTP_201_CREATED)
async def create_provider(
    data: ProviderCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await settings_service.create_provider(db, current_user.id, data.model_dump(exclude_unset=True))
    return _to_provider_response(result)


@router.put("/ai/providers/{provider_id}", response_model=ProviderResponse)
async def update_provider(
    provider_id: uuid.UUID,
    data: ProviderUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")
    updated = await settings_service.update_provider(db, provider, data.model_dump(exclude_unset=True))
    return _to_provider_response(updated)


@router.delete("/ai/providers/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")
    await settings_service.delete_provider(db, provider)


@router.post("/ai/providers/{provider_id}/test", response_model=TestConnectionResult)
async def test_connection(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Provider not found")
    try:
        data = await settings_service.test_connection(db, provider_id)
    except Exception as e:
        data = {"success": False, "message": str(e), "latency_ms": None, "models_count": None}
    return TestConnectionResult(**data)


@router.get("/ai/providers/{provider_id}/models")
async def fetch_models(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Provider not found")
    try:
        return await settings_service.fetch_models(db, provider_id)
    except Exception:
        return []
