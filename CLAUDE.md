# Knowledge Management System - 项目指南

## 项目概述

全能型知识管理系统，集个人知识库、团队协作、知识图谱、AI 智能助手于一体。小规模使用场景（非 SaaS），前后端分离架构。

## 技术栈

- **前端：** React 18 + TypeScript + Vite + Ant Design
- **后端：** Python 3.11+ / FastAPI
- **数据库：** PostgreSQL（含 pgvector 扩展、全文搜索）
- **���存：** Redis
- **ORM：** SQLAlchemy 2.0 + Alembic 迁移
- **AI：** 多模型支持（OpenAI / Claude / 本地模型统一接口）
- **认证：** JWT

## 架构决策

- **模块化单体**（Monolithic Modular），非微服务
- 四层架构：表现层 → 接口层 → 业务逻辑层 → 数据层
- API 版本化（`/api/v1/`）
- Service 层与路由分离，业务逻辑集中
- Pydantic Schema 与 ORM Model 分离

## 目录结构

```
knowledge-management-system/
├── frontend/                  # React SPA
│   └── src/
│       ├── api/               # API 请求封装
│       ├── components/        # 通用组件
│       ├── hooks/             # 自定义 Hooks
│       ├── layouts/           # 布局组件
│       ├── pages/             # 页面组件
│       ├── store/             # 状态��理
│       ├── styles/            # 全局样式
│       ├── types/             # TypeScript 类型定义
│       └── utils/             # 工具函数
├── backend/
│   └── app/
│       ├── core/              # 核心配置（DB、安全、依赖注入）
│       ├── models/            # SQLAlchemy ORM 模型
│       ├── schemas/           # Pydantic 请求/响应模型
│       ├── api/v1/            # API 路由（按模块）
│       ├── services/          # 业务逻辑层
│       └── main.py            # FastAPI 入口
├── migrations/                # Alembic 数据库迁移
├── docs/                      # 设计文档
├── docker-compose.yml         # 本地开发环境
└── README.md
```

## 五大核心模块

| 模块 | 职责 | API 前缀 |
|------|------|----------|
| 文档模块 | CRUD、版本管理、富文本存储 | `/api/v1/documents` |
| AI 模块 | 多模型对话、文档总结/标签生成 | `/api/v1/ai` |
| 图谱模块 | 知识关联、图谱可视化数据 | `/api/v1/graph` |
| 协作模块 | 分享、权限、评论 | `/api/v1/collaboration` |
| 搜索模块 | 全文搜索、语义搜索 | `/api/v1/search` |

## UI 设计基准

参考模板：三栏布局（88px 左侧图标+文字导航 + 中间内容区 + 300px 右侧 AI 助手面板）

- 左侧导航（88px）：知识库、AI 对话、标签、收藏、最近、图谱、设置（图标+文字，选中蓝色高亮）
- 中间区域：文档卡片列表 + 分类筛选 + 搜索 + 列表/网格切换
- 右侧面板：AI 助手（快捷提示 + 对话窗口）
- 设计风格：简洁现代、蓝白灰主调、卡片式、线性图标
- 顶部栏高度 56px，卡片圆角 10px，按钮圆角 8px

### Design Tokens

- 主色：`#3b82f6` / 悬停：`#2563eb`
- 背景：页面 `#fff` / 侧边栏 `#f8f9fa` / 面板 `#fafafa`
- 文字：主 `#1f2937` / 次 `#6b7280` / 辅助 `#9ca3af`
- 边框：`#e5e7eb`
- 标签色彩：AI蓝 `#dbeafe/#2563eb` / 技术绿 `#d1fae5/#059669` / 对话橙 `#ffedd5/#ea580c` / 模板紫 `#ede9fe/#7c3aed` / 默认灰 `#f3f4f6/#6b7280`

### 前端技术选型

- 状态管理：Zustand
- 路由：React Router v6
- HTTP：Axios + 拦截器（自动刷新 token）
- 编辑器：Tiptap（ProseMirror 内核）
- 图谱：react-force-graph-2d
- UI 库：Ant Design 5

## 数据库设计（PostgreSQL）

### 表清单（13 张）

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户信息与认证 | id, username(UQ), email(UQ), hashed_password, avatar_url, is_active, **preferences(JSONB)** |
| `documents` | 文档核心表 | id, owner_id(FK→users), title, content(TEXT), content_type(ENUM), summary, parent_id(FK→self), is_public, version, embedding(VECTOR) |
| `document_versions` | 文档版本历史 | id, document_id(FK), version_number, title, content, change_summary, created_by(FK→users) |
| `tags` | 标签（动态，AI生成） | id, name(UQ), color, description, usage_count |
| `document_tags` | 文档-标签关联（多对多） | document_id(FK), tag_id(FK) |
| `favorites` | 用户收藏（多对多） | user_id(FK), document_id(FK) |
| `knowledge_edges` | 知识图谱边 | id, source_id(FK→docs), target_id(FK→docs), relation_type(ENUM), weight, description |
| **`ai_providers`** | **AI 提供商配置** | id, name, provider_type, api_key(加密), base_url, is_enabled, default_model, default_embedding_model, temperature, max_tokens, extra_config(JSONB) |
| **`ai_provider_models`** | **提供商可用模型** | id, provider_id(FK→ai_providers), model_id, display_name, model_type(ENUM), is_available, last_checked_at |
| `ai_conversations` | AI对话会话 | id, user_id(FK→users), title, **provider_id(FK→ai_providers)**, model_name |
| `ai_messages` | AI对话消息 | id, conversation_id(FK), role(ENUM), content, tokens_used |
| `document_shares` | 文档分享权限 | id, document_id(FK), shared_by(FK), shared_with(FK), permission(ENUM), expires_at |
| `comments` | 文档评论（支持嵌套） | id, document_id(FK), user_id(FK), parent_id(FK→self), content |

### ENUM 类型

- `content_type`: note, ai_chat, markdown, rich_text
- `relation_type`: related_to, depends_on, derived_from, contradicts, supports
- `permission`: view, comment, edit, admin
- `role (ai_messages)`: system, user, assistant
- `model_type (ai_provider_models)`: chat, embedding, multimodal

### 设计要点

- 标签为 VARCHAR 动态字符串，由 AI 分析文档后自动生成，非 ENUM
- documents.parent_id 自引用实现树状目录
- documents.embedding 使用 pgvector 支持语义搜索
- knowledge_edges 加权有向图实现知识关联
- document_versions 独立表保存完整版本历史
- ai_providers 存储加密 API Key，UI 可视化配置，无需手动改 .env
- users.preferences(JSONB) 存储用户个人设置（默认模型、系统提示词等）
- .env 仅用于系统首次启动的默认/回退配置

## API 设计

### 认证机制

- **双 Token**：access_token（30分钟） + refresh_token（7天，httpOnly Cookie）
- 前端自动拦截 401 并静默刷新，用户无感知
- 只有连续 7 天未访问系统才需重新登录

### 分享权限（4 级递增）

| 权限 | 查看 | 评论 | 编辑 | 分享/删除 |
|------|:---:|:---:|:---:|:---:|
| view | ✅ | ❌ | ❌ | ❌ |
| comment | ✅ | ✅ | ❌ | ❌ |
| edit | ✅ | ✅ | ✅ | ❌ |
| admin | ✅ | ✅ | ✅ | ✅ |

### 端点总览（7 模块，42 端点）

**认证 `/api/v1/auth`（6个）：** register, login, refresh, me(GET/PUT), change-password

**文档 `/api/v1/documents`（9个）：** 列表, 创建, 详情, 更新, 删除, 版本列表, 特定版本, 收藏/取消, 树状目录

**标签 `/api/v1/tags`（5个）：** 列表, 创建, 更新, 删除, 标签下文档

**AI `/api/v1/ai`（10个）：** 对话列表, 创建对话, 删除对话, 消息历史, 发送消息(SSE流式), 总结文档, 生成标签, 对比文档, 发现关联, 可用模型列表

**图谱 `/api/v1/graph`（6个）：** 全图数据, 节点详情, 创建边, 更新边, 删除边, 统计

**协作 `/api/v1/collaboration`（9个）：** 分享, 文档分享列表, 修改权限, 取消分享, 分享给我的, 评论列表, 添加评论, 编辑评论, 删除评论

**搜索 `/api/v1/search`（4个）：** 全文搜索, 语义搜索, 自动补全, 最近访问

**设置 `/api/v1/settings`（需新增）：** AI提供商CRUD, 测试连接, 获取模型列表, 用户偏好设置

### 通用约定

- 分页：`?page=1&page_size=20`，返回 `{total, items, page, page_size}`
- 排序：`?sort_by=created_at&order=desc`
- 筛选：`?content_type=note&tag=AI`
- 认证头：`Authorization: Bearer {access_token}`

## AI 集成架构

### 三层设计

1. **Provider 适配器层**：BaseAIProvider 抽象基类，OpenAIAdapter / AnthropicAdapter / LocalModelAdapter 实现
2. **AI Service 层**：AIConversationService / AIActionService / EmbeddingService
3. **前端组件层**：ChatPanel / ModelSelector / MessageBubble / QuickPrompts

### 四大 AI 操作

1. **总结文档**（POST /ai/actions/summarize）：结构化摘要，可更新 summary 字段
2. **生成标签**（POST /ai/actions/tags）：自动分析内容生成标签，自动创建不存在的标签
3. **对比文档**（POST /ai/actions/compare）：两篇文档的差异分析报告
4. **发现关联**（POST /ai/actions/relate）：基于向量相似度推荐关联，用户确认后创建

### AI 模型扩展流程

设置页面 → AI 模型配置 → 添加新提供商 → 4步向导：选择类型 → 填写配置 → 测试连接 → 完成

支持 OpenAI / Anthropic / Google / DeepSeek / Ollama / OpenAI兼容 六种类型，无需改代码

## 开发约定

- Git 用户：menta11 <2696390864@qq.com>
- 目标仓库：GitHub

---

> 此文件随设计进度同步更新，最后更新：完整设计文档已编写（docs/superpowers/specs/2026-06-08-kms-design.md）
