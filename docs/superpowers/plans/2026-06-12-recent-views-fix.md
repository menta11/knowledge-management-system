# 最近访问功能修复 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复"最近访问"页面——从按 `updated_at`（最近修改）排序改为按实际浏览时间排序，同时修复前端参数不匹配问题。

**Architecture:** 新增 `document_views` 表记录用户浏览文档的时间。当用户访问 `GET /documents/{id}` 时 upsert 一条记录。`GET /search/recent` 从该表查询，按 `viewed_at DESC` 排序。

**Tech Stack:** Python 3.12 / FastAPI / SQLAlchemy 2.0 async / PostgreSQL / React 19 + TypeScript / Ant Design 6

---

## 当前问题

| # | 问题 | 影响 |
|---|------|------|
| 1 | `get_recent` 按 `updated_at DESC` 排序 | 显示"最近修改"而非"最近浏览" |
| 2 | 没有浏览记录机制 | 无法追踪用户实际看了哪些文档 |
| 3 | 前端传 `page/page_size`，后端只认 `limit` | `page_size: 30` 被静默忽略，始终返回 20 条 |

---

## 文件结构

```
backend/
├── app/
│   ├── models/document.py           # 改: 新增 DocumentView 模型
│   ├── services/search_service.py    # 改: get_recent 改查 views 表
│   ├── services/document_service.py  # 改: 新增 record_view 函数
│   ├── api/v1/search.py             # 改: 修复参数名
│   └── api/v1/documents.py          # 改: get_doc 触发记录浏览
├── migrations/                       # 新增: Alembic 迁移
└── tests/
    └── documents/
        ├── test_documents.py         # 改: 新增浏览记录测试
        └── conftest.py               # 不改
frontend/src/
├── pages/Recent.tsx                  # 改: page_size → limit
└── api/search.ts                     # 改: 参数类型修正
```

---

### Task 1: 新增 DocumentView 模型

**Files:**
- Modify: `backend/app/models/document.py`

- [ ] **Step 1: 在 Favorite 模型后面新增 DocumentView**

```python
# backend/app/models/document.py
# 在 Favorite 类之后新增


class DocumentView(Base):
    __tablename__ = "document_views"

    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    document_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), primary_key=True)
    viewed_at = Column(DateTime(timezone=True), server_default=func.now())
```

- [ ] **Step 2: 生成数据库迁移**

```bash
cd backend
alembic revision --autogenerate -m "add document_views table"
alembic upgrade head
```

- [ ] **Step 3: 确认迁移文件正确（仅新增一张表，不影响现有数据）后提交**

```bash
git add backend/app/models/document.py backend/migrations/versions/*.py
git commit -m "feat(recent): 新增 document_views 表，记录用户浏览文档时间"
```

---

### Task 2: 新增 record_view 函数 + get_doc 端点触发记录

**Files:**
- Modify: `backend/app/services/document_service.py`
- Modify: `backend/app/api/v1/documents.py`

- [ ] **Step 1: document_service.py 新增 record_view**

```python
# backend/app/services/document_service.py
# 在文件末尾新增

from app.models.document import DocumentView


async def record_view(db: AsyncSession, user_id: uuid.UUID, doc_id: uuid.UUID) -> None:
    """记录用户浏览文档的时间（upsert — 同用户重复浏览则更新时间）"""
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
```

- [ ] **Step 2: get_doc 端点触发记录**

```python
# backend/app/api/v1/documents.py
# 修改 get_doc 函数

@router.get("/{doc_id}", response_model=DocumentResponse)
async def get_doc(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    # 记录浏览（异步，不影响响应）
    await document_service.record_view(db, current_user.id, doc_id)
    return doc
```

- [ ] **Step 3: 提交**

```bash
git add backend/app/services/document_service.py backend/app/api/v1/documents.py
git commit -m "feat(recent): 浏览文档自动记录到 document_views 表"
```

---

### Task 3: 重写 get_recent — 查 views 表按 viewed_at 倒序

**Files:**
- Modify: `backend/app/services/search_service.py`

- [ ] **Step 1: 修改 get_recent**

```python
# backend/app/services/search_service.py

from app.models.document import Document, DocumentView


async def get_recent(
    db: AsyncSession,
    user_id: uuid.UUID,
    limit: int = 20,
) -> list[Document]:
    result = await db.execute(
        select(Document)
        .options(joinedload(Document.tags))
        .join(DocumentView, DocumentView.document_id == Document.id)
        .where(DocumentView.user_id == user_id)
        .order_by(DocumentView.viewed_at.desc())
        .limit(limit)
    )
    return result.unique().scalars().all()
```

- [ ] **Step 2: 提交**

```bash
git add backend/app/services/search_service.py
git commit -m "feat(recent): get_recent 改查 document_views 表，按实际浏览时间排序"
```

---

### Task 4: 前端参数修正

**Files:**
- Modify: `frontend/src/pages/Recent.tsx`
- Modify: `frontend/src/api/search.ts`

- [ ] **Step 1: 修正 searchApi.recent 参数类型**

```typescript
// frontend/src/api/search.ts
// 第 17 行，修改参数类型

  recent(params?: { limit?: number }): Promise<Document[]> {
    return apiClient.get('/search/recent', { params }).then((res) => res.data);
  },
```

- [ ] **Step 2: 修正 Recent.tsx 调用参数**

```typescript
// frontend/src/pages/Recent.tsx
// 第 19 行

      const data = await searchApi.recent({ limit: 30 });
```

- [ ] **Step 3: 提交**

```bash
git add frontend/src/api/search.ts frontend/src/pages/Recent.tsx
git commit -m "fix(recent): 前端参数 page/page_size → limit，对齐后端接口"
```

---

### Task 5: 后端测试

**Files:**
- Modify: `backend/tests/documents/test_documents.py`

- [ ] **Step 1: 新增 TestRecentViews 测试类**

```python
# backend/tests/documents/test_documents.py
# 在合适位置新增


class TestRecentViews:
    """浏览记录 + 最近访问"""

    async def test_view_recorded_on_get_document(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """访问文档详情后，最近访问列表包含该文档"""
        # 先访问文档详情
        resp = await client.get(
            f"/api/v1/documents/{owned_doc_id}", headers=auth_headers
        )
        assert resp.status_code == 200

        # 检查最近访问
        recent_resp = await client.get(
            "/api/v1/search/recent", headers=auth_headers, params={"limit": 10}
        )
        assert recent_resp.status_code == 200
        docs = recent_resp.json()
        assert len(docs) >= 1
        assert docs[0]["id"] == owned_doc_id

    async def test_recent_ordered_by_view_time(
        self, client: AsyncClient, auth_headers: dict, owned_doc_id: str
    ):
        """最近访问按浏览时间倒序排列"""
        # 创建第二篇文档
        resp2 = await client.post("/api/v1/documents", json={
            "title": "文档B", "content_type": "note",
        }, headers=auth_headers)
        doc_b_id = resp2.json()["id"]

        # 先访问 owned_doc_id
        await client.get(f"/api/v1/documents/{owned_doc_id}", headers=auth_headers)
        # 再访问 doc_b_id
        await client.get(f"/api/v1/documents/{doc_b_id}", headers=auth_headers)

        recent_resp = await client.get(
            "/api/v1/search/recent", headers=auth_headers, params={"limit": 10}
        )
        docs = recent_resp.json()
        # 最后访问的排最前
        assert docs[0]["id"] == doc_b_id
        assert docs[1]["id"] == owned_doc_id
```

- [ ] **Step 2: 运行测试验证**

```bash
cd backend
pytest tests/documents/test_documents.py::TestRecentViews -v
```

- [ ] **Step 3: 提交**

```bash
git add backend/tests/documents/test_documents.py
git commit -m "test(recent): 新增浏览记录 + 最近访问排序测试"
```

---

### Task 6: 运行全量测试

- [ ] **Step 1: 后端**

```bash
cd backend
pytest tests/ -v -rs
```

预期：所有已有测试无回归，新增 2 个 passed。

- [ ] **Step 2: 前端**

```bash
cd frontend
npx vitest run
```

预期：44 passed + 1 skipped 无回归。

---

## 变更汇总

| # | 问题 | 修复 |
|---|------|------|
| 1 | 按 `updated_at` 排序 | 新增 `document_views` 表 + 改查 views 按 `viewed_at` 排 |
| 2 | 无浏览记录 | `GET /documents/{id}` 触发 `record_view` upsert |
| 3 | 参数不匹配 | 前端 `page_size` → `limit`，API 类型修正 |

## 数据模型

```sql
CREATE TABLE document_views (
    user_id      UUID NOT NULL REFERENCES users(id),
    document_id  UUID NOT NULL REFERENCES documents(id),
    viewed_at    TIMESTAMP DEFAULT now(),
    PRIMARY KEY (user_id, document_id)
);
```

联合主键 + `viewed_at` 按需更新：同一用户反复看同一文档只更新时间，不新增行。
