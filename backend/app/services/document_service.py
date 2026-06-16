import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.collaboration import DocumentShare
from app.models.document import Document, DocumentTag, DocumentVersion, DocumentView, Favorite
from app.models.tag import Tag


async def list_documents(
    db: AsyncSession,
    owner_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
    content_type: str | None = None,
    search: str | None = None,
    tag: str | None = None,
    favorited: bool | None = None,
    sort_by: str = "created_at",
    order: str = "desc",
) -> tuple[list[Document], int]:
    # 自有文档 或 分享给我的文档（未过期）
    shared_subq = (
        select(DocumentShare.document_id)
        .where(
            DocumentShare.shared_with == owner_id,
            or_(
                DocumentShare.expires_at.is_(None),
                DocumentShare.expires_at > func.now(),
            ),
        )
    )
    query = select(Document).where(
        or_(
            Document.owner_id == owner_id,
            Document.id.in_(shared_subq),
        )
    )
    if content_type:
        query = query.where(Document.content_type == content_type)
    if search:
        pattern = f"%{search}%"
        query = query.where(or_(Document.title.ilike(pattern), Document.content.ilike(pattern)))
    if tag:
        query = (
            query.join(DocumentTag, Document.id == DocumentTag.document_id)
            .join(Tag, DocumentTag.tag_id == Tag.id)
            .where(Tag.name == tag, Tag.owner_id == owner_id)
        )
    if favorited:
        query = query.join(Favorite, Favorite.document_id == Document.id).where(
            Favorite.user_id == owner_id
        )

    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    col = getattr(Document, sort_by, Document.created_at)
    query = query.order_by(col.desc() if order == "desc" else col.asc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    query = query.options(joinedload(Document.tags))
    result = await db.execute(query)
    docs = list(result.unique().scalars().all())

    # 查询当前用户对这批文档的收藏状态
    if docs:
        doc_ids = [d.id for d in docs]
        fav_result = await db.execute(
            select(Favorite.document_id).where(
                Favorite.user_id == owner_id,
                Favorite.document_id.in_(doc_ids),
            )
        )
        favorited_ids = {row[0] for row in fav_result.all()}
        for doc in docs:
            doc._is_favorited = doc.id in favorited_ids

        # 批量查询当前用户对这些文档的浏览时间
        view_result = await db.execute(
            select(DocumentView.document_id, DocumentView.viewed_at).where(
                DocumentView.user_id == owner_id,
                DocumentView.document_id.in_(doc_ids),
            )
        )
        view_map = {row[0]: row[1] for row in view_result.all()}
        for doc in docs:
            doc.viewed_at = view_map.get(doc.id)

        # 批量查询分享信息（非自有文档才需要）
        shared_doc_ids = [d.id for d in docs if d.owner_id != owner_id]
        if shared_doc_ids:
            from app.models.user import User

            share_result = await db.execute(
                select(
                    DocumentShare.document_id,
                    DocumentShare.permission,
                    User.username,
                )
                .join(User, DocumentShare.shared_by == User.id)
                .where(
                    DocumentShare.document_id.in_(shared_doc_ids),
                    DocumentShare.shared_with == owner_id,
                    or_(
                        DocumentShare.expires_at.is_(None),
                        DocumentShare.expires_at > func.now(),
                    ),
                )
            )
            share_map = {row[0]: (row[1], row[2]) for row in share_result.all()}
            for doc in docs:
                info = share_map.get(doc.id)
                if info:
                    doc._shared_permission = info[0]
                    doc._shared_by_username = info[1]

    return docs, total


async def create_document(db: AsyncSession, owner_id: uuid.UUID, data: dict) -> Document:
    doc = Document(owner_id=owner_id, **data)
    db.add(doc)
    await db.commit()

    # 生成 embedding（最佳努力，失败不影响文档创建）
    from app.services.embedding_service import generate_document_embedding

    await generate_document_embedding(db, doc)
    await db.commit()

    # 重新查询以加载 tags 和 embedding
    result = await db.execute(
        select(Document).options(joinedload(Document.tags)).where(Document.id == doc.id)
    )
    return result.unique().scalar_one()


async def get_document(db: AsyncSession, doc_id: uuid.UUID) -> Document | None:
    result = await db.execute(
        select(Document)
        .options(joinedload(Document.tags))
        .where(Document.id == doc_id)
    )
    return result.unique().scalar_one_or_none()


async def update_document(db: AsyncSession, doc: Document, data: dict, editor_id: uuid.UUID | None = None) -> Document:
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
        created_by=editor_id or doc.owner_id,
    )
    db.add(version)
    await db.commit()
    await db.refresh(doc)

    # 重新查询以加载 tags
    result = await db.execute(
        select(Document).options(joinedload(Document.tags)).where(Document.id == doc.id)
    )
    doc = result.unique().scalar_one()

    # 标题或内容变更时重新生成 embedding
    content_changed = "title" in data or "content" in data
    if content_changed:
        from app.services.embedding_service import generate_document_embedding

        await generate_document_embedding(db, doc)
        await db.commit()

        # 重新查询以确保 tags 和 embedding 正确加载
        result = await db.execute(
            select(Document).options(joinedload(Document.tags)).where(Document.id == doc.id)
        )
        doc = result.unique().scalar_one()

    return doc


async def soft_delete_document(db: AsyncSession, doc: Document) -> None:
    # 清理文档-标签关联并递减 usage_count
    link_result = await db.execute(
        select(DocumentTag).where(DocumentTag.document_id == doc.id)
    )
    links = link_result.scalars().all()
    for link in links:
        tag = await db.get(Tag, link.tag_id)
        if tag and tag.usage_count > 0:
            tag.usage_count -= 1
        await db.delete(link)

    await db.delete(doc)
    await db.commit()


async def get_versions(db: AsyncSession, doc_id: uuid.UUID) -> list[DocumentVersion]:
    result = await db.execute(
        select(DocumentVersion)
        .options(joinedload(DocumentVersion.creator))
        .where(DocumentVersion.document_id == doc_id)
        .order_by(DocumentVersion.version_number.desc())
    )
    return result.unique().scalars().all()


async def record_view(db: AsyncSession, user_id: uuid.UUID, doc_id: uuid.UUID) -> None:
    """记录用户浏览文档的时间（upsert — 重复浏览则更新时间）"""
    result = await db.execute(
        select(DocumentView).where(
            DocumentView.user_id == user_id,
            DocumentView.document_id == doc_id,
        )
    )
    existing = result.scalar_one_or_none()
    if existing:
        existing.viewed_at = func.now()
    else:
        db.add(DocumentView(user_id=user_id, document_id=doc_id))
    await db.commit()
