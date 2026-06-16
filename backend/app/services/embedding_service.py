"""文档 Embedding 生成服务。

负责将文档内容转换为向量并存储到 documents.embedding 列。
最佳努力模式：失败不阻塞文档保存/更新。
"""
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document
from app.services.ai_providers import ProviderNotConfiguredError, get_embedding_adapter

logger = logging.getLogger(__name__)

MAX_EMBEDDING_CHARS = 8000


def _extract_text(doc: Document) -> str:
    parts = [doc.title]
    if doc.content:
        parts.append(doc.content)
    return " ".join(parts)[:MAX_EMBEDDING_CHARS]


async def generate_document_embedding(
    db: AsyncSession,
    doc: Document,
) -> list[float] | None:
    """为单篇文档生成并储存 embedding。

    不会 commit —— 调用者负责提交事务。
    返回 embedding 列表，失败时返回 None。
    """
    text = _extract_text(doc)
    if not text.strip():
        return None

    try:
        adapter = await get_embedding_adapter(db, doc.owner_id)
        embedding = await adapter.generate_embedding(text)
        if not embedding:
            logger.warning("Provider 返回空 embedding: doc=%s", doc.id)
            return None
        doc.embedding = embedding
        return embedding
    except ProviderNotConfiguredError:
        logger.info("无 AI Provider，跳过 embedding: doc=%s", doc.id)
        return None
    except Exception as e:
        logger.error("Embedding 生成失败 doc=%s: %s", doc.id, e)
        return None
