# AI Provider 用户级隔离修复 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复 AI Provider 配置全局共享 bug——将 AIProvider / AIProviderModel 改为 per-user 隔离

**Architecture:** 在数据模型层添加 `user_id` 外键，然后自底向上逐层修复：Model → Migration → Schema → Service → Route → AI Resolver。附带修复对话删除缺少所有权校验的次生 bug。前端无需改动（认证 token 已携带用户上下文）。

**Tech Stack:** SQLAlchemy 2.0 + Alembic + FastAPI + Pydantic v2

---

### 影响范围总览

| 层 | 文件 | 改动类型 |
|---|---|---|
| Model | `backend/app/models/ai_provider.py` | 加 `user_id` FK + relationship |
| Migration | `backend/migrations/versions/` | 新建迁移脚本 |
| Schema | `backend/app/schemas/settings.py` | 无需对外暴露 `user_id` |
| Service | `backend/app/services/settings_service.py` | 所有函数加 `user_id` 参数 |
| Service | `backend/app/services/ai_providers/__init__.py` | 3 个 resolver 加 `user_id` 过滤 |
| Route | `backend/app/api/v1/settings.py` | 传 `current_user.id` + 所有权校验 |
| Route | `backend/app/api/v1/ai.py` | 对话删除加所有权校验 |
| Test | `backend/tests/settings/test_settings.py` | 加用户隔离测试用例 |
| Test | `backend/tests/settings/conftest.py` | 加 second_user fixture |

---

### Task 1: 数据模型 — 添加 user_id 外键

**Files:**
- Modify: `backend/app/models/ai_provider.py`

**说明:** 参照同项目中 `AIConversation.user_id` 的模式，给 `AIProvider` 和 `AIProviderModel` 添加 `user_id`。

- [ ] **Step 1: 修改 AIProvider 模型**

在 `backend/app/models/ai_provider.py` 中修改 `AIProvider` 类：

```python
# 第 13 行后（id 字段后）新增：
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)

# 在 models relationship 后新增反向引用：
    owner = relationship("User", backref="ai_providers")
```

同时 `AIProviderModel` 也需要加 `user_id`，以保证 models 表也能按用户过滤（虽然不是必须，但保持一致性并避免跨用户泄露模型信息）：

```python
# AIProviderModel 类中，第 36 行后新增：
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
```

完整改动后的 `AIProvider` 类：
```python
class AIProvider(Base):
    __tablename__ = "ai_providers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    provider_type: Mapped[str] = mapped_column(String(50), nullable=False)
    api_key = mapped_column(String(500))
    base_url = mapped_column(String(500))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    is_chat_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    is_embedding_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    default_model = mapped_column(String(100))
    default_embedding_model = mapped_column(String(100))
    temperature = mapped_column(Float, default=0.7)
    max_tokens = mapped_column(Integer, default=4096)
    extra_config = mapped_column(JSONB, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    owner = relationship("User", backref="ai_providers")
    models = relationship("AIProviderModel", backref="provider")
```

完整改动后的 `AIProviderModel` 类：
```python
class AIProviderModel(Base):
    __tablename__ = "ai_provider_models"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    provider_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ai_providers.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    model_id: Mapped[str] = mapped_column(String(100), nullable=False)
    display_name = mapped_column(String(100))
    model_type = mapped_column(Enum("chat", "embedding", "multimodal", name="model_type"), nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    last_checked_at = Column(DateTime(timezone=True))
```

- [ ] **Step 2: 验证模型定义语法正确**

```bash
cd backend && python -c "from app.models.ai_provider import AIProvider, AIProviderModel; print('OK')"
```

预期输出: `OK`

- [ ] **Step 3: Commit**

```bash
git add backend/app/models/ai_provider.py
git commit -m "feat: add user_id FK to AIProvider and AIProviderModel models"
```

---

### Task 2: 数据库迁移 — 创建 Alembic 迁移脚本

**Files:**
- Create: `backend/migrations/versions/xxxx_add_user_id_to_ai_providers.py`

**说明:** 参照 `e8f9a0b1c2d3_add_owner_id_to_tags.py` 的迁移模式。先加 nullable 列 → 回填第一个用户 → 设 NOT NULL。

- [ ] **Step 1: 生成迁移脚本**

```bash
cd backend && alembic revision --autogenerate -m "add user_id to ai_providers and ai_provider_models"
```

- [ ] **Step 2: 修改生成的迁移脚本**

alembic autogenerate 会自动检测新增列，但不会处理数据回填。手动补全 migration 的 `upgrade()` 和 `downgrade()`：

```python
"""add user_id to ai_providers and ai_provider_models

Revision ID: <auto>
Revises: cd858264fe3d
Create Date: <auto>

此迁移将 ai_providers 和 ai_provider_models 从全局共享改为用户隔离：
1. 添加 user_id 列（先 nullable）
2. 删除无关联用户的 provider（如存在）
3. 回填：取第一个用户的 id 赋值给现有 provider
4. 改为 NOT NULL
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID


revision = "<auto>"
down_revision = "cd858264fe3d"
branch_labels = None
depends_on = None


def upgrade():
    # === ai_providers 表 ===
    # 1. 添加 user_id 列（先允许 NULL）
    op.add_column("ai_providers", sa.Column("user_id", UUID(as_uuid=True), nullable=True))
    op.create_index("ix_ai_providers_user_id", "ai_providers", ["user_id"])

    # 2. 回填：取第一个用户的 id
    op.execute(sa.text("""
        UPDATE ai_providers
        SET user_id = (SELECT id FROM users ORDER BY created_at LIMIT 1)
        WHERE user_id IS NULL
    """))

    # 3. 如果 users 表为空，删除所有无主 provider
    op.execute(sa.text("""
        DELETE FROM ai_providers WHERE user_id IS NULL
    """))

    # 4. 改为 NOT NULL
    op.alter_column("ai_providers", "user_id", nullable=False)

    # 5. 添加 FK 约束
    op.create_foreign_key("fk_ai_providers_user_id", "ai_providers", "users", ["user_id"], ["id"])

    # === ai_provider_models 表 ===
    # 6. 添加 user_id 列（先允许 NULL）
    op.add_column("ai_provider_models", sa.Column("user_id", UUID(as_uuid=True), nullable=True))
    op.create_index("ix_ai_provider_models_user_id", "ai_provider_models", ["user_id"])

    # 7. 回填：从关联的 provider 继承 user_id
    op.execute(sa.text("""
        UPDATE ai_provider_models
        SET user_id = (SELECT p.user_id FROM ai_providers p WHERE p.id = ai_provider_models.provider_id)
        WHERE user_id IS NULL
    """))

    # 8. 改为 NOT NULL
    op.alter_column("ai_provider_models", "user_id", nullable=False)

    # 9. 添加 FK 约束
    op.create_foreign_key("fk_ai_provider_models_user_id", "ai_provider_models", "users", ["user_id"], ["id"])


def downgrade():
    # ai_provider_models
    op.drop_constraint("fk_ai_provider_models_user_id", "ai_provider_models", type_="foreignkey")
    op.drop_index("ix_ai_provider_models_user_id", table_name="ai_provider_models")
    op.drop_column("ai_provider_models", "user_id")

    # ai_providers
    op.drop_constraint("fk_ai_providers_user_id", "ai_providers", type_="foreignkey")
    op.drop_index("ix_ai_providers_user_id", table_name="ai_providers")
    op.drop_column("ai_providers", "user_id")
```

- [ ] **Step 3: 执行迁移验证**

```bash
cd backend && alembic upgrade head
```

预期输出: 迁移成功执行，无报错。

- [ ] **Step 4: 降级再升级验证可逆性**

```bash
cd backend && alembic downgrade -1 && alembic upgrade head
```

预期输出: 降级和重新升级均成功。

- [ ] **Step 5: Commit**

```bash
git add backend/migrations/versions/xxxx_add_user_id_to_ai_providers_and_ai_provider_models.py
git commit -m "feat: add migration — user_id to ai_providers and ai_provider_models"
```

---

### Task 3: 服务层 — settings_service 加 user_id 过滤

**Files:**
- Modify: `backend/app/services/settings_service.py`

**说明:** 所有 CRUD 操作接受 `user_id: uuid.UUID` 参数，查询/操作时限定到当前用户。互斥逻辑也限定到同一用户范围内。

- [ ] **Step 1: 修改 list_providers**

```python
# 原来（第 34-37 行）：
async def list_providers(db: AsyncSession) -> list[dict]:
    result = await db.execute(select(AIProvider))
    providers = result.scalars().all()
    return [_provider_to_response(p) for p in providers]

# 修改为：
async def list_providers(db: AsyncSession, user_id: uuid.UUID) -> list[dict]:
    result = await db.execute(
        select(AIProvider).where(AIProvider.user_id == user_id)
    )
    providers = result.scalars().all()
    return [_provider_to_response(p) for p in providers]
```

- [ ] **Step 2: 修改 create_provider**

```python
# 原来（第 40-45 行）：
async def create_provider(db: AsyncSession, data: dict) -> dict:
    provider = AIProvider(**data)
    db.add(provider)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)

# 修改为：
async def create_provider(db: AsyncSession, user_id: uuid.UUID, data: dict) -> dict:
    provider = AIProvider(user_id=user_id, **data)
    db.add(provider)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)
```

- [ ] **Step 3: 修改 update_provider — 互斥逻辑限定到同用户**

```python
# 原来（第 48-75 行）的互斥查询不限定 user_id，改为加上 user_id 过滤：
async def update_provider(db: AsyncSession, provider: AIProvider, data: dict) -> dict:
    # Chat 互斥：仅限同一用户的其他 provider
    if data.get("is_chat_enabled") is True:
        result = await db.execute(
            select(AIProvider).where(
                AIProvider.is_chat_enabled == True,   # noqa: E712
                AIProvider.user_id == provider.user_id,  # ← 新增
                AIProvider.id != provider.id,
            )
        )
        for other in result.scalars().all():
            other.is_chat_enabled = False

    # Embedding 互斥：仅限同一用户的其他 provider
    if data.get("is_embedding_enabled") is True:
        result = await db.execute(
            select(AIProvider).where(
                AIProvider.is_embedding_enabled == True,   # noqa: E712
                AIProvider.user_id == provider.user_id,  # ← 新增
                AIProvider.id != provider.id,
            )
        )
        for other in result.scalars().all():
            other.is_embedding_enabled = False

    for key, value in data.items():
        if value is not None:
            setattr(provider, key, value)
    await db.commit()
    await db.refresh(provider)
    return _provider_to_response(provider)
```

- [ ] **Step 4: 修改 fetch_models — 新建 AIProviderModel 时写入 user_id**

```python
# 原来 fetch_models 函数（第 117-156 行）中 upsert 部分：
# 第 147-153 行的 db.add(AIProviderModel(...)) 需要加上 user_id：

# 修改 upsert 部分为：
    for m in models:
        existing = await db.execute(
            select(AIProviderModel).where(
                AIProviderModel.provider_id == provider_id,
                AIProviderModel.model_id == m["model_id"],
            )
        )
        model_orm = existing.scalar_one_or_none()
        if model_orm:
            model_orm.display_name = m.get("display_name", m["model_id"])
            model_orm.model_type = m.get("model_type", "chat")
            model_orm.is_available = True
        else:
            db.add(AIProviderModel(
                provider_id=provider_id,
                user_id=provider.user_id,  # ← 新增
                model_id=m["model_id"],
                display_name=m.get("display_name", m["model_id"]),
                model_type=m.get("model_type", "chat"),
                is_available=True,
            ))
```

`delete_provider`、`test_connection` 无需改动（它们接收已加载的 provider ORM 对象，不涉及用户过滤）。

- [ ] **Step 5: Commit**

```bash
git add backend/app/services/settings_service.py
git commit -m "fix: add user_id filtering to settings_service CRUD operations"
```

---

### Task 4: AI Resolver — 默认 provider 查询加 user_id

**Files:**
- Modify: `backend/app/services/ai_providers/__init__.py`

**说明:** `get_default_provider`、`get_default_adapter`、`get_embedding_adapter` 三个函数需要增加 `user_id` 参数并限定查询范围。

- [ ] **Step 1: 修改 get_default_provider**

```python
# 原来（第 64-79 行）：
async def get_default_provider(db: AsyncSession) -> AIProvider:
    result = await db.execute(
        select(AIProvider)
        .where(AIProvider.is_chat_enabled == True)  # noqa: E712
        .order_by(AIProvider.created_at)
        .limit(1)
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise ProviderNotConfiguredError("未配置 Chat 模型，请先在设置中启用一个 Provider 的 Chat 功能")
    return provider

# 修改为：
async def get_default_provider(db: AsyncSession, user_id: uuid.UUID) -> AIProvider:
    result = await db.execute(
        select(AIProvider)
        .where(
            AIProvider.is_chat_enabled == True,  # noqa: E712
            AIProvider.user_id == user_id,        # ← 新增
        )
        .order_by(AIProvider.created_at)
        .limit(1)
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise ProviderNotConfiguredError("未配置 Chat 模型，请先在设置中启用一个 Provider 的 Chat 功能")
    return provider
```

注意需要在该文件顶部加上 `import uuid`：

```python
# 第 6 行后新增：
import uuid
```

- [ ] **Step 2: 修改 get_provider_for_conversation**

```python
# 原来（第 82-98 行）：
async def get_provider_for_conversation(
    db: AsyncSession, conv: AIConversation
) -> BaseAIProvider:
    if conv.provider_id:
        result = await db.execute(
            select(AIProvider).where(AIProvider.id == conv.provider_id)
        )
        provider = result.scalar_one_or_none()
        if provider and provider.is_chat_enabled:
            return create_provider(provider)
    provider = await get_default_provider(db)
    return create_provider(provider)

# 修改为：
async def get_provider_for_conversation(
    db: AsyncSession, conv: AIConversation
) -> BaseAIProvider:
    if conv.provider_id:
        result = await db.execute(
            select(AIProvider).where(
                AIProvider.id == conv.provider_id,
                AIProvider.user_id == conv.user_id,  # ← 所有权校验
            )
        )
        provider = result.scalar_one_or_none()
        if provider and provider.is_chat_enabled:
            return create_provider(provider)
    provider = await get_default_provider(db, conv.user_id)  # ← 传入 user_id
    return create_provider(provider)
```

- [ ] **Step 3: 修改 get_default_adapter**

```python
# 原来（第 101-104 行）：
async def get_default_adapter(db: AsyncSession) -> BaseAIProvider:
    provider = await get_default_provider(db)
    return create_provider(provider)

# 修改为：
async def get_default_adapter(db: AsyncSession, user_id: uuid.UUID) -> BaseAIProvider:
    provider = await get_default_provider(db, user_id)
    return create_provider(provider)
```

- [ ] **Step 4: 修改 get_embedding_adapter**

```python
# 原来（第 107-135 行）：
async def get_embedding_adapter(db: AsyncSession) -> BaseAIProvider:
    result = await db.execute(
        select(AIProvider)
        .where(AIProvider.is_embedding_enabled == True)  # noqa: E712
        .order_by(AIProvider.created_at)
    )
    ...

# 修改为：
async def get_embedding_adapter(db: AsyncSession, user_id: uuid.UUID) -> BaseAIProvider:
    result = await db.execute(
        select(AIProvider)
        .where(
            AIProvider.is_embedding_enabled == True,  # noqa: E712
            AIProvider.user_id == user_id,              # ← 新增
        )
        .order_by(AIProvider.created_at)
    )
    # 后续逻辑不变...
```

- [ ] **Step 5: 查找所有调用点并修复**

需要找到所有调用 `get_default_provider`、`get_default_adapter`、`get_embedding_adapter` 的地方，传入 `user_id`。

运行搜索：
```bash
cd backend && grep -rn "get_default_provider\|get_default_adapter\|get_embedding_adapter\|get_provider_for_conversation" app/ --include="*.py"
```

预期调用点在 `app/services/ai_service.py` 中。将这些调用的地方改为传入 `user_id`。

常见的调用模式：
```python
# 原来：
adapter = await get_default_adapter(db)
# 修改为：
adapter = await get_default_adapter(db, user_id)
```

注意 `ai_service.py` 中的方法已经接收 `user_id` 参数（如 `summarize_document(db, doc_id, user_id)`），直接透传即可。

- [ ] **Step 6: Commit**

```bash
git add backend/app/services/ai_providers/__init__.py backend/app/services/ai_service.py
git commit -m "fix: add user_id scoping to AI provider resolvers"
```

---

### Task 5: 路由层 — settings 端点注入 user_id + 所有权校验

**Files:**
- Modify: `backend/app/api/v1/settings.py`

**说明:** 每个端点将 `current_user.id` 传给 service 层；update/delete/test/fetch 端点加所有权校验。

- [ ] **Step 1: 修改 list_providers 端点**

```python
# 原来（第 26-32 行）：
@router.get("/ai/providers", response_model=list[ProviderResponse])
async def list_providers(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    providers = await settings_service.list_providers(db)
    return [_to_provider_response(p) for p in providers]

# 修改为：
@router.get("/ai/providers", response_model=list[ProviderResponse])
async def list_providers(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    providers = await settings_service.list_providers(db, current_user.id)
    return [_to_provider_response(p) for p in providers]
```

- [ ] **Step 2: 修改 create_provider 端点**

```python
# 原来（第 35-42 行）：
@router.post("/ai/providers", ...)
async def create_provider(
    data: ProviderCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await settings_service.create_provider(db, data.model_dump(exclude_unset=True))
    return _to_provider_response(result)

# 修改为：
@router.post("/ai/providers", ...)
async def create_provider(
    data: ProviderCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await settings_service.create_provider(db, current_user.id, data.model_dump(exclude_unset=True))
    return _to_provider_response(result)
```

- [ ] **Step 3: 修改 update_provider 端点 — 加所有权校验**

```python
# 原来（第 45-57 行）：
@router.put("/ai/providers/{provider_id}", response_model=ProviderResponse)
async def update_provider(
    provider_id: uuid.UUID,
    data: ProviderUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIProvider).where(AIProvider.id == provider_id))
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")
    updated = await settings_service.update_provider(db, provider, data.model_dump(exclude_unset=True))
    return _to_provider_response(updated)

# 修改为：
@router.put("/ai/providers/{provider_id}", response_model=ProviderResponse)
async def update_provider(
    provider_id: uuid.UUID,
    data: ProviderUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")
    updated = await settings_service.update_provider(db, provider, data.model_dump(exclude_unset=True))
    return _to_provider_response(updated)
```

- [ ] **Step 4: 修改 delete_provider 端点 — 加所有权校验**

```python
# 原来（第 60-70 行）：
@router.delete("/ai/providers/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIProvider).where(AIProvider.id == provider_id))
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")
    await settings_service.delete_provider(db, provider)

# 修改为：
@router.delete("/ai/providers/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")
    await settings_service.delete_provider(db, provider)
```

- [ ] **Step 5: 修改 test_connection 端点 — 加所有权校验**

```python
# 原来（第 73-86 行）：
@router.post("/ai/providers/{provider_id}/test", response_model=TestConnectionResult)
async def test_connection(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIProvider).where(AIProvider.id == provider_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Provider not found")
    # ...

# 修改为（select 加 user_id 条件）：
@router.post("/ai/providers/{provider_id}/test", response_model=TestConnectionResult)
async def test_connection(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Provider not found")
    # 后续 try/except 逻辑不变...
```

- [ ] **Step 6: 修改 fetch_models 端点 — 加所有权校验**

```python
# 原来（第 89-101 行）：
@router.get("/ai/providers/{provider_id}/models")
async def fetch_models(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIProvider).where(AIProvider.id == provider_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Provider not found")
    # ...

# 修改为（select 加 user_id 条件）：
@router.get("/ai/providers/{provider_id}/models")
async def fetch_models(
    provider_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIProvider).where(
            AIProvider.id == provider_id,
            AIProvider.user_id == current_user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Provider not found")
    # 后续 try/except 逻辑不变...
```

- [ ] **Step 7: Commit**

```bash
git add backend/app/api/v1/settings.py
git commit -m "fix: add user_id scoping and ownership checks to settings routes"
```

---

### Task 6: 路由层 — 对话删除加所有权校验

**Files:**
- Modify: `backend/app/api/v1/ai.py`

**说明:** `DELETE /ai/conversations/{conv_id}` 当前只检查对话是否存在，不检查所有权。参照同文件中 `send_message` 端点（虽然没有显式校验但传了 user_id），加上 `conv.user_id == current_user.id` 校验。

- [ ] **Step 1: 修改 delete_conversation 端点**

```python
# 原来（第 55-65 行）：
@router.delete("/conversations/{conv_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conv_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await ai_service.delete_conversation(db, conv_id)

# 修改为：
@router.delete("/conversations/{conv_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conv_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AIConversation).where(
            AIConversation.id == conv_id,
            AIConversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await ai_service.delete_conversation(db, conv_id)
```

**同样需要修复的其他端点：** `get_messages`（第 68-77 行）、`send_message`（第 80-98 行）、`save_messages`（第 101-119 行）虽然目前只检查 conversation 是否存在，也应该加上所有权校验：

```python
# get_messages, save_messages 的 select 查询加 user_id 过滤：
select(AIConversation).where(
    AIConversation.id == conv_id,
    AIConversation.user_id == current_user.id,
)

# send_message 已传 user_id 参数，但未在 select 中校验 conv 所有权，也加上：
select(AIConversation).where(
    AIConversation.id == conv_id,
    AIConversation.user_id == current_user.id,
)
```

- [ ] **Step 2: Commit**

```bash
git add backend/app/api/v1/ai.py
git commit -m "fix: add ownership check to AI conversation delete/get_messages/send_message"
```

---

### Task 7: 修复 ai_service.py 中 get_default_adapter 的调用

**Files:**
- Modify: `backend/app/services/ai_service.py`

**说明:** `ai_service.py` 内部调用了 `get_default_adapter` 和 `get_embedding_adapter`，这些函数现在需要 `user_id` 参数。阅读 `ai_service.py` 找到所有调用点并修复。

- [ ] **Step 1: 找到所有调用点**

```bash
cd backend && grep -n "get_default_adapter\|get_embedding_adapter\|get_default_provider\|get_provider_for_conversation" app/services/ai_service.py
```

- [ ] **Step 2: 逐一修复**

每个 `ai_service.py` 中的方法通常接收 `user_id` 参数。例如：

```python
# 原来：
async def summarize_document(db, doc_id, user_id):
    ...
    adapter = await get_default_adapter(db)
    ...

# 修改为：
async def summarize_document(db, doc_id, user_id):
    ...
    adapter = await get_default_adapter(db, user_id)
    ...
```

类似地修复 `generate_tags`、`compare_documents`、`find_related`、`ask_about_document`、`send_message`、`get_available_models` 等方法中的所有调用点。

- [ ] **Step 3: Commit**

```bash
git add backend/app/services/ai_service.py
git commit -m "fix: pass user_id to AI provider resolvers in ai_service"
```

---

### Task 8: 前端 — 验证无需改动

**Files:**
- 无需修改

**说明:** 前端通过 Bearer token 认证，后端从 token 中提取 `current_user`。前端 API 调用无需变更。但需要确认：

- [ ] **Step 1: 确认前端 settings API 调用正常**

阅读 `frontend/src/api/settings.ts`，确认所有端点调用仅通过 axios interceptor 附加 token，无需额外传 `user_id`。

- [ ] **Step 2: 确认 AI 对话相关 API 正常**

阅读 `frontend/src/api/ai.ts`，确认无需改动。

---

### Task 9: 测试 — 更新现有测试 + 添加用户隔离测试

**Files:**
- Modify: `backend/tests/settings/conftest.py`
- Modify: `backend/tests/settings/test_settings.py`

**说明:** 现有的 `sample_provider` 和 `second_provider` fixture 都是同一个用户创建的，互斥测试仍然正确（因为互斥现在限定在同一个用户内）。需要新增：
1. second_user fixture（另一个认证用户）
2. 用户隔离测试：验证 user A 看不到 user B 的 provider
3. 跨用户操作拒绝测试：user A 不能更新/删除 user B 的 provider

- [ ] **Step 1: 在 conftest.py 中添加 second_user fixture**

在 `backend/tests/settings/conftest.py` 末尾添加：

```python
@pytest.fixture
async def second_auth_headers(client: AsyncClient) -> dict:
    """第二个测试用户"""
    await client.post("/api/v1/auth/register", json={
        "username": "settings_tester_2",
        "email": "settings_tester_2@test.com",
        "password": "Test@123456",
    })
    resp = await client.post("/api/v1/auth/login", json={
        "username": "settings_tester_2", "password": "Test@123456",
    })
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
async def other_user_provider(client: AsyncClient, second_auth_headers: dict) -> dict:
    """属于第二个用户的 Provider，用于用户隔离测试"""
    return await _create_provider(client, second_auth_headers, "Other User Provider")
```

- [ ] **Step 2: 添加用户隔离测试类 TestUserIsolation**

在 `backend/tests/settings/test_settings.py` 中的 `TestSkipped` 类之前添加：

```python
# ══════════════════════════════════════════════════════════════════════
# 用户隔离测试
# ══════════════════════════════════════════════════════════════════════


class TestUserIsolation:
    """验证 AI Provider 配置按用户隔离"""

    async def test_list_providers_user_isolation(
        self, client: AsyncClient, auth_headers: dict,
        sample_provider: dict, other_user_provider: dict,
    ):
        """用户 A 只能看到自己的 Provider，看不到用户 B 的 — P0"""
        resp = await client.get("/api/v1/settings/ai/providers", headers=auth_headers)
        assert resp.status_code == 200
        provider_ids = [p["id"] for p in resp.json()]
        assert sample_provider["id"] in provider_ids
        assert other_user_provider["id"] not in provider_ids

    async def test_second_user_sees_only_own_provider(
        self, client: AsyncClient, second_auth_headers: dict,
        sample_provider: dict, other_user_provider: dict,
    ):
        """用户 B 只能看到自己的 Provider — P0"""
        resp = await client.get("/api/v1/settings/ai/providers", headers=second_auth_headers)
        assert resp.status_code == 200
        provider_ids = [p["id"] for p in resp.json()]
        assert other_user_provider["id"] in provider_ids
        assert sample_provider["id"] not in provider_ids

    async def test_cannot_update_other_user_provider(
        self, client: AsyncClient, auth_headers: dict,
        other_user_provider: dict,
    ):
        """用户 A 不能更新用户 B 的 Provider → 404 — P0"""
        pid = other_user_provider["id"]
        resp = await client.put(f"/api/v1/settings/ai/providers/{pid}", json={
            "name": "Hacked",
        }, headers=auth_headers)
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]

    async def test_cannot_delete_other_user_provider(
        self, client: AsyncClient, auth_headers: dict,
        other_user_provider: dict,
    ):
        """用户 A 不能删除用户 B 的 Provider → 404 — P0"""
        pid = other_user_provider["id"]
        resp = await client.delete(
            f"/api/v1/settings/ai/providers/{pid}", headers=auth_headers
        )
        assert resp.status_code == 404
        assert "Provider not found" in resp.json()["detail"]

    async def test_chat_mutual_exclusion_scoped_per_user(
        self, client: AsyncClient, auth_headers: dict,
        second_auth_headers: dict,
        sample_provider: dict, other_user_provider: dict,
    ):
        """Chat 互斥仅影响同一用户，不影响其他用户的 Provider — P1"""
        # 用户 A 启用 sample_provider 的 Chat
        resp = await client.put(
            f"/api/v1/settings/ai/providers/{sample_provider['id']}", json={
                "is_chat_enabled": True,
            }, headers=auth_headers
        )
        assert resp.status_code == 200

        # 用户 B 的 Provider 不应受影响
        resp_b = await client.get("/api/v1/settings/ai/providers", headers=second_auth_headers)
        b_provider = next(p for p in resp_b.json() if p["id"] == other_user_provider["id"])
        # other_user_provider 的 is_chat_enabled 保持其创建时的状态（默认 True）
        assert b_provider["is_chat_enabled"] is True
```

- [ ] **Step 3: 更新测试文档中的业务规则描述**

修改 `backend/tests/settings/06-设置模块.md` 中的第 75 行：

```markdown
# 原来：
- **设置全局配置**：非用户级别，所有用户共享同一套 AI Provider 配置

# 修改为：
- **设置用户级配置**：每个用户独立配置自己的 AI Provider，互斥逻辑仅限同一用户范围内
```

- [ ] **Step 4: 运行测试验证所有用例通过**

```bash
cd backend && pytest tests/settings/ -v
```

预期: 全部 18 + 5 新测试通过（23 可执行），2 原有 skip 保持不变。

- [ ] **Step 5: Commit**

```bash
git add backend/tests/settings/
git commit -m "test: add user isolation tests for AI provider settings"
```

---

### Task 10: 全量测试验证

- [ ] **Step 1: 运行后端全量测试**

```bash
cd backend && pytest -v -rs
```

预期: 所有测试通过，无回归。

- [ ] **Step 2: 运行前端全量测试**

```bash
cd frontend && npx vitest run
```

预期: 109 passed, 7 skipped（前端无需改动，测试应正常通过）。

- [ ] **Step 3: 手动验证**

启动后端和前端，分别用两个账号登录：
1. User A 创建一个 OpenAI provider
2. User B 登录，确认看不到 User A 的 provider
3. User B 创建自己的 Anthropic provider
4. User A 确认看不到 User B 的 provider
5. 验证 Chat 互斥仅影响同用户

---

### 任务依赖顺序

```
Task 1 (Model)
    ↓
Task 2 (Migration)
    ↓
Task 3 (Settings Service)
    ↓
Task 4 (AI Resolver)  ←→  Task 7 (AI Service)
    ↓
Task 5 (Settings Route)
    ↓
Task 6 (AI Route — 次生 bug)
    ↓
Task 9 (Tests)
    ↓
Task 10 (全量验证)
```

Task 8（前端验证）可在任意时间完成。
