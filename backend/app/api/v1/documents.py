import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.document import DocumentVersion, DocumentView, Favorite
from app.models.user import User
from app.schemas.document import (
    DocumentCreate,
    DocumentImportResponse,
    DocumentListResponse,
    DocumentResponse,
    DocumentUpdate,
    TagAssignRequest,
    VersionResponse,
)
from app.services import document_service, tag_service
from app.services.import_service import import_document, FileTooLargeError
from app.services.parsers import (
    EmptyContentError,
    ParseError,
    UnsupportedFormatError,
)

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("", response_model=DocumentListResponse)
async def list_docs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    content_type: str | None = None,
    search: str | None = Query(None),
    tag: str | None = Query(None),
    favorited: bool | None = Query(None),
    sort_by: str = "created_at",
    order: str = "desc",
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, total = await document_service.list_documents(
        db, current_user.id, page, page_size, content_type,
        search=search, tag=tag, favorited=favorited,
        sort_by=sort_by, order=order,
    )
    items = [
        DocumentResponse(
            id=d.id,
            owner_id=d.owner_id,
            title=d.title,
            content=d.content,
            content_type=d.content_type,
            summary=d.summary,
            parent_id=d.parent_id,
            is_public=d.is_public,
            version=d.version,
            is_favorited=getattr(d, "_is_favorited", False),
            viewed_at=getattr(d, "viewed_at", None),
            shared_by_username=getattr(d, "_shared_by_username", None),
            shared_permission=getattr(d, "_shared_permission", None),
            created_at=d.created_at,
            updated_at=d.updated_at,
        )
        for d in docs
    ]
    return DocumentListResponse(total=total, items=items, page=page, page_size=page_size)


@router.post("", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def create_doc(
    data: DocumentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.create_document(db, current_user.id, data.model_dump())
    return doc


@router.post("/import", response_model=DocumentImportResponse, status_code=status.HTTP_201_CREATED)
async def import_doc(
    file: UploadFile = File(...),
    title: str | None = Form(None),
    parent_id: uuid.UUID | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        raw = await file.read()
        result = await import_document(
            db=db,
            owner_id=current_user.id,
            filename=file.filename or "未命名文档",
            raw=raw,
            title_override=title,
            parent_id=parent_id,
        )
    except UnsupportedFormatError as e:
        raise HTTPException(status_code=415, detail=str(e))
    except FileTooLargeError as e:
        raise HTTPException(status_code=413, detail=str(e))
    except EmptyContentError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except ParseError as e:
        raise HTTPException(status_code=422, detail=str(e))

    return DocumentImportResponse(
        document=result.document,
        tags=result.tags,
        tag_status=result.tag_status,
        message=result.message,
    )


@router.get("/tree")
async def get_tree(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, _ = await document_service.list_documents(db, current_user.id, page_size=1000)
    nodes = {
        str(d.id): {"id": str(d.id), "title": d.title, "parent_id": str(d.parent_id) if d.parent_id else None, "children": []}
        for d in docs
    }
    roots = []
    for n in nodes.values():
        pid = n["parent_id"]
        if pid and pid in nodes:
            nodes[pid]["children"].append(n)
        else:
            roots.append(n)
    return roots


@router.post("/{doc_id}/tags", response_model=DocumentResponse)
async def add_tag_to_doc(
    doc_id: uuid.UUID,
    data: TagAssignRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="文档不存在")
    await tag_service.add_tag_to_document(db, doc_id, data.tag_id)
    # expire session cache — add_tag_to_document 内部 commit 了，缓存中的 doc 已过期
    db.expire_all()
    doc = await document_service.get_document(db, doc_id)
    return doc


@router.delete("/{doc_id}/tags/{tag_id}", response_model=DocumentResponse)
async def remove_tag_from_doc(
    doc_id: uuid.UUID,
    tag_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="文档不存在")
    try:
        await tag_service.remove_tag_from_document(db, doc_id, tag_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    # expire session cache — remove_tag_from_document 内部 commit 了，缓存中的 doc 已过期
    db.expire_all()
    doc = await document_service.get_document(db, doc_id)
    return doc


@router.get("/{doc_id}", response_model=DocumentResponse)
async def get_doc(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="文档不存在")
    # 所有者 / 公开 / 已分享 可访问
    from app.services.collaboration_service import _check_document_accessible, _get_share_permission
    if await _check_document_accessible(db, doc_id, current_user.id) is None:
        raise HTTPException(status_code=404, detail="文档不存在")

    # 注入分享信息（供前端判断权限）
    if doc.owner_id != current_user.id:
        perm = await _get_share_permission(db, doc_id, current_user.id)
        doc._shared_permission = perm
        # 获取分享人用户名
        from app.models.collaboration import DocumentShare
        from app.models.user import User
        share_result = await db.execute(
            select(User.username)
            .join(DocumentShare, DocumentShare.shared_by == User.id)
            .where(
                DocumentShare.document_id == doc_id,
                DocumentShare.shared_with == current_user.id,
            )
        )
        username = share_result.scalar_one_or_none()
        doc._shared_by_username = username

    # 记录浏览
    await document_service.record_view(db, current_user.id, doc_id)
    # 读取浏览时间，写入临时属性
    view = await db.get(DocumentView, (current_user.id, doc_id))
    doc.viewed_at = view.viewed_at if view else None

    return DocumentResponse(
        id=doc.id,
        owner_id=doc.owner_id,
        title=doc.title,
        content=doc.content,
        content_type=doc.content_type,
        summary=doc.summary,
        parent_id=doc.parent_id,
        is_public=doc.is_public,
        version=doc.version,
        is_favorited=False,  # 单个文档查询不加载收藏状态，前端可自行判断
        viewed_at=doc.viewed_at,
        shared_by_username=getattr(doc, "_shared_by_username", None),
        shared_permission=getattr(doc, "_shared_permission", None),
        created_at=doc.created_at,
        updated_at=doc.updated_at,
        tags=doc.tags or [],
    )


@router.put("/{doc_id}", response_model=DocumentResponse)
async def update_doc(
    doc_id: uuid.UUID,
    data: DocumentUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # 所有者可直接编辑；非所有者需有 edit/admin 分享权限
    from app.services.collaboration_service import _check_document_accessible, _get_share_permission
    if doc.owner_id != current_user.id:
        if await _check_document_accessible(db, doc_id, current_user.id) is None:
            raise HTTPException(status_code=404, detail="Document not found")
        perm = await _get_share_permission(db, doc_id, current_user.id)
        if perm not in ("edit", "admin"):
            raise HTTPException(status_code=403, detail="无权编辑此文档")

    return await document_service.update_document(db, doc, data.model_dump(exclude_unset=True), current_user.id)


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_doc(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Document not found")
    await document_service.soft_delete_document(db, doc)


@router.get("/{doc_id}/versions", response_model=list[VersionResponse])
async def list_versions(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    versions = await document_service.get_versions(db, doc_id)
    return [
        VersionResponse(
            id=v.id,
            document_id=v.document_id,
            version_number=v.version_number,
            title=v.title,
            content=v.content,
            change_summary=v.change_summary,
            created_by=v.created_by,
            created_by_username=v.creator.username if v.creator else None,
            created_at=v.created_at,
        )
        for v in versions
    ]


@router.get("/{doc_id}/versions/{version_num}", response_model=VersionResponse)
async def get_version(
    doc_id: uuid.UUID,
    version_num: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(DocumentVersion).where(
            DocumentVersion.document_id == doc_id,
            DocumentVersion.version_number == version_num,
        )
    )
    version = result.scalar_one_or_none()
    if not version:
        raise HTTPException(status_code=404, detail="Version not found")
    return version


@router.post("/{doc_id}/favorite")
async def toggle_favorite(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 检查文档是否存在且可访问
    doc = await document_service.get_document(db, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="文档不存在")

    # 非所有者只能收藏公开文档或已分享的文档
    if doc.owner_id != current_user.id and not doc.is_public:
        from app.services.collaboration_service import _check_document_accessible
        if await _check_document_accessible(db, doc_id, current_user.id) is None:
            raise HTTPException(status_code=403, detail="无权收藏此文档")

    result = await db.execute(
        select(Favorite).where(Favorite.user_id == current_user.id, Favorite.document_id == doc_id)
    )
    existing = result.scalar_one_or_none()
    if existing:
        await db.delete(existing)
        await db.commit()
        return {"favorited": False}
    fav = Favorite(user_id=current_user.id, document_id=doc_id)
    db.add(fav)
    await db.commit()
    return {"favorited": True}
