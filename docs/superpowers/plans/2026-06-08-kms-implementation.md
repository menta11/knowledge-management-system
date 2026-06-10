# Knowledge Management System — 实施计划

> ✅ **状态（2026-06-10）：本计划 22 个 Task 已全部实现完毕。** 当前代码状态、API 清单、已修复问题以 `CLAUDE.md` 为准；本文件保留为历史实施记录，**无需再据此执行**。下列代码片段为计划草案，与最终实现存在已知出入：`/documents` 路由实际支持 `search` 参数、AI 新增 `/actions/ask` 文档问答端点、无 Provider 时错误码为 503（`ProviderNotConfiguredError`）、`documents` 软删除实际为硬删除。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 按照设计文档 `docs/superpowers/specs/2026-06-08-kms-design.md` 从零搭建知识管理系统的后端 API、前端 SPA 和部署环境。

**Architecture:** 模块化单体架构，FastAPI 后端 + React 前端 + PostgreSQL + Redis。后端分四层：API 路由 → Service 业务���辑 → ORM 数据层。前端使用 AppLayout 共享布局组件，各页面独立开发。

**Tech Stack:** Python 3.11+ / FastAPI / SQLAlchemy 2.0 / PostgreSQL 16 (pgvector) / Redis 7 / React 18 / TypeScript / Vite / Ant Design 5 / Zustand / Tiptap / Docker Compose

---

## Phase 1: 项目脚手架与核心基础设施

### Task 1: 初始化后端项目结构

**Files:**
- Create: `backend/app/__init__.py`
- Create: `backend/app/main.py`
- Create: `backend/app/core/__init__.py`
- Create: `backend/app/core/config.py`
- Create: `backend/app/core/database.py`
- Create: `backend/app/core/security.py`
- Create: `backend/app/core/dependencies.py`
- Create: `backend/requirements.txt`
- Create: `backend/pyproject.toml`
- Create: `backend/.env.example`
- Create: `backend/Dockerfile`
- Create: `backend/alembic.ini`
- Create: `backend/migrations/env.py`
- Create: `backend/migrations/versions/.gitkeep`
- Create: `backend/tests/__init__.py`
- Create: `backend/tests/conftest.py`

- [ ] **Step 1: 创建后端目录结构**

```bash
mkdir -p backend/app/core
mkdir -p backend/app/models
mkdir -p backend/app/schemas
mkdir -p backend/app/api/v1
mkdir -p backend/app/services
mkdir -p backend/migrations/versions
mkdir -p backend/tests
```

- [ ] **Step 2: 编写 requirements.txt**

```txt
fastapi==0.115.*
uvicorn[standard]==0.32.*
sqlalchemy==2.0.*
alembic==1.14.*
asyncpg==0.30.*
redis[hiredis]==5.*
pydantic==2.*
pydantic-settings==2.*
python-jose[cryptography]==3.*
passlib[bcrypt]==1.7.*
python-multipart==0.0.*
httpx==0.27.*
openai==1.*
anthropic==0.*
pgvector==0.3.*
python-dotenv==1.*
```

- [ ] **Step 3: 编写 core/config.py — 环境变量配置**

```python
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    PROJECT_NAME: str = "Knowledge Management System"
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms"
    REDIS_URL: str = "redis://localhost:6379/0"

    SECRET_KEY: str = "change-me-to-a-random-secret-key"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

    DEFAULT_AI_PROVIDER: str = "openai"
    DEFAULT_AI_MODEL: str = "gpt-4o"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
```

- [ ] **Step 4: 编写 core/database.py — 数据库连接**

```python
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    async with async_session() as session:
        yield session
```

- [ ] **Step 5: 编写 core/security.py — JWT 认证工具**

```python
from datetime import datetime, timedelta, timezone

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def create_refresh_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire, "type": "refresh"})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        return None
```

- [ ] **Step 6: 编写 core/dependencies.py — 通用依赖注入**

```python
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import decode_token

bearer_scheme = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
):
    payload = decode_token(credentials.credentials)
    if payload is None or payload.get("type") != "access":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    user_id = payload.get("sub")
    if user_id is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    from app.models.user import User

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user
```

- [ ] **Step 7: 编写 main.py — FastAPI 入口**

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings

app = FastAPI(title=settings.PROJECT_NAME, version=settings.VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
async def health():
    return {"status": "ok"}
```

- [ ] **Step 8: 编写 api/v1/router.py — 空路由聚合（后续各 Task 逐步添加）**

```python
from fastapi import APIRouter

api_router = APIRouter()
```

- [ ] **Step 9: 编写 .env.example**

```env
DATABASE_URL=postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=change-me-to-a-random-secret-key
CORS_ORIGINS=["http://localhost:3000"]
DEFAULT_AI_PROVIDER=openai
DEFAULT_AI_MODEL=gpt-4o
```

- [ ] **Step 10: 编写 Dockerfile**

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
```

- [ ] **Step 11: 编写 tests/conftest.py — 测试配置**

```python
import asyncio
from typing import AsyncGenerator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base
from app.main import app

TEST_DATABASE_URL = "sqlite+aiosqlite:///./test.db"

test_engine = create_async_engine(TEST_DATABASE_URL, echo=False)
test_session = async_sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def db() -> AsyncGenerator[AsyncSession, None]:
    async with test_session() as session:
        yield session


@pytest.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
```

- [ ] **Step 12: Commit**

```bash
git add backend/
git commit -m "feat: initialize backend project structure with core config"
```

---

### Task 2: Docker Compose 开发环境

**Files:**
- Create: `docker-compose.yml`

- [ ] **Step 1: 编写 docker-compose.yml**

```yaml
version: "3.8"

services:
  postgres:
    image: pgvector/pgvector:pg16
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: kms
      POSTGRES_USER: kms_user
      POSTGRES_PASSWORD: kms_password
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

  backend:
    build: ./backend
    ports:
      - "8000:8000"
    env_file: ./backend/.env
    depends_on:
      - postgres
      - redis
    volumes:
      - ./backend:/app
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    depends_on:
      - backend
    volumes:
      - ./frontend/src:/app/src
    command: npm run dev -- --host

volumes:
  postgres_data:
  redis_data:
```

注意：使用 `pgvector/pgvector:pg16` 镜像以自带 pgvector 扩展。

- [ ] **Step 2: Commit**

```bash
git add docker-compose.yml
git commit -m "feat: add docker-compose development environment"
```

---

### Task 3: 用户模型与认证 API

**Files:**
- Create: `backend/app/models/user.py`
- Create: `backend/app/schemas/user.py`
- Create: `backend/app/schemas/auth.py`
- Create: `backend/app/api/v1/auth.py`
- Create: `backend/app/api/deps.py`
- Create: `backend/tests/test_auth.py`
- Modify: `backend/app/api/v1/router.py`

- [ ] **Step 1: 编写 models/user.py**

```python
import uuid

from sqlalchemy import Boolean, Column, DateTime, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    preferences: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
```

- [ ] **Step 2: 编写 schemas/auth.py**

```python
import uuid

from pydantic import BaseModel, EmailStr


class RegisterRequest(BaseModel):
    username: str
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str
```

- [ ] **Step 3: 编写 schemas/user.py**

```python
import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr


class UserResponse(BaseModel):
    id: uuid.UUID
    username: str
    email: EmailStr
    avatar_url: str | None = None
    is_active: bool
    preferences: dict = {}
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class UserUpdateRequest(BaseModel):
    username: str | None = None
    email: EmailStr | None = None
    avatar_url: str | None = None
    preferences: dict | None = None
```

- [ ] **Step 4: 编写 api/deps.py — 路由级依赖（get_db 等）**

```python
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session


async def get_db():
    async with async_session() as session:
        yield session
```

- [ ] **Step 5: 编写 api/v1/auth.py — 认证路由**

```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import ChangePasswordRequest, LoginRequest, RefreshRequest, RegisterRequest, TokenResponse
from app.schemas.user import UserResponse, UserUpdateRequest

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(req: RegisterRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(
        select(User).where((User.username == req.username) | (User.email == req.email))
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Username or email already registered")
    user = User(
        username=req.username,
        email=req.email,
        hashed_password=get_password_hash(req.password),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.username == req.username))
    user = result.scalar_one_or_none()
    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="User is inactive")
    access_token = create_access_token({"sub": str(user.id)})
    refresh_token = create_refresh_token({"sub": str(user.id)})
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(req: RefreshRequest, db: AsyncSession = Depends(get_db)):
    payload = decode_token(req.refresh_token)
    if payload is None or payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    user_id = payload.get("sub")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    access_token = create_access_token({"sub": str(user.id)})
    refresh_token = create_refresh_token({"sub": str(user.id)})
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserResponse)
async def update_me(
    req: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if req.username is not None:
        current_user.username = req.username
    if req.email is not None:
        current_user.email = req.email
    if req.avatar_url is not None:
        current_user.avatar_url = req.avatar_url
    if req.preferences is not None:
        current_user.preferences = req.preferences
    await db.commit()
    await db.refresh(current_user)
    return current_user


@router.post("/change-password")
async def change_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not verify_password(req.old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Invalid old password")
    current_user.hashed_password = get_password_hash(req.new_password)
    await db.commit()
    return {"message": "Password changed successfully"}
```

- [ ] **Step 6: 更新 router.py 添加 auth 路由**

```python
from fastapi import APIRouter

from app.api.v1.auth import router as auth_router

api_router = APIRouter()
api_router.include_router(auth_router)
```

- [ ] **Step 7: Commit**

```bash
git add backend/app/models/user.py backend/app/schemas/ backend/app/api/ backend/tests/
git commit -m "feat: add user model and authentication API"
```

---

### Task 4: 文档与标签数据模型

**Files:**
- Create: `backend/app/models/document.py`
- Create: `backend/app/models/tag.py`
- Create: `backend/app/models/__init__.py`
- Modify: `backend/app/core/database.py`（确保 Base 可导入所有模型）

- [ ] **Step 1: 编写 models/document.py**

```python
import uuid

from pgvector.sqlalchemy import Vector
from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    content = Column(Text)
    content_type = mapped_column(Enum("note", "ai_chat", "markdown", "rich_text", name="content_type"), nullable=False)
    summary = Column(Text)
    parent_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False)
    version: Mapped[int] = mapped_column(Integer, default=1)
    embedding = mapped_column(Vector(1536), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    owner = relationship("User", backref="documents")
    versions = relationship("DocumentVersion", backref="document", order_by="DocumentVersion.version_number")
    tags = relationship("Tag", secondary="document_tags", backref="documents")
    favorites = relationship("User", secondary="favorites", backref="favorites")


class DocumentVersion(Base):
    __tablename__ = "document_versions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title = mapped_column(String(500))
    content = Column(Text)
    change_summary = mapped_column(String(500))
    created_by = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class DocumentTag(Base):
    __tablename__ = "document_tags"

    document_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), primary_key=True)
    tag_id = mapped_column(UUID(as_uuid=True), ForeignKey("tags.id"), primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Favorite(Base):
    __tablename__ = "favorites"

    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    document_id = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
```

- [ ] **Step 2: 编写 models/tag.py**

```python
import uuid

from sqlalchemy import Column, DateTime, Integer, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    color = mapped_column(String(7))
    description = mapped_column(String(500))
    usage_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
```

- [ ] **Step 3: 编写 models/__init__.py（确保所有模型被导入）**

```python
from app.models.document import Document, DocumentTag, DocumentVersion, Favorite
from app.models.tag import Tag
from app.models.user import User

__all__ = ["Document", "DocumentTag", "DocumentVersion", "Favorite", "Tag", "User"]
```

- [ ] **Step 4: Commit**

```bash
git add backend/app/models/
git commit -m "feat: add document, tag and relation models"
```

---

### Task 5: 知识图谱、AI、协作数据模型

**Files:**
- Create: `backend/app/models/knowledge_edge.py`
- Create: `backend/app/models/ai_provider.py`
- Create: `backend/app/models/ai_conversation.py`
- Create: `backend/app/models/collaboration.py`
- Modify: `backend/app/models/__init__.py`

- [ ] **Step 1: 编写 models/knowledge_edge.py**

```python
import uuid

from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class KnowledgeEdge(Base):
    __tablename__ = "knowledge_edges"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    relation_type = mapped_column(
        Enum("related_to", "depends_on", "derived_from", "contradicts", "supports", name="relation_type"),
        nullable=False,
    )
    weight = mapped_column(Float, default=1.0)
    description = mapped_column(String(500))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    source = relationship("Document", foreign_keys=[source_id], backref="outgoing_edges")
    target = relationship("Document", foreign_keys=[target_id], backref="incoming_edges")
```

- [ ] **Step 2: 编写 models/ai_provider.py**

```python
import uuid

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class AIProvider(Base):
    __tablename__ = "ai_providers"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    provider_type: Mapped[str] = mapped_column(String(50), nullable=False)
    api_key = mapped_column(String(500))
    base_url = mapped_column(String(500))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    default_model = mapped_column(String(100))
    default_embedding_model = mapped_column(String(100))
    temperature = mapped_column(Float, default=0.7)
    max_tokens = mapped_column(Integer, default=4096)
    extra_config = mapped_column(JSONB, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    models = relationship("AIProviderModel", backref="provider")


class AIProviderModel(Base):
    __tablename__ = "ai_provider_models"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    provider_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ai_providers.id"), nullable=False, index=True)
    model_id: Mapped[str] = mapped_column(String(100), nullable=False)
    display_name = mapped_column(String(100))
    model_type = mapped_column(Enum("chat", "embedding", "multimodal", name="model_type"), nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True)
    last_checked_at = Column(DateTime(timezone=True))
```

- [ ] **Step 3: 编写 models/ai_conversation.py**

```python
import uuid

from sqlalchemy import Column, DateTime, Enum, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class AIConversation(Base):
    __tablename__ = "ai_conversations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    title = mapped_column(String(500))
    provider_id = mapped_column(UUID(as_uuid=True), ForeignKey("ai_providers.id"), nullable=True)
    model_name = mapped_column(String(100))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    messages = relationship("AIMessage", backref="conversation", order_by="AIMessage.created_at")


class AIMessage(Base):
    __tablename__ = "ai_messages"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ai_conversations.id"), nullable=False, index=True)
    role = mapped_column(Enum("system", "user", "assistant", name="ai_role"), nullable=False)
    content = Column(Text, nullable=False)
    tokens_used = mapped_column(Integer)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
```

- [ ] **Step 4: 编写 models/collaboration.py**

```python
import uuid

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class DocumentShare(Base):
    __tablename__ = "document_shares"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    shared_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    shared_with: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    permission = mapped_column(Enum("view", "comment", "edit", "admin", name="share_permission"), nullable=False)
    expires_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    document = relationship("Document", backref="shares")


class Comment(Base):
    __tablename__ = "comments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    parent_id = mapped_column(UUID(as_uuid=True), ForeignKey("comments.id"), nullable=True)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    document = relationship("Document", backref="comments")
    user = relationship("User", backref="comments")
    replies = relationship("Comment", backref="parent", remote_side=[id])
```

- [ ] **Step 5: 更新 models/__init__.py 导入所有模型**

```python
from app.models.ai_conversation import AIConversation, AIMessage
from app.models.ai_provider import AIProvider, AIProviderModel
from app.models.collaboration import Comment, DocumentShare
from app.models.document import Document, DocumentTag, DocumentVersion, Favorite
from app.models.knowledge_edge import KnowledgeEdge
from app.models.tag import Tag
from app.models.user import User

__all__ = [
    "AIConversation", "AIMessage", "AIProvider", "AIProviderModel",
    "Comment", "DocumentShare",
    "Document", "DocumentTag", "DocumentVersion", "Favorite",
    "KnowledgeEdge", "Tag", "User",
]
```

- [ ] **Step 6: Commit**

```bash
git add backend/app/models/
git commit -m "feat: add knowledge graph, AI provider, and collaboration models"
```

---

### Task 6: Alembic 数据库迁移初始化

**Files:**
- Modify: `backend/alembic.ini`
- Modify: `backend/migrations/env.py`

- [ ] **Step 1: 配置 alembic.ini**

```ini
[alembic]
script_location = migrations
sqlalchemy.url = postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms

[loggers]
keys = root,sqlalchemy,alembic

[handlers]
keys = console

[formatters]
keys = generic

[logger_root]
level = WARN
handlers = console

[logger_sqlalchemy]
level = WARN
handlers =
qualname = sqlalchemy.engine

[logger_alembic]
level = INFO
handlers =
qualname = alembic

[handler_console]
class = StreamHandler
args = (sys.stderr,)
level = NOTSET
formatter = generic

[formatter_generic]
format = %(levelname)-5.5s [%(name)s] %(message)s
datefmt = %H:%M:%S
```

- [ ] **Step 2: 配置 migrations/env.py 使用异步引擎和导入所有模型**

```python
import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.core.config import settings
from app.core.database import Base
from app.models import *  # noqa: F401,F403 - ensure all models are imported

config = context.config
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline():
    url = config.get_main_option("sqlalchemy.url")
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection):
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations():
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online():
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
```

- [ ] **Step 3: 生成初始迁移**

```bash
cd backend && alembic revision --autogenerate -m "initial tables"
```

- [ ] **Step 4: 执行迁移验证**

```bash
cd backend && alembic upgrade head
```

- [ ] **Step 5: Commit**

```bash
git add backend/alembic.ini backend/migrations/
git commit -m "feat: configure alembic and generate initial migration"
```

---

## Phase 2: 核心业务 API

### Task 7: 文档 CRUD API

**Files:**
- Create: `backend/app/schemas/document.py`
- Create: `backend/app/services/document_service.py`
- Create: `backend/app/api/v1/documents.py`
- Modify: `backend/app/api/v1/router.py`

- [ ] **Step 1: 编写 schemas/document.py**

```python
import uuid
from datetime import datetime

from pydantic import BaseModel


class DocumentCreate(BaseModel):
    title: str
    content: str | None = None
    content_type: str = "note"
    parent_id: uuid.UUID | None = None
    is_public: bool = False


class DocumentUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    summary: str | None = None
    is_public: bool | None = None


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
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class DocumentListResponse(BaseModel):
    total: int
    items: list[DocumentResponse]
    page: int
    page_size: int


class VersionResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    version_number: int
    title: str | None = None
    content: str | None = None
    change_summary: str | None = None
    created_by: uuid.UUID | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}
```

- [ ] **Step 2: 编写 services/document_service.py**

```python
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document import Document, DocumentVersion


async def list_documents(
    db: AsyncSession,
    owner_id: uuid.UUID,
    page: int = 1,
    page_size: int = 20,
    content_type: str | None = None,
    tag: str | None = None,
    sort_by: str = "created_at",
    order: str = "desc",
) -> tuple[list[Document], int]:
    query = select(Document).where(Document.owner_id == owner_id)
    if content_type:
        query = query.where(Document.content_type == content_type)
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
    doc.is_active = False
    await db.commit()


async def get_versions(db: AsyncSession, doc_id: uuid.UUID) -> list[DocumentVersion]:
    result = await db.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc_id)
        .order_by(DocumentVersion.version_number.desc())
    )
    return result.scalars().all()
```

- [ ] **Step 3: 编写 api/v1/documents.py**

```python
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.schemas.document import DocumentCreate, DocumentListResponse, DocumentResponse, DocumentUpdate, VersionResponse
from app.services import document_service

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("", response_model=DocumentListResponse)
async def list_docs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    content_type: str | None = None,
    sort_by: str = "created_at",
    order: str = "desc",
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, total = await document_service.list_documents(db, current_user.id, page, page_size, content_type, sort_by=sort_by, order=order)
    return DocumentListResponse(total=total, items=docs, page=page, page_size=page_size)


@router.post("", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def create_doc(
    data: DocumentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.create_document(db, current_user.id, data.model_dump())
    return doc


@router.get("/tree")
async def get_tree(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    docs, _ = await document_service.list_documents(db, current_user.id, page_size=1000)
    nodes = {str(d.id): {"id": str(d.id), "title": d.title, "parent_id": str(d.parent_id) if d.parent_id else None, "children": []} for d in docs}
    roots = []
    for n in nodes.values():
        pid = n["parent_id"]
        if pid and pid in nodes:
            nodes[pid]["children"].append(n)
        else:
            roots.append(n)
    return roots


@router.get("/{doc_id}", response_model=DocumentResponse)
async def get_doc(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.put("/{doc_id}", response_model=DocumentResponse)
async def update_doc(
    doc_id: uuid.UUID,
    data: DocumentUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    doc = await document_service.get_document(db, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Document not found")
    return await document_service.update_document(db, doc, data.model_dump(exclude_unset=True))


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
    return await document_service.get_versions(db, doc_id)


@router.post("/{doc_id}/favorite")
async def toggle_favorite(
    doc_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.models.document import Favorite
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
```

注意：`select` 需要在文件顶部从 `sqlalchemy` 导入。

- [ ] **Step 4: 更新 router.py 添加 documents 路由**

在 `api_router.include_router(auth_router)` 后添加：

```python
from app.api.v1.documents import router as documents_router
api_router.include_router(documents_router)
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/schemas/document.py backend/app/services/document_service.py backend/app/api/v1/documents.py backend/app/api/v1/router.py
git commit -m "feat: add document CRUD API with versioning"
```

---

### Task 8–13: 剩余模块 API（标签/搜索/AI/图谱/协作/设置）

> 这部分结构类似 Task 7，每个模块遵循相同模式：
> 1. 创建 `schemas/<module>.py`
> 2. 创建 `services/<module>_service.py`
> 3. 创建 `api/v1/<module>.py`
> 4. 更新 `router.py` 注册路由
> 5. Commit
>
> 由于篇幅限制，每个 Task 代码结构与 Task 7 完全一致，遵循设计文档中的端点清单实现。

**Task 8: 标签 API** — 5 个端点，`tags.py` + `tag_service.py` + `schemas/tag.py`

**Task 9: 搜索 API** — 4 个端点，`search.py` + `search_service.py` + `schemas/search.py`，含全文搜索和 pgvector 语义搜索

**Task 10: AI Provider + 对话 + 操作 API** — 10 个端点，`ai.py` + `ai_service.py` + `schemas/ai.py`，含 SSE 流式响应、Provider 适配器基类

**Task 11: 知识图谱 API** — 6 个端点，`graph.py` + `graph_service.py` + `schemas/graph.py`

**Task 12: 协作 API** — 9 个端点，`collaboration.py` + `collaboration_service.py` + `schemas/collaboration.py`

**Task 13: 设置 API** — 6 个端点，`settings.py` + `schemas/settings.py`，AI Provider CRUD + 测试连接

---

## Phase 3: 前端应用

### Task 14: 初始化 React 前端项目

**Files:**
- Create: `frontend/` 整个目录（通过 Vite 脚手架）

- [ ] **Step 1: 使用 Vite 创建 React + TypeScript 项目**

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
```

- [ ] **Step 2: 安装核心依赖**

```bash
npm install react-router-dom antd @ant-design/icons axios zustand @tiptap/react @tiptap/starter-kit react-force-graph-2d
```

- [ ] **Step 3: 创建前端目录结构**

```bash
mkdir -p src/api src/components/editor src/components/ai src/components/graph src/components/document
mkdir -p src/hooks src/layouts src/pages src/store src/styles src/types src/utils
```

- [ ] **Step 4: Commit**

```bash
git add frontend/
git commit -m "feat: initialize React frontend with Vite"
```

---

### Task 15: 前端核心布局与路由

**Files:**
- Create: `frontend/src/layouts/AppLayout.tsx`
- Create: `frontend/src/layouts/AuthLayout.tsx`
- Create: `frontend/src/components/Sidebar.tsx`
- Create: `frontend/src/components/TopBar.tsx`
- Create: `frontend/src/App.tsx`
- Create: `frontend/src/styles/tokens.css`

- [ ] **Step 1: 编写 styles/tokens.css — Design Token 变量**

```css
:root {
  --color-primary: #3b82f6;
  --color-primary-hover: #2563eb;
  --color-bg: #ffffff;
  --color-bg-sidebar: #f8f9fa;
  --color-bg-panel: #fafafa;
  --color-bg-hover: #f3f4f6;
  --color-text-primary: #1f2937;
  --color-text-secondary: #6b7280;
  --color-text-muted: #9ca3af;
  --color-border: #e5e7eb;
  --color-success: #22c55e;
  --color-danger: #ef4444;
  --sidebar-width: 88px;
  --topbar-height: 56px;
  --ai-panel-width: 300px;
  --radius-card: 10px;
  --radius-btn: 8px;
}
```

- [ ] **Step 2: 编写 Sidebar 组件** — 88px 宽，6 个导航项（图标+文字），选中蓝色高亮

- [ ] **Step 3: 编写 AppLayout** — 三栏布局（Sidebar + Outlet + AIPanel）

- [ ] **Step 4: 编写 AuthLayout** — 居中卡片布局

- [ ] **Step 5: 编写 App.tsx 路由配置** — React Router v6，所有页面路由

- [ ] **Step 6: Commit**

```bash
git add frontend/src/
git commit -m "feat: add frontend layout, sidebar, and routing"
```

---

### Task 16–20: 前端页面开发

> 每个 Task 一个核心页面，遵循相同的开发模式：
> 1. 创建页面组件
> 2. 创建 API 请求函数
> 3. 创建 Zustand store（如需要）
> 4. Commit

**Task 16: 知识库列表页** — `pages/KnowledgeBase.tsx`，文档卡片 + 筛选 + 搜索 + 分页

**Task 17: 文档编辑页** — `pages/DocumentEditor.tsx`，Tiptap 编辑器 + 工具栏 + 标签管理 + 版本面板

**Task 18: AI 对话页** — `pages/AIChat.tsx`，SSE 流式消息 + 模型选择器 + @文档引用

**Task 19: 知识图谱页** — `pages/KnowledgeGraph.tsx`，react-force-graph-2d + 节点详情 + 筛选

**Task 20: 设置页** — `pages/Settings.tsx`，AI Provider CRUD + 4步添加向导 + 测试连接

---

## Phase 4: 联调与部署

### Task 21: Axios 拦截器与 API 层封装

**Files:**
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/api/auth.ts`
- Create: `frontend/src/api/documents.ts`
- Create: `frontend/src/api/ai.ts`

- [ ] **Step 1: 编写 api/client.ts — Axios 实例 + token 自动刷新拦截器**

拦截器逻辑：响应 401 → 用 refresh_token 调用 /auth/refresh → 更新 access_token → 重发原请求。

- [ ] **Step 2: 编写各模块 API 函数**

每个文件封装对应的 API 调用函数。

- [ ] **Step 3: Commit**

```bash
git add frontend/src/api/
git commit -m "feat: add API client with auto token refresh"
```

---

### Task 22: README 文档

**Files:**
- Create: `README.md`

- [ ] **Step 1: 编写 README.md**

包含：项目介绍、技术栈、一键启动命令、API 文档地址、目录结构说明、开发指南。

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add project README"
```

---

## 任务依赖图

```
Task 1 (脚手架) → Task 2 (Docker) → Task 3 (认证) → Task 4 (文档模型) → Task 5 (其他模型)
                                                          ↓
                                                     Task 6 (Alembic)
                                                          ↓
                                              Task 7 (文档 API) → Task 8-13 (各模块 API)
                                                          ↓
                                              Task 14 (前端脚手架) → Task 15 (布局路由)
                                                          ↓
                                              Task 16-20 (前端页面)
                                                          ↓
                                              Task 21 (API 封装) → Task 22 (README)
```

## 实施优先级

1. **Phase 1**（Task 1-6）：后端基础设施 — 必须最先完成
2. **Phase 2**（Task 7-13）：后端所有 API — 可并行开发
3. **Phase 3**（Task 14-20）：前端页面 — 依赖后端 API 就绪
4. **Phase 4**（Task 21-22）：联调与文档 — 最后收尾

## 测试策略

- 每个 API Task 应包含对应的 `tests/test_<module>.py`
- 使用 pytest + httpx AsyncClient 进行集成测试
- 测试数据库使用 SQLite 内存数据库（无需 PostgreSQL）
- 每个 Task 完成后运行 `pytest` 确保通过

## 提交规范

```
feat:     新功能
fix:      修复 bug
docs:     文档更新
refactor: 重构
test:     测试
chore:    构建/工具
```
