"""AI Provider 适配器工厂与解析函数。

根据 AIProvider.provider_type 选择对应适配器，
并提供对话级和全局的 provider 解析逻辑。
"""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_conversation import AIConversation
from app.models.ai_provider import AIProvider
from app.services.ai_providers.anthropic_provider import AnthropicProvider
from app.services.ai_providers.base import BaseAIProvider
from app.services.ai_providers.google_provider import GoogleProvider
from app.services.ai_providers.openai_provider import OpenAICompatibleProvider


class ProviderNotConfiguredError(Exception):
    """数据库中没有已启用的 AI Provider 时抛出。

    与 ValueError 区分，便于路由层映射为 503（服务未配置），
    而非 404（后者保留给"资源不存在"语义）。
    """


# provider_type → 适配器类映射
PROVIDER_MAP: dict[str, type[BaseAIProvider]] = {
    "openai": OpenAICompatibleProvider,
    "deepseek": OpenAICompatibleProvider,
    "ollama": OpenAICompatibleProvider,
    "openai_compatible": OpenAICompatibleProvider,
    "anthropic": AnthropicProvider,
    "google": GoogleProvider,
}


def create_provider(provider_orm: AIProvider) -> BaseAIProvider:
    """工厂函数：将 AIProvider ORM 实例转换为对应适配器。

    Args:
        provider_orm: 数据库中的 AIProvider 记录

    Returns:
        对应类型的 BaseAIProvider 子类实例

    Raises:
        ValueError: 不支持的 provider_type
    """
    cls = PROVIDER_MAP.get(provider_orm.provider_type)
    if cls is None:
        raise ValueError(f"不支持的 Provider 类型: {provider_orm.provider_type}")
    return cls(
        api_key=provider_orm.api_key,
        base_url=provider_orm.base_url,
        default_model=provider_orm.default_model,
        temperature=provider_orm.temperature,
        max_tokens=provider_orm.max_tokens,
        provider_type=provider_orm.provider_type,
        extra_config=provider_orm.extra_config or {},
        default_embedding_model=provider_orm.default_embedding_model,
    )


async def get_default_provider(db: AsyncSession, user_id: uuid.UUID) -> AIProvider:
    """获取当前用户第一个启用 Chat 的 provider。

    Raises:
        ProviderNotConfiguredError: 没有启用的 Chat provider
    """
    result = await db.execute(
        select(AIProvider)
        .where(
            AIProvider.is_chat_enabled == True,  # noqa: E712
            AIProvider.user_id == user_id,
        )
        .order_by(AIProvider.created_at)
        .limit(1)
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise ProviderNotConfiguredError("未配置 Chat 模型，请先在设置中启用一个 Provider 的 Chat 功能")
    return provider


async def get_provider_for_conversation(
    db: AsyncSession, conv: AIConversation
) -> BaseAIProvider:
    """解析对话应使用的 provider 适配器。

    优先使用对话关联的 provider_id，不可用时回退到首个已启用的 provider。
    """
    if conv.provider_id:
        result = await db.execute(
            select(AIProvider).where(
                AIProvider.id == conv.provider_id,
                AIProvider.user_id == conv.user_id,
            )
        )
        provider = result.scalar_one_or_none()
        if provider and provider.is_chat_enabled:
            return create_provider(provider)
    # 回退到默认 provider
    provider = await get_default_provider(db, conv.user_id)
    return create_provider(provider)


async def get_default_adapter(db: AsyncSession, user_id: uuid.UUID) -> BaseAIProvider:
    """获取默认 provider 的适配器实例，用于 AI action 函数。"""
    provider = await get_default_provider(db, user_id)
    return create_provider(provider)


async def get_embedding_adapter(db: AsyncSession, user_id: uuid.UUID) -> BaseAIProvider:
    """获取能生成 embedding 的适配器。

    遍历当前用户所有启用 Embedding 的 provider，跳过不支持的类型（如 Anthropic），
    优先选择配置了 default_embedding_model 的。找不到时抛出 ProviderNotConfiguredError。
    """
    result = await db.execute(
        select(AIProvider)
        .where(
            AIProvider.is_embedding_enabled == True,  # noqa: E712
            AIProvider.user_id == user_id,
        )
        .order_by(AIProvider.created_at)
    )
    providers = result.scalars().all()

    if not providers:
        raise ProviderNotConfiguredError("未配置 Embedding 模型，请先在设置中启用一个 Provider 的 Embedding 功能")

    # 优先选配置了 default_embedding_model 的
    for p in providers:
        if p.provider_type == "anthropic":
            continue
        if p.default_embedding_model:
            return create_provider(p)

    # 回退：第一个非 Anthropic 的
    for p in providers:
        if p.provider_type != "anthropic":
            return create_provider(p)

    raise ProviderNotConfiguredError("所有已启用的 Embedding Provider 均不支持")
