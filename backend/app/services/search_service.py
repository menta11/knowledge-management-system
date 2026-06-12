import uuid

from sqlalchemy import func, select, text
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
    ts_query = func.plainto_tsquery("english", query_text)
    query = select(Document).where(
        Document.owner_id == user_id,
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


# TODO: integrate with actual AI provider for embedding generation
async def semantic_search(
    db: AsyncSession,
    user_id: uuid.UUID,
    query_text: str,
    top_k: int = 10,
) -> list[Document]:
    # Placeholder: requires embedding generation from an AI provider
    # When a provider is configured, generate embedding for query_text and use:
    # query = select(Document).where(Document.owner_id == user_id).order_by(
    #     Document.embedding.cosine_distance(query_embedding)
    # ).limit(top_k)
    return []


async def get_suggestions(
    db: AsyncSession,
    user_id: uuid.UUID,
    query_text: str,
    limit: int = 10,
) -> list[str]:
    result = await db.execute(
        select(Document.title)
        .where(Document.owner_id == user_id, Document.title.ilike(f"%{query_text}%"))
        .order_by(Document.updated_at.desc())
        .limit(limit)
    )
    return [row[0] for row in result.all()]


async def get_recent(
    db: AsyncSession,
    user_id: uuid.UUID,
    limit: int = 20,
) -> list[Document]:
    result = await db.execute(
        select(Document, DocumentView.viewed_at)
        .options(joinedload(Document.tags))
        .join(DocumentView, DocumentView.document_id == Document.id)
        .where(DocumentView.user_id == user_id)
        .order_by(DocumentView.viewed_at.desc())
        .limit(limit)
    )
    rows = result.unique().all()
    docs = []
    for doc, viewed_at in rows:
        doc.viewed_at = viewed_at
        docs.append(doc)
    return docs
