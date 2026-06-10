"""测试数据工厂函数 — 所有工厂返回 dict，用于直接传入 API 请求"""

import uuid
from datetime import datetime, timedelta, timezone


def user_dict(**overrides) -> dict:
    """生成用户注册数据"""
    uid = uuid.uuid4().hex[:8]
    return {
        "username": f"user_{uid}",
        "email": f"user_{uid}@test.com",
        "password": "Test@123456",
        **overrides,
    }


def document_dict(owner_id: str | None = None, **overrides) -> dict:
    """生成文档创建数据"""
    uid = uuid.uuid4().hex[:8]
    return {
        "title": f"测试文档_{uid}",
        "content": f"这是测试文档 {uid} 的内容。",
        "content_type": "note",
        "is_public": False,
        "parent_id": None,
        **overrides,
    }


def tag_dict(**overrides) -> dict:
    """生成标签创建数据"""
    uid = uuid.uuid4().hex[:8]
    return {
        "name": f"标签_{uid}",
        "color": "#3b82f6",
        "description": f"测试标签 {uid}",
        **overrides,
    }


def share_dict(document_id: str, shared_with_id: str, permission: str = "view", **overrides) -> dict:
    """生成分享数据"""
    return {
        "document_id": document_id,
        "shared_with_id": shared_with_id,
        "permission": permission,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        **overrides,
    }


def comment_dict(document_id: str, **overrides) -> dict:
    """生成评论数据"""
    uid = uuid.uuid4().hex[:8]
    return {
        "document_id": document_id,
        "content": f"测试评论_{uid}",
        "parent_id": None,
        **overrides,
    }


def ai_provider_dict(**overrides) -> dict:
    """生成 AI 提供商配置数据"""
    return {
        "name": "Test Provider",
        "provider_type": "openai",
        "api_key": "sk-test-fake-key-1234567890",
        "base_url": "https://api.openai.com/v1",
        "is_enabled": True,
        "default_model": "gpt-4",
        "temperature": 0.7,
        "max_tokens": 4096,
        **overrides,
    }
