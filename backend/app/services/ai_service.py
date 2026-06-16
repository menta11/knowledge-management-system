import json
import re
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_conversation import AIConversation, AIMessage
from app.models.ai_provider import AIProviderModel
from app.models.document import Document, DocumentTag
from app.models.tag import Tag


# ---------------------------------------------------------------------------
# 辅助函数
# ---------------------------------------------------------------------------


async def _get_document(db: AsyncSession, doc_id: uuid.UUID) -> Document:
    """加载文档，不存在时抛 ValueError（内部使用，不检查所有权）。"""
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise ValueError("文档不存在")
    return doc


async def _get_owned_document(db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID) -> Document:
    """加载文档并验证所有权，不存在或无权限时抛 ValueError。"""
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.owner_id == user_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        raise ValueError("文档不存在")
    return doc


def _extract_tags_from_text(text: str) -> list[str]:
    """当 LLM 未返回合法 JSON 时的正则 fallback 解析。"""
    tags = re.findall(r'["\']?([A-Z一-鿿][\w\s&\-一-鿿]{1,30})["\']?', text)
    return tags[:7]


# 所有主流模型（GPT-5.5 / Claude Sonnet 6 / DeepSeek V4 / Gemini 3.5 Flash）
# 上下文窗口均已达到 1M tokens，对应约 1M 字符的输入上限。
MAX_CONTEXT_CHARS = 1_000_000


# ---------------------------------------------------------------------------
# 对话管理（非占位符，保留原实现）
# ---------------------------------------------------------------------------


async def list_conversations(db: AsyncSession, user_id: uuid.UUID) -> list[AIConversation]:
    result = await db.execute(
        select(AIConversation).where(AIConversation.user_id == user_id).order_by(AIConversation.created_at.desc())
    )
    return result.scalars().all()


async def create_conversation(db: AsyncSession, user_id: uuid.UUID, data: dict) -> AIConversation:
    conv = AIConversation(user_id=user_id, **data)
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return conv


async def delete_conversation(db: AsyncSession, conv_id: uuid.UUID) -> None:
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if conv:
        # 先删除关联的消息，再删除对话
        from sqlalchemy import delete
        await db.execute(delete(AIMessage).where(AIMessage.conversation_id == conv_id))
        await db.delete(conv)
        await db.commit()


async def get_messages(db: AsyncSession, conv_id: uuid.UUID) -> list[AIMessage]:
    result = await db.execute(
        select(AIMessage).where(AIMessage.conversation_id == conv_id).order_by(AIMessage.created_at)
    )
    return result.scalars().all()


async def save_messages(
    db: AsyncSession, conv_id: uuid.UUID, messages: list[dict],
) -> list[AIMessage]:
    """批量保存消息到对话（不调用 AI），用于快捷操作的持久化。

    messages: [{"role": "user", "content": "..."}, {"role": "assistant", "content": "..."}]
    """
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if not conv:
        raise ValueError("对话不存在")

    saved: list[AIMessage] = []
    for msg_data in messages:
        msg = AIMessage(
            conversation_id=conv_id,
            role=msg_data["role"],
            content=msg_data["content"],
        )
        db.add(msg)
        saved.append(msg)

    # 首条消息时自动设置对话标题
    if not conv.title and saved:
        first_content = saved[0].content or ""
        conv.title = first_content[:100]

    await db.commit()
    for m in saved:
        await db.refresh(m)
    return saved


# ---------------------------------------------------------------------------
# AI 对话
# ---------------------------------------------------------------------------


async def send_message(
    db: AsyncSession, conv_id: uuid.UUID, content: str,
    user_id: uuid.UUID,
    document_id: uuid.UUID | None = None,
) -> AIMessage:
    """发送消息并获取 AI 回复。

    1. 保存用户消息
    2. 加载最近 20 条消息作为上下文
    3. 可选：注入引用的文档内容到 system prompt
    4. 通过 Provider 适配器调用 LLM
    5. 保存 AI 回复并返回
    """
    # 加载对话
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if not conv:
        raise ValueError("对话不存在")

    # 保存用户消息
    user_msg = AIMessage(
        conversation_id=conv_id,
        role="user",
        content=content,
    )
    db.add(user_msg)
    await db.flush()  # 确保 user_msg 排序正确

    # 加载最近 200 条消息作为上下文窗口（1M 上下文足够容纳）
    history_result = await db.execute(
        select(AIMessage)
        .where(AIMessage.conversation_id == conv_id)
        .order_by(AIMessage.created_at.desc())
        .limit(200)
    )
    history = list(reversed(history_result.scalars().all()))

    # 构建消息列表：system prompt（可含引用文档）+ 历史消息
    messages: list[dict] = []
    system_parts: list[str] = ["你是一个知识管理助手。"]
    if document_id:
        doc = await _get_owned_document(db, document_id, user_id)
        doc_text = (doc.content or "")[:MAX_CONTEXT_CHARS]
        system_parts.append(
            f"以下是用户引用的文档「{doc.title}」的内容，请基于这些内容回答用户的问题。"
            f"如果文档中没有相关信息，请如实说明。\n\n---\n{doc_text}\n---"
        )
    messages.append({"role": "system", "content": "\n\n".join(system_parts)})
    messages.extend({"role": m.role, "content": m.content} for m in history)

    # 解析 provider
    from app.services.ai_providers import get_provider_for_conversation

    adapter = await get_provider_for_conversation(db, conv)

    # 调用 AI
    kwargs = {}
    if conv.model_name:
        kwargs["model"] = conv.model_name
    ai_text, tokens_used = await adapter.chat(messages, **kwargs)

    # 保存 AI 回复
    assistant_msg = AIMessage(
        conversation_id=conv_id,
        role="assistant",
        content=ai_text,
        tokens_used=tokens_used,
    )
    db.add(assistant_msg)

    # 首条消息时自动设置对话标题
    if not conv.title and len(history) <= 1:
        conv.title = content[:100]

    await db.commit()
    await db.refresh(assistant_msg)
    return assistant_msg


# ---------------------------------------------------------------------------
# AI 操作
# ---------------------------------------------------------------------------


async def summarize_document(db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID) -> dict:
    """总结文档内容并回填 summary 字段。"""
    doc = await _get_owned_document(db, doc_id, user_id)
    if not doc.content:
        return {"summary": "文档没有可供总结的内容。"}

    from app.services.ai_providers import get_default_adapter

    adapter = await get_default_adapter(db, user_id)

    messages = [
        {
            "role": "system",
            "content": (
                "���是一个知识管理助手。请对以下文档内容进行简洁、结构化的总结。"
                "使用要点列表列出关键内容。"
            ),
        },
        {
            "role": "user",
            "content": f"标题: {doc.title}\n\n内容:\n{doc.content[:MAX_CONTEXT_CHARS]}",
        },
    ]

    summary, _ = await adapter.chat(messages)

    # 将摘要回写到文档
    doc.summary = summary
    await db.commit()

    return {"summary": summary}


async def generate_tags(db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID) -> dict:
    """基于文档内容自动生成标签，并自动创建不存在的标签。"""
    doc = await _get_owned_document(db, doc_id, user_id)
    if not doc.content:
        return {"tags": []}

    from app.services.ai_providers import get_default_adapter

    adapter = await get_default_adapter(db, user_id)

    # 加载当前用户的已有标签名列表，帮助 LLM 复用
    existing_tags_result = await db.execute(
        select(Tag).where(Tag.owner_id == user_id)
    )
    existing_tags = existing_tags_result.scalars().all()
    existing_names = [t.name for t in existing_tags]

    messages = [
        {
            "role": "system",
            "content": (
                "你是一个知识管理助手。请为以下文档生成最贴切的标签。"
                "只返回一个 JSON 数组，不要包含其他文字。"
                '示例: ["Python", "Web 开发"]\n'
                "每个标签 1-3 个词，生成 2-3 个标签。\n"
                "优先从已有标签中选择最匹配的；只有在没有合适标签时才创建新标签。\n"
                f"已有的标签: {existing_names}"
            ),
        },
        {
            "role": "user",
            "content": f"标题: {doc.title}\n\n内容:\n{doc.content[:MAX_CONTEXT_CHARS]}",
        },
    ]

    response_text, _ = await adapter.chat(messages)

    # 解析 LLM 返回的标签
    try:
        tag_names = json.loads(response_text.strip())
        if not isinstance(tag_names, list):
            tag_names = _extract_tags_from_text(response_text)
    except json.JSONDecodeError:
        tag_names = _extract_tags_from_text(response_text)

    # 确保标签存在于 DB 并关联到文档
    resolved_tags = []
    for name in tag_names:
        name = str(name).strip().strip('"').strip("'")
        if not name:
            continue

        # 查找或创建标签（限定当前用户）
        existing = await db.execute(
            select(Tag).where(Tag.name == name, Tag.owner_id == user_id)
        )
        tag = existing.scalar_one_or_none()
        if not tag:
            tag = Tag(name=name, owner_id=user_id, usage_count=0)
            db.add(tag)
            await db.flush()

        tag.usage_count = (tag.usage_count or 0) + 1

        # 关联到文档（去重）
        existing_link = await db.execute(
            select(DocumentTag).where(
                DocumentTag.document_id == doc_id,
                DocumentTag.tag_id == tag.id,
            )
        )
        if not existing_link.scalar_one_or_none():
            db.add(DocumentTag(document_id=doc_id, tag_id=tag.id))

        resolved_tags.append(name)

    await db.commit()
    return {"tags": resolved_tags}


async def compare_documents(db: AsyncSession, doc_id_a: uuid.UUID, doc_id_b: uuid.UUID, user_id: uuid.UUID) -> dict:
    """对比两篇文档内容。"""
    doc_a = await _get_owned_document(db, doc_id_a, user_id)
    doc_b = await _get_owned_document(db, doc_id_b, user_id)

    from app.services.ai_providers import get_default_adapter

    adapter = await get_default_adapter(db, user_id)

    messages = [
        {
            "role": "system",
            "content": (
                "你是一个知识管理助手。请对比以下两篇文档。"
                "从关键相同点、关键差异、互补性三个维度进行结构化分析，"
                "最后给出简要总结。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"=== 文档 A: {doc_a.title} ===\n{doc_a.content[:MAX_CONTEXT_CHARS]}\n\n"
                f"=== 文档 B: {doc_b.title} ===\n{doc_b.content[:MAX_CONTEXT_CHARS]}"
            ),
        },
    ]

    comparison, _ = await adapter.chat(messages)
    return {"comparison": comparison}


async def find_related(db: AsyncSession, doc_id: uuid.UUID, user_id: uuid.UUID) -> dict:
    """基于 LLM 分析推荐关联文档（简单版，无需 embedding）。"""
    doc = await _get_owned_document(db, doc_id, user_id)

    # 查询同用户的其他文档
    result = await db.execute(
        select(Document).where(
            Document.owner_id == doc.owner_id,
            Document.id != doc_id,
        ).limit(50)
    )
    other_docs = result.scalars().all()

    if not other_docs:
        return {"related": []}

    from app.services.ai_providers import get_default_adapter

    adapter = await get_default_adapter(db, user_id)

    # 构建其他文档的摘要目录
    catalog = "\n".join(
        f"[{d.id}] 标题: {d.title} | 摘要: {(d.summary or '')[:MAX_CONTEXT_CHARS]}"
        for d in other_docs
    )

    messages = [
        {
            "role": "system",
            "content": (
                "你是一个知识管理助手。给定一篇源文档和其他文档列表，"
                "请找出与源文档最相关的文档。"
                "返回一个 JSON 数组，每个元素包含: "
                'document_id（方括号中的 ID）、relevance（high/medium/low）、'
                "reason（简要说明关联原因）。"
                "最多推荐 5 篇。"
                '示例: [{"document_id": "...", "relevance": "high", "reason": "..."}]'
            ),
        },
        {
            "role": "user",
            "content": (
                f"=== 源文档 ===\n标题: {doc.title}\n内容: {(doc.content or '')[:MAX_CONTEXT_CHARS]}\n\n"
                f"=== 其他文档 ===\n{catalog}"
            ),
        },
    ]

    response_text, _ = await adapter.chat(messages)

    try:
        related = json.loads(response_text.strip())
        if not isinstance(related, list):
            related = []
    except json.JSONDecodeError:
        related = []

    return {"related": related}


async def ask_about_document(db: AsyncSession, doc_id: uuid.UUID, question: str, user_id: uuid.UUID) -> dict:
    """基于文档内容回答用户问题（无状态问答，不写入对话历史）。"""
    doc = await _get_owned_document(db, doc_id, user_id)

    from app.services.ai_providers import get_default_adapter

    adapter = await get_default_adapter(db, user_id)

    context = (doc.content or "")[:MAX_CONTEXT_CHARS]
    messages = [
        {
            "role": "system",
            "content": (
                "你是一个知识管理助手。请基于以下文档内容回答用户的问题。"
                "如果文档中没有相关信息，请如实说明，不要编造。"
            ),
        },
        {
            "role": "user",
            "content": f"标题: {doc.title}\n\n内容:\n{context}\n\n问题: {question}",
        },
    ]

    answer, _ = await adapter.chat(messages)
    return {"answer": answer}


# ---------------------------------------------------------------------------
# 模型列表
# ---------------------------------------------------------------------------


async def get_available_models(db: AsyncSession) -> list[dict]:
    result = await db.execute(select(AIProviderModel))
    models = result.scalars().all()
    return [
        {
            "id": str(m.id),
            "provider_id": str(m.provider_id),
            "model_id": m.model_id,
            "display_name": m.display_name,
            "model_type": m.model_type,
            "is_available": m.is_available,
        }
        for m in models
    ]
