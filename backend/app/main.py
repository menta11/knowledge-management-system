import sys
from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.database import engine


def _extract_db_name(db_url: str) -> str:
    """从 DATABASE_URL 中提取数据库名。"""
    parsed = urlparse(db_url)
    return parsed.path.lstrip("/")


def _validate_db_env(db_name: str) -> None:
    """验证数据库名与 APP_ENV 匹配，不匹配则拒绝启动。"""
    is_test_db = db_name.endswith("_test") or db_name == "kms_test"

    if settings.APP_ENV == "testing":
        if not is_test_db:
            print(
                f"[ERROR] APP_ENV=testing requires DATABASE_URL to point to a test database (ending in _test), "
                f"but it points to '{db_name}'.",
                file=sys.stderr,
            )
            sys.exit(1)
    else:
        if is_test_db:
            print(
                f"[ERROR] APP_ENV={settings.APP_ENV} does not allow connecting to test database '{db_name}'. "
                f"Please set DATABASE_URL to a non-test database.",
                file=sys.stderr,
            )
            sys.exit(1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """启动时验证数据库环境匹配。"""
    db_name = _extract_db_name(settings.DATABASE_URL)
    _validate_db_env(db_name)

    # 双重确认：连接数据库执行 SELECT current_database()
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT current_database()"))
        actual_db = result.scalar()
        if actual_db != db_name:
            print(
                f"[ERROR] DATABASE_URL specifies database '{db_name}' but actually connected to '{actual_db}'.",
                file=sys.stderr,
            )
            sys.exit(1)

    print(f"[OK] APP_ENV={settings.APP_ENV} | database={actual_db}")
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
)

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
    """健康检查，返回当前环境和数据库名。"""
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT current_database()"))
        db_name = result.scalar()
    return {
        "status": "ok",
        "environment": settings.APP_ENV,
        "database": db_name,
    }
