import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_provider import AIProvider, AIProviderModel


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
        "is_chat_enabled": provider.is_chat_enabled,
        "is_embedding_enabled": provider.is_embedding_enabled,
        "default_model": provider.default_model,
        "default_embedding_model": provider.default_embedding_model,
        "temperature": provider.temperature,
        "max_tokens": provider.max_tokens,
        "created_at": provider.created_at,
    }


async def list_providers(db: AsyncSession, user_id: uuid.UUID) -> list[dict]:
    result = await db.execute(
        select(AIProvider).where(AIProvider.user_id == user_id)
    )
    providers = result.scalars().all()
    return [_provider_to_response(p) for p in providers]


async def create_provider(db: AsyncSession, user_id: uuid.UUID, data: dict) -> dict:
    provider = AIProvider(user_id=user_id, **data)
    db.add(provider)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)


async def update_provider(db: AsyncSession, provider: AIProvider, data: dict) -> dict:
    # 互斥分离：Chat 和 Embedding 各自独立的唯一启用
    if data.get("is_chat_enabled") is True:
        result = await db.execute(
            select(AIProvider).where(
                AIProvider.is_chat_enabled == True,   # noqa: E712
                AIProvider.user_id == provider.user_id,
                AIProvider.id != provider.id,
            )
        )
        for other in result.scalars().all():
            other.is_chat_enabled = False

    if data.get("is_embedding_enabled") is True:
        result = await db.execute(
            select(AIProvider).where(
                AIProvider.is_embedding_enabled == True,   # noqa: E712
                AIProvider.user_id == provider.user_id,
                AIProvider.id != provider.id,
            )
        )
        for other in result.scalars().all():
            other.is_embedding_enabled = False

    for key, value in data.items():
        if value is not None:
            setattr(provider, key, value)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)


async def delete_provider(db: AsyncSession, provider: AIProvider) -> None:
    await db.delete(provider)
    await db.commit()


async def test_connection(db: AsyncSession, provider_id: uuid.UUID) -> dict:
    """测试 AI Provider 连接是否可用。"""
    from app.services.ai_providers import create_provider

    # 加载 provider
    result = await db.execute(select(AIProvider).where(AIProvider.id == provider_id))
    provider = result.scalar_one_or_none()
    if not provider:
        return {
            "success": False,
            "message": "Provider 不存在",
            "latency_ms": None,
            "models_count": None,
        }

    try:
        adapter = create_provider(provider)
        success, message, latency_ms, models_count = await adapter.test_connection()
    except Exception as e:
        return {
            "success": False,
            "message": f"Provider 初始化失败: {e}",
            "latency_ms": None,
            "models_count": None,
        }

    return {
        "success": success,
        "message": message,
        "latency_ms": round(latency_ms, 1),
        "models_count": models_count,
    }


async def fetch_models(db: AsyncSession, provider_id: uuid.UUID) -> list[dict]:
    """获取 Provider 的可用模型列表并同步到数据库。"""
    from app.services.ai_providers import create_provider

    # 加载 provider
    result = await db.execute(select(AIProvider).where(AIProvider.id == provider_id))
    provider = result.scalar_one_or_none()
    if not provider:
        return []

    try:
        adapter = create_provider(provider)
        models = await adapter.fetch_models()
    except Exception:
        return []

    # Upsert 到 ai_provider_models 表
    for m in models:
        existing = await db.execute(
            select(AIProviderModel).where(
                AIProviderModel.provider_id == provider_id,
                AIProviderModel.model_id == m["model_id"],
            )
        )
        model_orm = existing.scalar_one_or_none()
        if model_orm:
            model_orm.display_name = m.get("display_name", m["model_id"])
            model_orm.model_type = m.get("model_type", "chat")
            model_orm.is_available = True
        else:
            db.add(AIProviderModel(
                provider_id=provider_id,
                user_id=provider.user_id,
                model_id=m["model_id"],
                display_name=m.get("display_name", m["model_id"]),
                model_type=m.get("model_type", "chat"),
                is_available=True,
            ))

    await db.commit()
    return models
