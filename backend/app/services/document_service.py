import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document, DocumentTag, DocumentVersion
from app.models.tag import Tag


async def list_documents(
    db: AsyncSession,
    owner_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
    content_type: str | None = None,
    search: str | None = None,
    tag: str | None = None,
    sort_by: str = "created_at",
    order: str = "desc",
) -> tuple[list[Document], int]:
    query = select(Document).where(Document.owner_id == owner_id)
    if content_type:
        query = query.where(Document.content_type == content_type)
    if search:
        pattern = f"%{search}%"
        query = query.where(or_(Document.title.ilike(pattern), Document.content.ilike(pattern)))
    if tag:
        query = (
            query.join(DocumentTag, Document.id == DocumentTag.document_id)
            .join(Tag, DocumentTag.tag_id == Tag.id)
            .where(Tag.name == tag)
        )
    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    col = getattr(Document, sort_by, Document.created_at)
    query = query.order_by(col.desc() if order == "desc" else col.asc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    return result.scalars().all(), total


async def create_document(db: AsyncSession, owner_id: uuid.UUID, data: dict) -> Document:
    doc = Document(owner_id=owner_id, **data)
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return doc


async def get_document(db: AsyncSession, doc_id: uuid.UUID) -> Document | None:
    result = await db.execute(select(Document).where(Document.id == doc_id))
    return result.scalar_one_or_none()


async def update_document(db: AsyncSession, doc: Document, data: dict) -> Document:
    old_content, old_title = doc.content, doc.title
    for key, value in data.items():
        if value is not None:
            setattr(doc, key, value)
    doc.version += 1
    version = DocumentVersion(
        document_id=doc.id,
        version_number=doc.version - 1,
        title=old_title,
        content=old_content,
        created_by=doc.owner_id,
    )
    db.add(version)
    await db.commit()
    await db.refresh(doc)
    return doc


async def soft_delete_document(db: AsyncSession, doc: Document) -> None:
    await db.delete(doc)
    await db.commit()


async def get_versions(db: AsyncSession, doc_id: uuid.UUID) -> list[DocumentVersion]:
    result = await db.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc_id)
        .order_by(DocumentVersion.version_number.desc())
    )
    return result.scalars().all()
