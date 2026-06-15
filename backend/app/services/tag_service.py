import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.document import Document, DocumentTag
from app.models.tag import Tag


async def list_tags(db: AsyncSession, user_id: uuid.UUID) -> list[Tag]:
    result = await db.execute(
        select(Tag).where(Tag.owner_id == user_id).order_by(Tag.usage_count.desc())
    )
    return result.scalars().all()


async def create_tag(db: AsyncSession, data: dict, user_id: uuid.UUID) -> Tag:
    existing = await db.execute(
        select(Tag).where(Tag.name == data["name"], Tag.owner_id == user_id)
    )
    if existing.scalar_one_or_none():
        raise ValueError("Tag with this name already exists")
    tag = Tag(**data, owner_id=user_id)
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
    user_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Document], int]:
    query = (
        select(Document)
        .join(DocumentTag, Document.id == DocumentTag.document_id)
        .where(DocumentTag.tag_id == tag_id)
        .where(Document.owner_id == user_id)
    )
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    query = query.offset((page - 1) * page_size).limit(page_size)
    query = query.options(joinedload(Document.tags))
    result = await db.execute(query)
    return result.unique().scalars().all(), total


async def add_tag_to_document(db: AsyncSession, doc_id: uuid.UUID, tag_id: uuid.UUID) -> None:
    """将标签关联到文档，创建 DocumentTag 行并递增 usage_count"""
    existing = await db.execute(
        select(DocumentTag).where(
            DocumentTag.document_id == doc_id,
            DocumentTag.tag_id == tag_id,
        )
    )
    if existing.scalar_one_or_none():
        return  # 已关联，幂等

    db.add(DocumentTag(document_id=doc_id, tag_id=tag_id))

    tag = await db.get(Tag, tag_id)
    if tag:
        tag.usage_count = (tag.usage_count or 0) + 1

    await db.commit()


async def remove_tag_from_document(db: AsyncSession, doc_id: uuid.UUID, tag_id: uuid.UUID) -> None:
    """移除文档的标签关联，删除 DocumentTag 行并递减 usage_count"""
    link = await db.execute(
        select(DocumentTag).where(
            DocumentTag.document_id == doc_id,
            DocumentTag.tag_id == tag_id,
        )
    )
    link = link.scalar_one_or_none()
    if not link:
        raise ValueError("标签未关联到此文档")

    await db.delete(link)

    tag = await db.get(Tag, tag_id)
    if tag and tag.usage_count > 0:
        tag.usage_count -= 1

    await db.commit()
