"""认证模块专属 fixture"""

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture
async def auth_token(client: AsyncClient) -> str:
    """注册 + 登录，返回有效 access_token"""
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": "testuser",
            "email": "testuser@example.com",
            "password": "Test@123456",
        },
    )
    resp = await client.post(
        "/api/v1/auth/login",
        json={"username": "testuser", "password": "Test@123456"},
    )
    return resp.json()["access_token"]


@pytest.fixture
def auth_headers(auth_token: str) -> dict:
    """带 Bearer Token 的请求头"""
    return {"Authorization": f"Bearer {auth_token}"}


@pytest.fixture
async def second_user(client: AsyncClient) -> dict:
    """创建第二个用户，返回 {access_token, headers}"""
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": "user2",
            "email": "user2@example.com",
            "password": "Test@123456",
        },
    )
    resp = await client.post(
        "/api/v1/auth/login",
        json={"username": "user2", "password": "Test@123456"},
    )
    body = resp.json()
    token = body["access_token"]
    return {
        "access_token": token,
        "headers": {"Authorization": f"Bearer {token}"},
    }


@pytest.fixture
async def disabled_user_token(client: AsyncClient, db_session: AsyncSession) -> str:
    """创建一个 is_active=False 的用户并返回 access_token"""
    from app.core.security import create_access_token, get_password_hash
    from app.models.user import User

    user = User(
        username="disabled_user",
        email="disabled@test.com",
        hashed_password=get_password_hash("Test@123456"),
        is_active=False,
    )
    db_session.add(user)
    await db_session.commit()

    return create_access_token({"sub": str(user.id)})
