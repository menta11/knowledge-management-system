import uuid

from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.document import Document, DocumentView
from app.schemas.document import DocumentResponse


async def fulltext_search(
    db: AsyncSession,
    user_id: uuid.UUID,
    query_text: str,
    page: int = 1,
    page_size: int = 20,
    content_type: str | None = None,
) -> tuple[list[Document], int]:
    from app.models.collaboration import DocumentShare

    shared_subq = (
        select(DocumentShare.document_id)
        .where(
            DocumentShare.shared_with == user_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )

    ts_query = func.plainto_tsquery("english", query_text)
    query = select(Document).where(
        or_(
            Document.owner_id == user_id,
            Document.is_public == True,  # noqa: E712
            Document.id.in_(shared_subq),
        ),
        func.to_tsvector("english", Document.title + " " + func.coalesce(Document.content, "")).op("@@")(ts_query),
    )
    if content_type:
        query = query.where(Document.content_type == content_type)
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    query = query.offset((page - 1) * page_size).limit(page_size)
    query = query.options(joinedload(Document.tags))
    result = await db.execute(query)
    return result.unique().scalars().all(), total


async def semantic_search(
    db: AsyncSession,
    user_id: uuid.UUID,
    query_text: str,
    top_k: int = 10,
) -> list[Document]:
    """语义搜索：将查询文本转为向量，按余弦距离排序返回最相关文档。

    无 AI Provider 或 embedding 生成失败时返回空列表。
    """
    from app.services.ai_providers import ProviderNotConfiguredError, get_embedding_adapter

    try:
        adapter = await get_embedding_adapter(db, user_id)
    except ProviderNotConfiguredError:
        return []

    try:
        query_embedding = await adapter.generate_embedding(query_text)
    except Exception:
        return []

    if not query_embedding:
        return []

    stmt = (
        select(Document)
        .options(joinedload(Document.tags))
        .where(
            Document.owner_id == user_id,
            Document.embedding.isnot(None),
        )
        .order_by(Document.embedding.cosine_distance(query_embedding))
        .limit(top_k)
    )
    result = await db.execute(stmt)
    return list(result.unique().scalars().all())


async def get_suggestions(
    db: AsyncSession,
    user_id: uuid.UUID,
    query_text: str,
    limit: int = 10,
) -> list[str]:
    from app.models.collaboration import DocumentShare

    shared_subq = (
        select(DocumentShare.document_id)
        .where(
            DocumentShare.shared_with == user_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )

    result = await db.execute(
        select(Document.title)
        .where(
            or_(
                Document.owner_id == user_id,
                Document.is_public == True,  # noqa: E712
                Document.id.in_(shared_subq),
            ),
            Document.title.ilike(f"%{query_text}%"),
        )
        .order_by(Document.updated_at.desc())
        .limit(limit)
    )
    return [row[0] for row in result.all()]


async def get_recent(
    db: AsyncSession,
    user_id: uuid.UUID,
    limit: int = 20,
) -> list[Document]:
    from app.models.collaboration import DocumentShare

    # 可访问文档：自己的 + 通过分享获得且未过期的
    shared_subq = (
        select(DocumentShare.document_id)
        .where(
            DocumentShare.shared_with == user_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )

    result = await db.execute(
        select(Document, DocumentView.viewed_at)
        .options(joinedload(Document.tags))
        .join(DocumentView, DocumentView.document_id == Document.id)
        .where(
            DocumentView.user_id == user_id,
            or_(
                Document.owner_id == user_id,
                Document.is_public == True,  # noqa: E712
                Document.id.in_(shared_subq),
            ),
        )
        .order_by(DocumentView.viewed_at.desc())
        .limit(limit)
    )
    rows = result.unique().all()
    docs = []
    for doc, viewed_at in rows:
        doc.viewed_at = viewed_at
        docs.append(doc)
    return docs
