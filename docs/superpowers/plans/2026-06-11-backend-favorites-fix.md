# 后端收藏模块修复 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复后端收藏模块的 5 个问题：补收藏列表端点、补 `favorited` 筛选参数、补 `is_favorited` 响应字段、补 toggle 端点的存在性/可见性检查、清理 ORM 关系冗余。

**Architecture:** 不新增端点，在现有 `GET /documents` 上加 `favorited` 查询参数实现收藏筛选；`DocumentResponse` 加 `is_favorited` 字段让前端能判断收藏状态；`toggle_favorite` 加前置检查。

**Tech Stack:** Python 3.12 / FastAPI / SQLAlchemy 2.0 async / PostgreSQL / pytest + httpx

---

## 文件结构

```
backend/
├── app/
│   ├── schemas/document.py          # 改: DocumentResponse + is_favorited
│   ├── services/document_service.py  # 改: list_documents 支持 favorited 筛选 + is_favorited 标记
│   ├── models/document.py            # 改: 清理冗余 favorites relationship
│   └── api/v1/documents.py           # 改: list_docs + favorited 参数; toggle_favorite 加检查
└── tests/
    └── documents/
        ├── test_documents.py          # 改: TestFavorite 解除 2 个 skip + 新增筛选用例
        └── conftest.py                # 改: 新增 favorited_doc_id fixture
```

---

### Task 1: Schema — DocumentResponse 加 `is_favorited` 字段

**Files:**
- Modify: `backend/app/schemas/document.py`

- [ ] **Step 1: 修改 DocumentResponse**

`DocumentResponse` 新增 `is_favorited: bool` 字段，默认 `False`。前端靠这个字段决定 DocCard 显示实心星还是空心星。

```python
# backend/app/schemas/document.py

class DocumentResponse(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    title: str
    content: str | None = None
    content_type: str
    summary: str | None = None
    parent_id: uuid.UUID | None = None
    is_public: bool
    version: int
    is_favorited: bool = False  # 新增：当前用户是否已收藏
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}
```

- [ ] **Step 2: 提交**

```bash
git add backend/app/schemas/document.py
git commit -m "feat(favorites): DocumentResponse 新增 is_favorited 字段"
```

---

### Task 2: Service — list_documents 支持 favorited 筛选 + is_favorited 标记

**Files:**
- Modify: `backend/app/services/document_service.py`

- [ ] **Step 1: 修改 list_documents 函数**

增加 `favorited` 参数。当 `favorited=True` 时，JOIN `favorites` 表只返回当前用户收藏的文档。同时查询当前用户对这批文档的收藏状态，填充 `is_favorited`。

```python
# backend/app/services/document_service.py

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document, DocumentTag, Favorite
from app.models.tag import Tag


async def list_documents(
    db: AsyncSession,
    owner_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
    content_type: str | None = None,
    search: str | None = None,
    tag: str | None = None,
    favorited: bool | None = None,  # 新增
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
    # 新增：只返回当前用户收藏的文档
    if favorited:
        query = query.join(Favorite, Favorite.document_id == Document.id).where(
            Favorite.user_id == owner_id
        )

    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0
    col = getattr(Document, sort_by, Document.created_at)
    query = query.order_by(col.desc() if order == "desc" else col.asc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    docs = list(result.scalars().all())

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
            doc._is_favorited = doc.id in favorited_ids  # 临时属性，路由层读取

    return docs, total
```

- [ ] **Step 2: 提交**

```bash
git add backend/app/services/document_service.py
git commit -m "feat(favorites): list_documents 支持 favorited 筛选 + is_favorited 标记"
```

---

### Task 3: 路由 — list_docs 加 favorited 参数 + toggle_favorite 加前置检查

**Files:**
- Modify: `backend/app/api/v1/documents.py`

- [ ] **Step 1: 修改 list_docs 端点**

增加 `favorited` 查询参数，透传到 service。构建 `DocumentResponse` 时从 `doc._is_favorited` 读取收藏状态。

```python
# backend/app/api/v1/documents.py
# 修改 list_docs 函数签名和返回

@router.get("", response_model=DocumentListResponse)
async def list_docs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    content_type: str | None = None,
    search: str | None = Query(None),
    tag: str | None = Query(None),
    favorited: bool | None = Query(None),  # 新增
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
    # 构建响应时读取 _is_favorited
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
            created_at=d.created_at,
            updated_at=d.updated_at,
        )
        for d in docs
    ]
    return DocumentListResponse(total=total, items=items, page=page, page_size=page_size)
```

- [ ] **Step 2: 修改 toggle_favorite 端点**

加两个前置检查：(1) 文档是否存在，(2) 非所有者时检查文档是否公开。

```python
# backend/app/api/v1/documents.py
# 修改 toggle_favorite 函数

@router.post("/{doc_id}/favorite")
async def toggle_favorite(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 检查文档是否存在
    doc = await document_service.get_document(db, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="文档不存在")

    # 非所有者只能收藏公开文档
    if doc.owner_id != current_user.id and not doc.is_public:
        raise HTTPException(status_code=403, detail="无权收藏此文档")

    result = await db.execute(
        select(Favorite).where(
            Favorite.user_id == current_user.id, Favorite.document_id == doc_id
        )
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
```

- [ ] **Step 3: 提交**

```bash
git add backend/app/api/v1/documents.py
git commit -m "feat(favorites): list_docs 加 favorited 参数; toggle_favorite 加存在性/可见性检查"
```

---

### Task 4: 清理 ORM 关系冗余

**Files:**
- Modify: `backend/app/models/document.py`

- [ ] **Step 1: 移除 Document 上冗余的 favorites relationship**

`Document.favorites` relationship（第 32 行）和显式 `Favorite` 模型（第 56-61 行）映射同一张 `favorites` 表，两种方式共存容易引发 ORM 冲突。移除 Document 上的 relationship，保留显式 Favorite 模型（toggle 端点直接操作 Favorite 表）。

```python
# backend/app/models/document.py
# 第 32 行，删除这行：
#     favorites = relationship("User", secondary="favorites", backref="favorites")

# 修改后 Document 类的 relationships：
    owner = relationship("User", backref="documents")
    versions = relationship("DocumentVersion", backref="document", order_by="DocumentVersion.version_number")
    tags = relationship("Tag", secondary="document_tags", backref="documents")
    # favorites relationship 已移除，统一使用显式 Favorite 模型
```

- [ ] **Step 2: 验证无引用**

确认没有其他代码引用 `Document.favorites` 属性：

```bash
grep -rn "\.favorites" backend/app/ --include="*.py"
```

预期：只在 `api/v1/documents.py` 的 import 中有 `Favorite`（显式模型），没有 `.favorites` 属性访问。

- [ ] **Step 3: 提交**

```bash
git add backend/app/models/document.py
git commit -m "refactor(favorites): 移除 Document 冗余 favorites relationship，统一使用 Favorite 模型"
```

---

### Task 5: 后端测试 — 解除 skip + 新增筛选用例

**Files:**
- Modify: `backend/tests/documents/test_documents.py`
- Modify: `backend/tests/documents/conftest.py`

- [ ] **Step 1: conftest.py 新增 favorited_doc_id fixture**

```python
# backend/tests/documents/conftest.py
# 在 owned_doc_id fixture 之后新增

@pytest.fixture
async def favorited_doc_id(client: AsyncClient, auth_headers: dict) -> str:
    """创建文档并收藏，返回文档 id"""
    # 创建文档
    resp = await client.post("/api/v1/documents", json={
        "title": "已收藏文档",
        "content": "这篇文档已被收藏。",
        "content_type": "note",
    }, headers=auth_headers)
    assert resp.status_code == 201
    doc_id = resp.json()["id"]
    # 收藏它
    fav_resp = await client.post(
        f"/api/v1/documents/{doc_id}/favorite", headers=auth_headers
    )
    assert fav_resp.status_code == 200
    assert fav_resp.json()["favorited"] is True
    return doc_id
```

- [ ] **Step 2: 新增 TestFavoriteFilter 测试类**

在 `test_documents.py` 的 TestFavorite 类之后新增：

```python
# backend/tests/documents/test_documents.py
# 在 TestFavorite 类之后（约第 479 行）新增


class TestFavoriteFilter:
    """favorited 筛选参数 + is_favorited 响应字段"""

    async def test_list_favorited_docs(
        self, client: AsyncClient, auth_headers: dict, favorited_doc_id: str
    ):
        """favorited=true 只返回已收藏文档"""
        resp = await client.get(
            "/api/v1/documents", headers=auth_headers,
            params={"favorited": "true"},
        )
        assert resp.status_code == 200
        data = resp.json()
        # 只返回收藏的那篇
        assert data["total"] == 1
        assert len(data["items"]) == 1
        assert data["items"][0]["id"] == favorited_doc_id
        assert data["items"][0]["is_favorited"] is True

    async def test_list_favorited_empty(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """favorited=true 但无收藏时返回空列表"""
        resp = await client.get(
            "/api/v1/documents", headers=auth_headers,
            params={"favorited": "true"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 0
        assert data["items"] == []

    async def test_is_favorited_field_in_normal_list(
        self, client: AsyncClient, auth_headers: dict,
        owned_doc_id: str, favorited_doc_id: str,
    ):
        """不加 favorited 筛选时，is_favorited 正确标记"""
        resp = await client.get(
            "/api/v1/documents", headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        # 两篇文档都存在
        assert data["total"] >= 2
        for item in data["items"]:
            if item["id"] == favorited_doc_id:
                assert item["is_favorited"] is True
            elif item["id"] == owned_doc_id:
                assert item["is_favorited"] is False
```

- [ ] **Step 3: 解除 TC-DOC-038 skip（收藏不存在的文档 → 404）**

找到 `test_favorite_nonexistent_document`，移除 `@pytest.mark.skip` 装饰器：

```python
# backend/tests/documents/test_documents.py
# 第 464 行，删除 skip 装饰器，保留测试方法体不变

    # 删除这行:
    # @pytest.mark.skip(reason="当前代码不做文档存在性检查，FK 约束报 500")
    async def test_favorite_nonexistent_document(
        self, client: AsyncClient, auth_headers: dict,
    ):
        """TC-DOC-038: 收藏不存在的文档 → 404"""
        fake_id = str(uuid.uuid4())
        resp = await client.post(
            f"/api/v1/documents/{fake_id}/favorite", headers=auth_headers
        )
        assert resp.status_code == 404
```

- [ ] **Step 4: 解除 TC-DOC-039 skip（收藏他人私有文档 → 403）**

找到 `test_favorite_other_private_document`，移除 `@pytest.mark.skip` 装饰器：

```python
# backend/tests/documents/test_documents.py
# 第 471 行，删除 skip 装饰器

    # 删除这行:
    # @pytest.mark.skip(reason="当前代码不做文档所有权/可见性检查")
    async def test_favorite_other_private_document(
        self, client: AsyncClient, auth_headers: dict, second_user_doc: dict,
    ):
        """TC-DOC-039: 收藏他人私有文档 → 403"""
        resp = await client.post(
            f"/api/v1/documents/{second_user_doc['doc_id']}/favorite",
            headers=auth_headers,
        )
        assert resp.status_code == 403
```

- [ ] **Step 5: 新增：收藏他人公开文档 → 200**

```python
# 在 TestFavorite 类中新增

    async def test_favorite_other_public_document(
        self, client: AsyncClient, auth_headers: dict,
        second_user_public_doc: dict,
    ):
        """TC-DOC-040: 收藏他人公开文档 → 200"""
        resp = await client.post(
            f"/api/v1/documents/{second_user_public_doc['doc_id']}/favorite",
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["favorited"] is True
```

- [ ] **Step 6: 提交**

```bash
git add backend/tests/documents/test_documents.py backend/tests/documents/conftest.py
git commit -m "test(favorites): 解除 skip + 新增 favorited 筛选 + is_favorited 字段测试"
```

---

### Task 6: 运行测试验证

**Files:** 无

- [ ] **Step 1: 运行后端全部测试**

```bash
cd backend
pytest tests/ -v -rs
```

预期：
- 认证模块：20 passed + 7 skipped（无回归）
- 文档模块：原 81 passed + 8 skipped → 变为 **85 passed + 6 skipped**
  - TC-DOC-038 解除 skip → passed（404）
  - TC-DOC-039 解除 skip → passed（403）
  - TC-DOC-040 新增 → passed（公开文档可收藏）
  - 3 个新增筛选测试 → passed

- [ ] **Step 2: 确认无回归后提交（如有未提交内容）**

```bash
git status
# 如有遗漏文件，补充提交
```

---

## 变更汇总

| # | 问题 | 修复方式 | 涉及文件 |
|---|------|----------|----------|
| 1 | 缺少收藏列表端点 | `GET /documents?favorited=true` 筛选 | service + route |
| 2 | 文档列表不支持 favorited 筛选 | `list_documents` 加参数 + JOIN | service |
| 3 | toggle 不做文档存在性检查 | 加 `get_document` 前置查询 | route |
| 4 | toggle 不做可见性检查 | 加 `owner_id` + `is_public` 判断 | route |
| 5 | ORM 关系冗余 | 移除 `Document.favorites` relationship | model |
| — | 前端无法判断收藏状态 | `DocumentResponse` 加 `is_favorited` | schema + route |

## 测试用例变更

| 用例 | 原状态 | 新状态 |
|------|:--:|:--:|
| TC-DOC-036 收藏文档 | passed | passed |
| TC-DOC-037 取消收藏 | passed | passed |
| TC-DOC-038 收藏不存在文档 → 404 | skipped | **passed** |
| TC-DOC-039 收藏他人私有文档 → 403 | skipped | **passed** |
| TC-DOC-040 收藏他人公开文档 → 200 | — | **新增** |
| favorited=true 只返回已收藏 | — | **新增** |
| favorited=true 无收藏返回空 | — | **新增** |
| is_favorited 在普通列表中正确标记 | — | **新增** |

文档模块：81 passed → 85 passed，8 skipped → 6 skipped
