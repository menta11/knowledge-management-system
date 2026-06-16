# 数据库设计（PostgreSQL）

## 表清单（13 张）

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户信息与认证 | id, username(UQ), email(UQ), hashed_password, avatar_url, is_active, **preferences(JSONB)** |
| `documents` | 文档核心表 | id, owner_id(FK→users), title, content(TEXT), content_type(ENUM), summary, parent_id(FK→self), is_public, version |
| `document_versions` | 文档版本历史 | id, document_id(FK), version_number, title, content, change_summary, created_by(FK→users), created_at |
| `tags` | 标签（用户隔离，AI生成） | id, name, owner_id(FK→users), color, description, usage_count; `(name, owner_id)` 复合唯一 |
| `document_tags` | 文档-标签关联（多对多） | document_id(FK), tag_id(FK) |
| `favorites` | 用户收藏（多对多） | user_id(FK), document_id(FK) |
| `knowledge_edges` | 知识图谱边 | id, source_id(FK→docs), target_id(FK→docs), relation_type(ENUM), weight, description |
| `ai_providers` | AI 提供商配置（用户隔离） | id, user_id(FK→users), name, provider_type, api_key(加密), base_url, is_chat_enabled, is_embedding_enabled, default_model, default_embedding_model, temperature, max_tokens, extra_config(JSONB) |
| `ai_provider_models` | 提供商可用模型（用户隔离） | id, provider_id(FK→ai_providers), user_id(FK→users), model_id, display_name, model_type(ENUM), is_available |
| `ai_conversations` | AI对话会话 | id, user_id(FK→users), title, provider_id(FK→ai_providers), model_name |
| `ai_messages` | AI对话消息 | id, conversation_id(FK), role(ENUM), content, tokens_used |
| `document_shares` | 文档分享权限 | id, document_id(FK), shared_by(FK→users), shared_with(FK→users), permission(ENUM), expires_at, created_at |
| `comments` | 文档评论（支持嵌套） | id, document_id(FK), user_id(FK), parent_id(FK→self), content, created_at, updated_at |

> **注意：** `documents.embedding` 使用 pgvector VECTOR 类型（不限维度），已启用。AI Provider 通过 `is_chat_enabled` / `is_embedding_enabled` 独立控制。

## ENUM 类型

- `content_type`: note, ai_chat, markdown, rich_text
- `relation_type`: related_to, depends_on, derived_from, contradicts, supports
- `permission`: view, comment, edit, admin
- `role (ai_messages)`: system, user, assistant
- `model_type (ai_provider_models)`: chat, embedding, multimodal

## 设计要点

- 标签为 VARCHAR 动态字符串，由 AI 分析文档后自动生成，非 ENUM
- 标签用户隔离：`tags.owner_id` + `(name, owner_id)` 复合唯一约束，不同用户可有同名标签
- **AI Provider 用户隔离**：`ai_providers.user_id` + `ai_provider_models.user_id`，每个用户独立配置自己的 AI 提供商；Chat/Embedding 互斥仅限同用户范围内
- documents.parent_id 自引用实现树状目录
- documents.embedding 使用 pgvector 支持语义搜索（已安装 v0.8.2）
- knowledge_edges 加权有向图实现知识关联
- document_versions 独立表保存完整版本历史；`created_by` 记录实际编辑人（非文档所有者）
- document_shares 含 `shared_by_user` / `shared_with_user` relationship 以预加载用户名
- comments.parent_id FK 无 `ondelete`，删除父评论时手动将子评论 `parent_id` 置 NULL
- comments.updated_at 含 `server_default` 和 `onupdate`
- ai_providers 存储加密 API Key，UI 可视化配置，无需手动改 .env
- users.preferences(JSONB) 存储用户个人设置（默认模型、系统提示词等）
- .env 仅用于系统首次启动的默认/回退配置
