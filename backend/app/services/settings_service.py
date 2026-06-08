import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_provider import AIProvider


def _mask_api_key(api_key: str | None) -> str | None:
    if not api_key:
        return None
    if len(api_key) <= 4:
        return "****"
    return "****" + api_key[-4:]


def _provider_to_response(provider: AIProvider) -> dict:
    return {
        "id": provider.id,
        "name": provider.name,
        "provider_type": provider.provider_type,
        "api_key_masked": _mask_api_key(provider.api_key),
        "base_url": provider.base_url,
        "is_enabled": provider.is_enabled,
        "default_model": provider.default_model,
        "temperature": provider.temperature,
        "max_tokens": provider.max_tokens,
        "created_at": provider.created_at,
    }


async def list_providers(db: AsyncSession) -> list[dict]:
    result = await db.execute(select(AIProvider))
    providers = result.scalars().all()
    return [_provider_to_response(p) for p in providers]


async def create_provider(db: AsyncSession, data: dict) -> dict:
    provider = AIProvider(**data)
    db.add(provider)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)


async def update_provider(db: AsyncSession, provider: AIProvider, data: dict) -> dict:
    for key, value in data.items():
        if value is not None:
            setattr(provider, key, value)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)


async def delete_provider(db: AsyncSession, provider: AIProvider) -> None:
    await db.delete(provider)
    await db.commit()


# TODO: integrate with actual AI provider connection testing
async def test_connection(db: AsyncSession, provider_id: uuid.UUID) -> dict:
    return {
        "success": False,
        "message": "Connection testing requires running provider",
        "latency_ms": None,
        "models_count": None,
    }


# TODO: integrate with actual AI provider to fetch models
async def fetch_models(db: AsyncSession, provider_id: uuid.UUID) -> list[dict]:
    return []
