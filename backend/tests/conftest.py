"""全局测试基础设施 — DB、session、client"""

from typing import AsyncGenerator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.api.deps import get_db as api_get_db
from app.core.database import Base, get_db as core_get_db
from app.main import app

# 测试数据库连接（与生产同驱动 asyncpg）
TEST_DATABASE_URL = "postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms_test"

# NullPool：每次操作创建新连接，避免 asyncpg 跨 event loop 冲突
_test_engine = create_async_engine(TEST_DATABASE_URL, echo=False, poolclass=NullPool)
_test_session_factory = async_sessionmaker(
    _test_engine, class_=AsyncSession, expire_on_commit=False
)

# 模块级标志：表结构只创建一次
_tables_ready = False


# ── Function 级：建表（首次）+ 清数据（每次） ─────────────────────


@pytest.fixture(autouse=True)
async def _ensure_clean_db():
    """每条用例前：首次建表 + 每次清空数据"""
    global _tables_ready
    async with _test_engine.begin() as conn:
        if not _tables_ready:
            await conn.run_sync(Base.metadata.create_all)
            _tables_ready = True
        for table in reversed(Base.metadata.sorted_tables):
            await conn.execute(text(f'TRUNCATE TABLE "{table.name}" CASCADE'))
    yield


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    """每条测试用例获得独立 session"""
    async with _test_session_factory() as session:
        yield session


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    """注入测试 DB 的异步 HTTP 客户端"""
    async def _override():
        yield db_session

    app.dependency_overrides[api_get_db] = _override
    app.dependency_overrides[core_get_db] = _override

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c

    app.dependency_overrides.clear()
