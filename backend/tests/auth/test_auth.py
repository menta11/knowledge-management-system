"""认证模块测试 — 25 个用例（18 可执行 + 7 skip）

测试文档：backend/tests/docs/01-认证模块.md
"""

import pytest
from httpx import AsyncClient

from app.main import app  # noqa: F401 — 部分测试需要直接操作 app

# ═══════════════════════════════════════════════════════════════════
# 2. 注册（POST /api/v1/auth/register）
# ════════════════════════════════════════���══════════════════════════


class TestRegister:
    """TC-AUTH-001 / 002 / 003(skip) / 004(skip)"""

    async def test_register_success(self, client: AsyncClient):
        """TC-AUTH-001 注册成功 — P0"""
        resp = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "newuser",
                "email": "newuser@example.com",
                "password": "Test@123456",
            },
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["username"] == "newuser"
        assert body["email"] == "newuser@example.com"
        assert body["is_active"] is True
        assert body["avatar_url"] is None
        assert "id" in body
        assert "hashed_password" not in body

    async def test_register_duplicate_username(self, client: AsyncClient):
        """TC-AUTH-002a 注册 — 用户名已存在 — P1"""
        # 先注册一个用户
        await client.post(
            "/api/v1/auth/register",
            json={
                "username": "testuser",
                "email": "testuser@example.com",
                "password": "Test@123456",
            },
        )
        # 用相同用户名再注册
        resp = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "testuser",
                "email": "another@example.com",
                "password": "Test@123456",
            },
        )
        assert resp.status_code == 400
        assert resp.json()["detail"] == "用户名或邮箱已被注册"

    async def test_register_duplicate_email(self, client: AsyncClient):
        """TC-AUTH-002b 注册 — 邮箱已存在 — P1"""
        await client.post(
            "/api/v1/auth/register",
            json={
                "username": "testuser",
                "email": "testuser@example.com",
                "password": "Test@123456",
            },
        )
        resp = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "newuser",
                "email": "testuser@example.com",
                "password": "Test@123456",
            },
        )
        assert resp.status_code == 400
        assert resp.json()["detail"] == "用户名或邮箱已被注册"

    @pytest.mark.skip(reason="RegisterRequest 无密码/用户名复杂度校验，待补 Pydantic validator")
    async def test_register_validation_errors(self, client: AsyncClient):
        """TC-AUTH-003 注册 — 参数校验失败 — P1 (skip)"""
        # 子场景：用户名过短
        resp = await client.post(
            "/api/v1/auth/register",
            json={"username": "ab", "email": "a@b.com", "password": "Test@123456"},
        )
        assert resp.status_code == 422

        # 子场景：密码缺特殊字符
        resp = await client.post(
            "/api/v1/auth/register",
            json={"username": "testuser", "email": "a@b.com", "password": "Test123456"},
        )
        assert resp.status_code == 422

    @pytest.mark.skip(reason="依赖 TC-AUTH-003 的密码校验实现")
    async def test_register_missing_fields(self, client: AsyncClient):
        """TC-AUTH-004 注册 — 缺少必填字段 — P1 (skip)"""
        resp = await client.post(
            "/api/v1/auth/register",
            json={},
        )
        assert resp.status_code == 422


# ═══════════════════════════════════════════════════════════════════
# 3. 登录（POST /api/v1/auth/login）
# ═══════════════════════════════════════════════════════════════════


class TestLogin:
    """TC-AUTH-005 / 006 / 007 / 008"""

    async def test_login_success(self, client: AsyncClient):
        """TC-AUTH-005 登录成功 — P0"""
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
        assert resp.status_code == 200
        body = resp.json()
        assert "access_token" in body
        assert "refresh_token" in body
        assert body["token_type"] == "bearer"
        # 响应不含 user 字段（TokenResponse 只有 token 相关字段）
        assert "user" not in body

    async def test_login_user_not_found(self, client: AsyncClient):
        """TC-AUTH-006 登录 — 用户名不存在 — P1"""
        resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "nouser", "password": "Test@123456"},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "用户名或密码错误"

    async def test_login_wrong_password(self, client: AsyncClient):
        """TC-AUTH-007 登录 — 密码错误 — P1"""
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
            json={"username": "testuser", "password": "WrongPassword@1"},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "用户名或密码错误"

    async def test_login_disabled_user(self, client: AsyncClient, db_session):
        """TC-AUTH-008 登录 — 账户被禁用 — P2"""
        from sqlalchemy import select

        from app.models.user import User

        # 注册用户
        await client.post(
            "/api/v1/auth/register",
            json={
                "username": "disabled_user",
                "email": "disabled@test.com",
                "password": "Test@123456",
            },
        )
        # 直接通过 db_session 禁用用户
        result = await db_session.execute(
            select(User).where(User.username == "disabled_user")
        )
        user = result.scalar_one()
        user.is_active = False
        await db_session.commit()

        resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "disabled_user", "password": "Test@123456"},
        )
        assert resp.status_code == 403
        assert resp.json()["detail"] == "账户已被禁用"


# ═══════════════════════════════════════════════════════════════════
# 4. 刷新 Token（POST /api/v1/auth/refresh）
# ═══════════════════════════════════════════════════════════════════


class TestRefresh:
    """TC-AUTH-009 / 010 / 011 / 012 / 023(skip) / 024(skip) / 025(skip)"""

    async def test_refresh_success(self, client: AsyncClient):
        """TC-AUTH-009 刷新 Token 成功 — P0"""
        # 注册 + 登录拿 refresh_token
        await client.post(
            "/api/v1/auth/register",
            json={
                "username": "testuser",
                "email": "testuser@example.com",
                "password": "Test@123456",
            },
        )
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "testuser", "password": "Test@123456"},
        )
        old_refresh = login_resp.json()["refresh_token"]

        resp = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": old_refresh},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert "access_token" in body
        assert "refresh_token" in body
        assert body["token_type"] == "bearer"
        # 新 token 可用于认证
        me_resp = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {body['access_token']}"},
        )
        assert me_resp.status_code == 200

    async def test_refresh_invalid_token(self, client: AsyncClient):
        """TC-AUTH-010 刷新 Token — 无效 — P1"""
        resp = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": "invalid.token.string"},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "无效的刷新令牌"

    async def test_refresh_expired_token(self, client: AsyncClient):
        """TC-AUTH-011 刷新 Token — 已过期 — P1"""
        import time

        from app.core.config import settings
        from app.core.security import create_refresh_token
        from jose import jwt

        # 注册一个用户拿到真实 user_id
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "testuser",
                "email": "testuser@example.com",
                "password": "Test@123456",
            },
        )
        user_id = reg.json()["id"]

        # 手动构造一个已过期的 refresh token（exp 在过去）
        from datetime import datetime, timedelta, timezone

        expired_payload = {
            "sub": user_id,
            "exp": datetime.now(timezone.utc) - timedelta(days=1),
            "type": "refresh",
        }
        expired_token = jwt.encode(
            expired_payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM
        )

        resp = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": expired_token},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "无效的刷新令牌"

    async def test_refresh_missing_token(self, client: AsyncClient):
        """TC-AUTH-012 刷新 Token — 缺少 token — P2"""
        resp = await client.post(
            "/api/v1/auth/refresh",
            json={},
        )
        assert resp.status_code == 422

    async def test_refresh_with_access_token_fails(self, client: AsyncClient, auth_token: str):
        """用 access_token（非 refresh 类型）去刷新应失败"""
        resp = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": auth_token},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "无效的刷新令牌"

    @pytest.mark.skip(reason="前端 Axios 拦截器行为，后端无特殊逻辑")
    async def test_token_auto_refresh_flow(self, client: AsyncClient):
        """TC-AUTH-023 Token 过期自动刷新流程 — P2 (skip)"""

    @pytest.mark.skip(reason="与 TC-AUTH-011 重复（均测试 refresh_token 过期）")
    async def test_all_tokens_expired_after_7_days(self, client: AsyncClient):
        """TC-AUTH-024 连续 7 天未访问后全部过期 — P3 (skip)"""

    @pytest.mark.skip(reason="当前无 Token 轮转/黑名单机制")
    async def test_reuse_rotated_refresh_token(self, client: AsyncClient):
        """TC-AUTH-025 重复使用已轮转的 refresh_token — P2 (skip)"""


# ═══════════════════════════════════════════════════════════════════
# 5. 获取当前用户信息（GET /api/v1/auth/me）
# ═══════════════════════════════════════════════════════════════════


class TestGetMe:
    """TC-AUTH-013 / 014 / 015 / 016"""

    async def test_get_me_success(self, client: AsyncClient, auth_headers: dict):
        """TC-AUTH-013 获取用户信息成功 — P0"""
        resp = await client.get("/api/v1/auth/me", headers=auth_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["username"] == "testuser"
        assert body["email"] == "testuser@example.com"
        assert body["is_active"] is True
        assert "id" in body

    async def test_get_me_no_token(self, client: AsyncClient):
        """TC-AUTH-014 获取用户信息 — 未携带 Token — P1"""
        resp = await client.get("/api/v1/auth/me")
        # HTTPBearer 无凭证时返回 403
        assert resp.status_code == 403

    async def test_get_me_invalid_token(self, client: AsyncClient):
        """TC-AUTH-015 获取用户信息 — Token 无效 — P1"""
        resp = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer invalid.token.string"},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "无效的认证令牌"

    async def test_get_me_expired_token(self, client: AsyncClient):
        """TC-AUTH-016 获取用户信息 — Token 过期 — P2"""
        from datetime import datetime, timedelta, timezone

        from jose import jwt

        from app.core.config import settings

        # 注册用户拿到真实 user_id
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "testuser",
                "email": "testuser@example.com",
                "password": "Test@123456",
            },
        )
        user_id = reg.json()["id"]

        # 构造一个已过期的 access token
        expired_payload = {
            "sub": user_id,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
            "type": "access",
        }
        expired_token = jwt.encode(
            expired_payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM
        )

        resp = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        )
        assert resp.status_code == 401
        assert resp.json()["detail"] == "无效的认证令牌"


# ═══════════════════════════════════════════════════════════════════
# 6. 更新用���信息（PUT /api/v1/auth/me）
# ═══════════════════════════════════════════════════════════════════


class TestUpdateMe:
    """TC-AUTH-017 / 018(skip) / 019"""

    async def test_update_me_success(self, client: AsyncClient, auth_headers: dict):
        """TC-AUTH-017 更新用户信息成功 — P1"""
        resp = await client.put(
            "/api/v1/auth/me",
            headers=auth_headers,
            json={
                "username": "newname",
                "email": "newemail@example.com",
                "avatar_url": "https://example.com/avatar.png",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["username"] == "newname"
        assert body["email"] == "newemail@example.com"
        assert body["avatar_url"] == "https://example.com/avatar.png"

    @pytest.mark.skip(reason="update_me 无唯一冲突检查，待补 409 逻辑")
    async def test_update_me_conflict_username(self, client: AsyncClient):
        """TC-AUTH-018 更新用户信息 — 用户名被占用 — P2 (skip)"""

    async def test_update_me_partial(self, client: AsyncClient, auth_headers: dict):
        """TC-AUTH-019 更新用户信息 — 部分更新 — P2"""
        resp = await client.put(
            "/api/v1/auth/me",
            headers=auth_headers,
            json={"avatar_url": "https://example.com/new_avatar.png"},
        )
        assert resp.status_code == 200
        body = resp.json()
        # 未传的字段保持原值
        assert body["username"] == "testuser"
        assert body["email"] == "testuser@example.com"
        assert body["avatar_url"] == "https://example.com/new_avatar.png"


# ═══════════════════════════════════════════════════════════════════
# 7. 修改密码（POST /api/v1/auth/change-password）
# ═══════════════════════════════════════════════════════════════════


class TestChangePassword:
    """TC-AUTH-020 / 021 / 022(skip)"""

    async def test_change_password_success(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-AUTH-020 修改密码成功 — P0"""
        resp = await client.post(
            "/api/v1/auth/change-password",
            headers=auth_headers,
            json={"old_password": "Test@123456", "new_password": "NewPass@654321"},
        )
        assert resp.status_code == 200
        assert resp.json()["detail"] == "密码修改成功"

        # 验证：旧密码登录失败
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "testuser", "password": "Test@123456"},
        )
        assert login_resp.status_code == 401

        # 验证：新密码登录成功
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "testuser", "password": "NewPass@654321"},
        )
        assert login_resp.status_code == 200

    async def test_change_password_wrong_old(
        self, client: AsyncClient, auth_headers: dict
    ):
        """TC-AUTH-021 修改密码 — 旧密码错误 — P1"""
        resp = await client.post(
            "/api/v1/auth/change-password",
            headers=auth_headers,
            json={"old_password": "WrongOldPass@1", "new_password": "NewPass@654321"},
        )
        assert resp.status_code == 400
        assert resp.json()["detail"] == "旧密码错误"

    @pytest.mark.skip(reason="ChangePasswordRequest 无新密码校验规则，待补 validator")
    async def test_change_password_weak_new(self, client: AsyncClient, auth_headers: dict):
        """TC-AUTH-022 修改密码 — 新密码不满足复杂度 — P2 (skip)"""
