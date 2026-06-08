import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document, DocumentTag
from app.models.tag import Tag


async def list_tags(db: AsyncSession) -> list[Tag]:
    result = await db.execute(select(Tag).order_by(Tag.usage_count.desc()))
    return result.scalars().all()


async def create_tag(db: AsyncSession, data: dict) -> Tag:
    existing = await db.execute(select(Tag).where(Tag.name == data["name"]))
    if existing.scalar_one_or_none():
        raise ValueError("Tag with this name already exists")
    tag = Tag(**data)
    db.add(tag)
    await db.commit()
    await db.refresh(tag)
    return tag


async def update_tag(db: AsyncSession, tag: Tag, data: dict) -> Tag:
    for key, value in data.items():
        if value is not None:
            setattr(tag, key, value)
    await db.commit()
    await db.refresh(tag)
    return tag


async def delete_tag(db: AsyncSession, tag: Tag) -> None:
    await db.delete(tag)
    await db.commit()


async def get_documents_by_tag(
    db: AsyncSession,
    tag_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Document], int]:
    query = (
        select(Document)
        .join(DocumentTag, Document.id == DocumentTag.document_id)
        .where(DocumentTag.tag_id == tag_id)
    )
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    return result.scalars().all(), total
