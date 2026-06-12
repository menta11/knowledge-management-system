# DocCard 优化 — 星标按需显示 + 阅读时间替换修改时间

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DocCard 不传 `onToggleFavorite` 时不渲染星标；时间显示从 `updated_at` 改为 `viewed_at`（无记录则空白不显示）。

**Architecture:** `DocumentResponse` 加 `viewed_at` 字段，后端三个端点批量填充，前端 DocCard 两行改动。

**Tech Stack:** Python 3.12 / FastAPI / SQLAlchemy 2.0 / React 19 + TypeScript

---

## 变更范围

| 层 | 文件 | 改动 |
|---|------|------|
| 后端 Schema | `app/schemas/document.py` | `DocumentResponse` 加 `viewed_at` |
| 后端 Service | `app/services/document_service.py` | `list_documents` 批量查 `viewed_at` |
| 后端 Service | `app/services/search_service.py` | `get_recent` 返回 `viewed_at` |
| 后端路由 | `app/api/v1/documents.py` | `get_doc` 返回 `viewed_at` |
| 前端类型 | `types/document.ts` | `Document` 加 `viewed_at` |
| 前端组件 | `components/DocCard.tsx` | 星标条件渲染 + 时间改用 `viewed_at` |

---

### 后端

**1. `DocumentResponse` 加 `viewed_at` 字段**

```python
class DocumentResponse(BaseModel):
    # ... 现有字段 ...
    is_favorited: bool = False
    viewed_at: datetime | None = None   # 新增：当前用户最后浏览时间
    created_at: datetime | None = None
    updated_at: datetime | None = None
```

**2. `list_documents` 批量填充 `viewed_at`**

在已有的 `is_favorited` 批量查询逻辑旁边，加一段同样的逻辑查 `document_views`，给 `doc._viewed_at` 赋值。路由层 `list_docs` 构建 `DocumentResponse` 时读取。

**3. `get_recent` 填充 `viewed_at`**

已经 JOIN `document_views`，查询结果里已经有 `DocumentView.viewed_at`。给 `doc._viewed_at` 赋值即可。

**4. `get_doc` 填充 `viewed_at`**

已经调 `record_view`，之后再查一次 `document_views` 取 `viewed_at`，赋值到 doc 上。

---

### 前端

**5. `Document` 类型加 `viewed_at`**

```typescript
viewed_at: string | null;
```

**6. DocCard 两处改动**

```tsx
// 时间：只看 viewed_at，没有就不显示
{formatTime(document.viewed_at)}

// 星标：只有传了 onToggleFavorite 才渲染
{onToggleFavorite && (
  <span onClick={handleFavClick} ...>
    {favorited ? <StarFilled ... /> : <StarOutlined ... />}
  </span>
)}
```

---

## 受影响页面

| 页面 | 变化 |
|------|------|
| 知识库 | 星标正常 + 时间显示最后浏览时间 |
| 收藏 | 同上 |
| 最近访问 | 星标消失 + 时间显示最后浏览时间 |
| 标签 | 星标消失 + 有浏览记录就显示，没有就空白 |
| 分享给我的 | 星标消失 + 同上 |

---

## 测试影响

- 后端：`list_documents` 和 `get_doc` 的现有测试需要适配新增的 `viewed_at` 字段
- 前端：DocCard 相关测试需适配时间字段和星标条件渲染
