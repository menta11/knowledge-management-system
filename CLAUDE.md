# Knowledge Management System - 项目指南

## 项目概述

全能型知识管理系统，集个人知识库、团队协作、知识图谱、AI 智能助手于一体。小规模使用场景（非 SaaS），前后端分离架构。

## 开发命令

```bash
# 本地开发（推荐）

# 1. 配置环境变量
cp backend/.env.example backend/.env

# 2. 创建数据库（PostgreSQL 已安装并运行）
#    在 psql 中执行：
#    CREATE USER kms_user WITH PASSWORD 'kms_password';
#    CREATE DATABASE kms OWNER kms_user;

# 3. 安装后端依赖 + 数据库迁移
cd backend
pip install -r requirements.txt
alembic revision --autogenerate -m "描述"
alembic upgrade head

# 4. 启动后端
uvicorn app.main:app --reload --port 8000
# 后端 API 文档：http://localhost:8000/docs
# 健康检查：http://localhost:8000/health

# 5. 启动前端（另一个终端）
cd frontend && npm install && npm run dev
# 前端：http://localhost:5173（Vite 代理 /api → localhost:8000）

# Docker Compose（备选，需要 Docker 环境）
docker compose up -d
docker compose exec backend alembic upgrade head
```

## 技术栈

- **前端：** React 19 + TypeScript + Vite + Ant Design 6
- **后端：** Python 3.12 / FastAPI
- **数据库：** PostgreSQL 17（全文搜索；pgvector v0.8.2 已安装）
- **缓存：** Redis（已配置但未使用）
- **ORM：** SQLAlchemy 2.0 + Alembic 迁移
- **AI：** 多模型支持（GPT-5.5 / Claude Sonnet 6 / DeepSeek V4 / Gemini 3.5 Flash / Ollama 统一接口，1M 上下文）
- **认证：** JWT + bcrypt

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
│       ├── api/               # API 请求封装（8 模块 + Axios 拦截器）
│       ├── components/        # 通用组件（DocCard/TopBar/TagPill/AIPanel/editor/settings）
│       ├── hooks/             # 自定义 Hooks
│       ├── layouts/           # 布局组件（AppLayout/AuthLayout）
│       ├── pages/             # 页面组件（9 个完整业务页 + Login/Register）
│       ├── store/             # 状态管理（authStore/documentStore/aiStore/themeStore）
│       ├── styles/            # Design Tokens
│       ├── types/             # TypeScript 类型定义（9 文件）
│       └── utils/             # 工具函数
│   └── tests/                 # 前端单元测试（Vitest + RTL + MSW）
│       ├── setup.ts           # 全局 setup（jest-dom + matchMedia mock + MSW）
│       ├── msw-handlers.ts    # MSW 默认 API handlers
│       ├── msw-server.ts      # MSW server 实例
│       ├��─ test-utils.tsx     # renderWithProviders / renderWithRoutes
│       ├── factories.ts       # 测试数据工厂
│       └── auth/              # 登录注册测试（已完成）
│           ├── 01-登录注册.md  # 测试文档 v2.0
│           ├── Login.test.tsx  # 6 个用例
│           └── Register.test.tsx # 9 个用例
│   └── e2e/                   # E2E 测试（Playwright，详见 e2e/CLAUDE.md）
│       ├── pages/             # Page Object Model
│       ├── fixtures/          # 自定义 fixtures（自动 DB 清理 + POM 注入）
│       ├── helpers/           # DB 清理工具（pg 直连 kms_test）
│       └── auth/              # 登录注册 E2E（14 用例）
├── backend/
│   └── app/
│       ├── core/              # 核心配置（DB、安全、依赖注入）
│       ├── models/            # SQLAlchemy ORM 模型（13 张表）
│       ├── schemas/           # Pydantic 请求/响应模型
│       ├── api/v1/            # API 路由（按模块，8 个路由文件）
│       ├── services/          # 业务逻辑层（7 个 service + ai_providers/ 适配器层）
│       └── main.py            # FastAPI 入口
├── backend/tests/             # 测试（按模块子目录组织）
│   ├── conftest.py            # 全局 fixture（DB、session、client）
│   ├── factories.py           # 测试数据工厂函数
│   ├── auth/                  # 认证模块测试（已完成）
│   │   ├── conftest.py        # 认证专属 fixture（auth_token、second_user 等）
│   │   ├── test_auth.py       # 27 个用例（20 可执行 + 7 skip）
│   │   └── 01-认证模块.md     # 测试文档
│   ├── documents/             # 文档模块测试（已完成）
│   │   ├── conftest.py
│   │   ├── test_documents.py
│   │   ├── test_import.py
│   │   ├── test_parsers.py
│   │   └── 02-文档模块.md
│   └── ai/                    # AI 模块测试（已完成，2026-06-12）
│       ├── conftest.py        # MockAIAdapter + 对话/文档工厂 fixture
│       ├── test_conversations.py  # 对话管理 + 发送消息（14 用例）
│       ├── test_actions.py    # AI 操作（10 用例）
│       └── 04-AI模块.md       # 测试文档 v2.0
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
- 路由：React Router v7
- HTTP：Axios + 拦截器（自动刷新 token）
- 编辑器：Tiptap（ProseMirror 内核）
- 图谱：react-force-graph-2d
- UI 库：Ant Design 6

## 数据库设计（PostgreSQL）

### 表清单（13 张）

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `users` | 用户信息与认证 | id, username(UQ), email(UQ), hashed_password, avatar_url, is_active, **preferences(JSONB)** |
| `documents` | 文档核心表 | id, owner_id(FK→users), title, content(TEXT), content_type(ENUM), summary, parent_id(FK→self), is_public, version |
| `document_versions` | 文档版本历史 | id, document_id(FK), version_number, title, content, change_summary, created_by(FK→users) |
| `tags` | 标签（用户隔离，AI生成） | id, name, owner_id(FK→users), color, description, usage_count; `(name, owner_id)` 复合唯一 |
| `document_tags` | 文档-标签关联（多对多） | document_id(FK), tag_id(FK) |
| `favorites` | 用户收藏（多对多） | user_id(FK), document_id(FK) |
| `knowledge_edges` | 知识图谱边 | id, source_id(FK→docs), target_id(FK→docs), relation_type(ENUM), weight, description |
| `ai_providers` | AI 提供商配置 | id, name, provider_type, api_key(加密), base_url, is_enabled, default_model, temperature, max_tokens, extra_config(JSONB) |
| `ai_provider_models` | 提供商可用模型 | id, provider_id(FK→ai_providers), model_id, display_name, model_type(ENUM), is_available |
| `ai_conversations` | AI对话会话 | id, user_id(FK→users), title, provider_id(FK→ai_providers), model_name |
| `ai_messages` | AI对话消息 | id, conversation_id(FK), role(ENUM), content, tokens_used |
| `document_shares` | 文档分享权限 | id, document_id(FK), shared_by(FK), shared_with(FK), permission(ENUM), expires_at |
| `comments` | 文档评论（支持嵌套） | id, document_id(FK), user_id(FK), parent_id(FK→self), content |

> **注意：** `documents.embedding` 使用 pgvector VECTOR 类型（不限维度），已启用。AI Provider 通过 `is_chat_enabled` / `is_embedding_enabled` 独立控制。

### ENUM 类型

- `content_type`: note, ai_chat, markdown, rich_text
- `relation_type`: related_to, depends_on, derived_from, contradicts, supports
- `permission`: view, comment, edit, admin
- `role (ai_messages)`: system, user, assistant
- `model_type (ai_provider_models)`: chat, embedding, multimodal

### 设计要点

- 标签为 VARCHAR 动态字符串，由 AI 分析文档后自动生成，非 ENUM
- 标签用户隔离：`tags.owner_id` + `(name, owner_id)` 复合唯一约束，不同用户可有同名标签
- documents.parent_id 自引用实现树状目录
- documents.embedding 使用 pgvector 支持语义搜索（已安装 v0.8.2）
- knowledge_edges 加权有向图实现知识关联
- document_versions 独立表保存完整版本历史
- ai_providers 存储加密 API Key，UI 可视化配置，无需手动改 .env
- users.preferences(JSONB) 存储用户个人设置（默认模型、系统提示词等）
- .env 仅用于系统首次启动的默认/回退配置

## API 设计

### 认证机制

- **双 Token**：access_token（30分钟） + refresh_token（7天）
- 前端自动拦截 401 并静默刷新，用户无感知
- 密码哈希：直接使用 bcrypt（非 passlib，因 passlib 1.7.4 不兼容 bcrypt 5.x）

### 分享权限（4 级递增）

| 权限 | 查看 | 评论 | 编辑 | 分享/删除 |
|------|:---:|:---:|:---:|:---:|
| view | ✅ | ❌ | ❌ | ❌ |
| comment | ✅ | ✅ | ❌ | ❌ |
| edit | ✅ | ✅ | ✅ | ❌ |
| admin | ✅ | ✅ | ✅ | ✅ |

### 端点总览（8 模块，~50 端点）

**认证 `/api/v1/auth`（6个）：** register, login, refresh, me(GET/PUT), change-password

**文档 `/api/v1/documents`（9个）：** 列表, 创建, 详情, 更新, 删除, 版本列表, 特定版本, 收藏/取消, 树状目录

**标签 `/api/v1/tags`（5个）：** 列表, 创建, 更新, 删除, 标签下文档

**AI `/api/v1/ai`（11个）：** 对话列表, 创建对话, 删除对话, 消息历史, 发送消息(支持可选 `document_id`), 总结文档, 生成标签, 对比文档, 发现关联, **文档问答**, 可用模型列表

**图谱 `/api/v1/graph`（6个）：** 全图数据, 节点详情, 创建边, 更新边, 删除边, 统计

**协作 `/api/v1/collaboration`（9个）：** 分享, 文档分享列表, 修改权限, 取消分享, 分享给我的, 评论列表, 添加评论, 编辑评论, 删除评论

**搜索 `/api/v1/search`（4个）：** 全文搜索, 语义搜索, 自动补全, 最近访问

**设置 `/api/v1/settings`（6个）：** AI提供商CRUD, 测试连接, 获取模型列表, 用户偏好设置

### 通用约定

- 分页：`?page=1&page_size=20`，返回 `{total, items, page, page_size}`
- 排序：`?sort_by=created_at&order=desc`
- 筛选：`?content_type=note&tag=AI`
- 认证头：`Authorization: Bearer {access_token}`

## AI 集成架构

### 三层设计

1. **Provider 适配器层**（`services/ai_providers/`）：`BaseAIProvider` 抽象基类，3 个适配器实现
   - `OpenAICompatibleProvider` — 覆盖 openai / deepseek / ollama / openai_compatible
   - `AnthropicProvider` — Anthropic Claude（system prompt 独立参数处理）
   - `GoogleProvider` — 继承 OpenAICompatibleProvider，使用 Google OpenAI 兼容端点
2. **AI Service 层**（`services/ai_service.py`）：对话管理 + 五大 AI 操作（总结/标签/对比/关联/问答）
3. **前端组件层**：ChatPanel / ModelSelector / MessageBubble / QuickPrompts

### Provider 工厂与解析

- `create_provider(provider_orm)` — 根据 `provider_type` 查 `PROVIDER_MAP` 创建适配器
- `get_provider_for_conversation(db, conv)` — 优先对话关联的 provider，回退到首个已启用
- `get_default_adapter(db)` — 获取默认适配器（用于 AI action 函数）

### 上下文窗口

- 所有主流模型（GPT-5.5 / Claude Sonnet 6 / DeepSeek V4 / Gemini 3.5 Flash）上下文均为 **1M tokens**
- 代码中 `MAX_CONTEXT_CHARS = 1,000,000`，文档内容不截断
- 对话历史加载最近 **200 条**消息
- 模型输出上限默认 **16384 tokens**

### 默认模型版本

| Provider 类型 | Chat 默认模型 | Embedding 默认模型 |
|--------------|-------------|-------------------|
| OpenAI | `gpt-5.5` | `text-embedding-3-small` |
| Anthropic | `claude-sonnet-6-20260514` | 不支持 |
| DeepSeek | `deepseek-v4` | 不支持 |
| Google | `gemini-3.5-flash` | `text-embedding-004` |
| Ollama | `llama3`（本地） | — |
| OpenAI 兼容 | `gpt-3.5-turbo` | 由用户指定 |
| 硅基流动 | `Qwen/Qwen2.5-7B-Instruct` | `BAAI/bge-m3` |

> **Chat/Embedding 分离：** 每个 Provider 有独立的 `is_chat_enabled` / `is_embedding_enabled` 开关。设置页拆为两个子区，各自唯一启用，互不干扰。

### 五大 AI 操作

1. **总结文档**（POST /ai/actions/summarize）：结构化摘要，自动回填 `document.summary`
2. **生成标签**（POST /ai/actions/tags）：LLM 分析内容生成标签，自动创建不存在的 Tag 并关联
3. **对比文档**（POST /ai/actions/compare）：两篇文档的差异分析报告
4. **发现关联**（POST /ai/actions/relate）：LLM 推荐关联文档（简单版，无需 embedding）
5. **文档问答**（POST /ai/actions/ask）：基于单篇文档内容的无状态问答（不写入对话历史）

### AI 模型扩展流程

设置页面 → AI 模型配置 → 添加新提供商 → 4步向导：选择类型 → 填写配置 → 测试连接 → 完成。启用任意 Provider 时自动禁用其他（互斥），始终保持仅一个活跃 Provider。

支持 OpenAI / Anthropic / Google / DeepSeek / Ollama / OpenAI兼容 六种类型，无需改代码

### 路由层错误处理

AI 操作端点统一异常映射：`ProviderNotConfiguredError` → 503 / `ValueError` → 404 / `ConnectionError` → 503 / `RuntimeError` → 502

## 实现状态

### 后端

- ✅ 13 张表 ORM 模型 + 数据库迁移已生成并执行
- ✅ 8 个路由模块、~50 个端点（完整 CRUD + 版本管理 + 收藏 + 分享 + 评论）
- ✅ JWT 双 Token 认证（bcrypt 直接调用 + access/refresh）
- ✅ 错误消息中文化（auth.py + dependencies.py，2026-06-10）
- ✅ 全文搜索（PostgreSQL `plainto_tsquery`）
- ✅ AI Provider 适配器层（BaseAIProvider + OpenAI/Anthropic/Google 适配器 + 工厂函数）
- ✅ AI 服务方法（对话、总结、���签、对比、关联）已接入真实 Provider
- ✅ Provider 测试连接 + 获取模型列表已接入真实 API
- ✅ 语义搜索已实现（pgvector cosine_distance + 前端"关键词/语义"切换）
- ✅ Embedding 自动生成（创建/编辑文档时自动调用 Provider）
- ✅ Chat/Embedding 模型分离（is_chat_enabled / is_embedding_enabled，设置页两个子区）
- ✅ 图谱模块权限修复（get_node_network 所有权检查 + 边操作权限验证）
- ✅ 图谱前端修复（孤立节点显示 + 标题替代UUID + 全屏/导出/手动关联/编辑关联）
- ✅ 知识图谱 AI 自动关联（Embedding 余弦相似度 + LLM 推断关系类型）
- ⚠️ Redis 已配置但未使用
- ✅ 文档导入（POST /documents/import + 7 种格式解析器注册表 + 自动 AI 打标签，2026-06-10）
- ✅ 文档列表标签筛选（GET /documents?tag=xxx + join document_tags，2026-06-10）
- ✅ content_type ENUM 扩充至 10 个值（+ pdf/docx/xlsx/pptx/html/plain_text，2026-06-10）

### 前端

- ✅ 路由 + 布局（AppLayout/Sidebar + AuthLayout）
- ✅ TypeScript 类型定义（`types/` 目录，与后端 schema 对应）
- ✅ Axios API 层（`api/` 目录，8 个模块 + 401 自动刷新拦截器）
- ✅ 401 拦截器公开端点白名单（`/auth/login`、`/auth/register` 的 401 直接抛出不触发刷新）
- ✅ Vite 代理（`/api` → `http://localhost:8000`）
- ✅ Zustand 状态管理（authStore + documentStore + aiStore）
- ✅ 登录注册页面（Ant Design Form + 表单验证）
- ✅ 路由守卫（ProtectedRoute/GuestRoute）
- ✅ Ant Design 6 主题配置（主色 `#3b82f6`）
- ✅ 知识库页面（搜索/筛选/列表网格切换/分页/新建文档/右侧 AI 面板）
- ✅ 文档编辑器（Tiptap 富文本 + 工具栏 + 标签管理 + 右侧面板 AI/关联/版本 Tab + 自动保存）
- ✅ AI 对话页面（对话列表 + 消息气泡 + 模型选择 + Enter 发送）
- ✅ 知识图谱页面（react-force-graph-2d 力导向图 + 浮动工具栏/图例/筛选/节点详情）
- ✅ 设置页面（AI Provider 配置 + 个人资料 + 密码安全 + 外观主题 4 个 Tab，其余 2 个占位。暗色模式适配。2026-06-15）
- ✅ 标签页面（标签卡片网格 + 创建/编辑/删除 + 标签下文档列表）
- ✅ 收藏/最近/分享给我的页面（复用 DocCard 组件）
- ✅ **文档对话互通**：AIPanel 功能化 — 知识库页右侧 AI 面板可自由对话、快捷提示引用文档、与 AI 对话页对话互通（2026-06-12）
- ✅ **对话支持文档引用**：`send_message` API 支持可选 `document_id`，对话中可引用具体文档（后端加载文档内容注入 system prompt，2026-06-12）
- ✅ 文档导入（ImportDocumentsModal + 拖拽多选 + 逐篇进度 + 汇总 toast，2026-06-10）
- ✅ 知识库页标签筛选芯片（替换 content_type 筛选，2026-06-10）
- ✅ 创建 Modal 去掉手动类型选择（content_type 改为自动标记，2026-06-10）
- ✅ Sidebar 增强（用户头像 + 退出登录）

### 测试

**后端测试：**
- ✅ 测试基础设施（PostgreSQL + asyncpg + NullPool，`kms_test` 测试库）
- ✅ 认证模块测试完成（27 用例：20 passed + 7 skipped，`tests/auth/`）
- ✅ 文档模块测试完成（93 用例：87 passed + 6 skipped，`tests/documents/`，含收藏模块修复，2026-06-12）
- ✅ 标签模块测试完成（25 用例：22 passed + 3 skip，`tests/tags/`）
- ✅ AI 模块测试完成（27 用例：24 passed + 3 skipped，`tests/ai/`，2026-06-12）
- ✅ 设置模块测试完成（21 用例：19 passed + 2 skipped，`tests/settings/`，2026-06-15）
- ✅ 图谱模块测试完成（30 用例：27 passed + 3 skipped，`tests/graph/`，2026-06-16）
- ✅ 搜索模块测试完成（25 用例：23 passed + 2 skipped，`tests/search/`，2026-06-16）
- ⚠️ 最后 1 个模块测试待编写（collaboration）

**前端单元测试：**
- ✅ 测试基础设施（Vitest + RTL + MSW + jsdom，`frontend/tests/`）
- ✅ 登录注册测试完成（15 用例全部 passed，`tests/auth/`）
- ✅ 文档模块测试完成（30 用例：29 passed + 1 skipped，`tests/documents/`）
- ✅ 标签页面测试完成（13 用例：12 passed + 1 skip，`tests/tags/`）
- ✅ AI 对话页面测试完成（14 用例，`tests/ai/`，2026-06-12）
- ✅ 收藏与最近页面测试完成（6 用例全部 passed，`tests/favorites/`，2026-06-12）
- ✅ 设置页面测试完成（17 用例：15 passed + 2 skip，`tests/settings/`，2026-06-15）
- ✅ 知识图谱页面测试完成（15 用例：12 passed + 3 skip，`tests/graph/`，2026-06-16）
- ✅ 搜索模块测试完成（4 用例全部 passed，`tests/search/`，2026-06-16）

**E2E 测试（Playwright）：**
- ✅ 测试基础设施（Playwright + Chromium + POM 模式 + pg 直连 kms_test 清理，`frontend/e2e/`）
- ✅ 登录注册 E2E 完成（14 用例全部 passed）
- ⚠️ 其余模块 E2E 待编写
- 📖 详细指南见 `frontend/e2e/CLAUDE.md`

**测试目录结构（前后端对称，按模块子目录组织）：**
```
backend/tests/
├── conftest.py          # 全局 fixture（DB、session、client、数据清零）
├── factories.py         # 全局工厂函数
├── auth/                # 认证模块（已完成）
│   ├── conftest.py      # 认证专属 fixture
│   ├── test_auth.py     # 27 用例
│   └── 01-认证模块.md   # 测试文档
└── documents/           # 文档模块（已完成）
    ├── conftest.py      # 文档专属 fixture（auth_headers, second_user, tagged_docs 等）
    ├── test_documents.py # CRUD + 列表 + 版本 + 收藏 + 树状目录（44 用例）
    ├── test_import.py   # 导入端点 + 标签筛选（10 用例）
    ├── test_parsers.py  # 全格式解析器（36 用例）
    └── 02-文档模块.md   # 测试文档 v2.0
└── tags/                 # 标签模块（已完成）
    ├── conftest.py      # 标签专属 fixture（auth_headers, sample_tag, tag_with_docs 等）
    ├── test_tags.py     # CRUD + usage_count 联动 + 文档列表（25 用例）
    └── 03-标签模块.md   # 测试文档 v2.0
└── settings/             # 设置模块（已完成，2026-06-15）
    ├── conftest.py      # 设置专属 fixture（auth_headers, sample_provider, MockProviderAdapter 等）
    ├── test_settings.py # Provider CRUD + 互斥 + 连接测试 + 模型获取（21 用例）
    └── 06-设置模块.md   # 测试文档 v2.0
└── graph/                 # 图谱模块（已完成，2026-06-16）
    ├── conftest.py      # 图谱专属 fixture（auth_headers, second_user, connected_docs 等）
    ├── test_graph.py    # 7 端点 + 权限 + auto-relate（30 用例）
    └── 05-图谱模块.md   # 测试文档 v2.0
└── search/                # 搜索模块（已完成，2026-06-16）
    ├── conftest.py      # 搜索专属 fixture（auth_headers, second_user, fulltext_docs 等）
    ├── test_search.py   # 全文搜索 + 语义 + 补全 + 最近访问（25 用例）
    └── 07-搜索模块.md   # 测试文档 v2.0

frontend/tests/
├── setup.ts             # 全局 setup（jest-dom + matchMedia + ResizeObserver mock + MSW）
├── msw-handlers.ts      # MSW 默认 API handlers（认证 + 文档 + 标签 + AI + 图谱）
├── msw-server.ts        # MSW server 实例
├���─ test-utils.tsx       # renderWithProviders / renderWithRoutes / renderWithRouteMatch
├── factories.ts         # 测试数据工厂（用户 + 文档 + 标签 + 版本 + 导入响应）
├── auth/                # 登录注册（已完成）
│   ├── 01-登录注册.md   # 测试文档 v2.0
│   ├── Login.test.tsx   # 6 用例
│   └── Register.test.tsx # 9 用例
└── documents/           # 文档模块（已完成）
    ├── 02-知识库与编辑器.md # 测试文档 v2.0（29 用例覆盖）
    ├── KnowledgeBase.test.tsx  # 知识库页面（13 用例）
    ├── DocumentEditor.test.tsx # 文档编辑器（10 用例）
    └── ImportDocumentsModal.test.tsx # 导入 Modal（7 用例）
└── tags/                 # 标签页面（已完成）
    ├── 03-标签页面.md     # 测试文档 v2.0（13 用例覆盖）
    └── Tags.test.tsx     # 列表 + CRUD Modal + 文档列表（13 用例）
└── ai/                    # AI 对话页面（已完成，2026-06-12）
    ├── 04-AI对话.md       # 测试文档 v2.0（14 用例，含差异对比）
    └── AIChat.test.tsx   # 对话列表 + 消息 + 发送 + 模型 + 文档引用（14 用例）
└── favorites/            # 收藏与最近（已完成，2026-06-12）
    ├── 05-收藏与最近.md   # 测试文档 v2.0（6 用例）
    ├── Favorites.test.tsx # 收藏页面（4 用例）
    └── Recent.test.tsx    # 最近页面（2 用例）
└── settings/              # 设置页面（已完成，2026-06-15）
    ├── 06-设置页面.md     # 测试文档 v2.0（19 用例）
    └── Settings.test.tsx  # 4 个 Tab 覆盖（17 用例：15 passed + 2 skip）
└── graph/                  # 知识图谱页面（已完成，2026-06-16）
    ├── 07-知识图谱.md     # 测试文档 v2.0（14 用例）
    ├── KnowledgeGraph.test.tsx   # 图谱页面（7 用例 + 2 skip）
    ├── CreateEdgeModal.test.tsx  # 创建关联弹窗（2 用例）
    └── ManageEdgesModal.test.tsx # 管理关联弹窗（2 用例 + 1 skip）
└── search/                 # 搜索 API（已完成，2026-06-16）
    ├── 08-搜索.md         # 测试文档 v2.0（4 用例）
    └── Search.test.tsx    # semantic + suggestions API 集成
```

**运行测试：**
```bash
# 后端测试
cd backend
pip install freezegun                # 安装测试依���
pytest tests/auth/ -v                # 单个模块
pytest tests/documents/ -v           # 单个模块
pytest tests/tags/ -v                # 单个模块
pytest -v                            # 全部
pytest -v -rs                        # 含跳过统计

# 前端单元测试
cd frontend
npm run test                         # 全部（vitest run）
npm run test:watch                   # 监听模式
npx vitest tests/auth/ -v            # 单个模块
npx vitest tests/documents/ -v      # 单个模块
npx vitest tests/tags/ -v            # 单个模块
npx vitest tests/ai/ -v              # 单个模块

# E2E 测试（需要前后端运行中，后端指向 kms_test）
cd frontend
npm run test:e2e                     # 全部 E2E
npx playwright test e2e/auth/ -v     # 单个模块
npx playwright test --headed         # 可视化浏览器
```

### 已修复的代码问题

- `models/ai_conversation.py` — 缺少 `ForeignKey` 导入
- `models/ai_provider.py` — 缺少 `ForeignKey`、`Enum` 导入
- `schemas/search.py` — 缺少 `BaseModel` 导入
- `requirements.txt` — 缺少 `email-validator`（Pydantic `EmailStr` 依赖，2026-06-10 已补 `email-validator==2.*`）
- `migrations/env.py` — 缺少模型导入导致 autogenerate 生成空迁移（已添加 `import app.models`）
- `core/security.py` — passlib 1.7.4 不兼容 bcrypt 5.x，改用 bcrypt 直接调用
- `models/document.py` — 暂时注释 embedding 列（pgvector 扩展未安装）

**近期修复（2026-06-10 验证轮，commit `e45256c`）：**
- 文档列表搜索接通：`/documents` 加 `search` 参数（ilike title/content），`documentStore` 透传 `filters.search`
- 文档 AI 问答：新增 `POST /ai/actions/ask` 无状态问答端点，`EditorSidePanel` AI Tab 由 summarize 改为真实问答
- 无 Provider 错误码：新增 `ProviderNotConfiguredError`，`get_default_provider` 改抛它，映射为 503（原误为 404）
- `App.tsx` 启动时调用 `loadUser`：修复刷新后 `user` 为 null、侧边栏头像 fallback

**2026-06-10 认证测试轮：**
- 错误消息中文化：`auth.py`（7 处）+ `dependencies.py`（4 处）英→中
- `change-password` 响应格式统一：`{"message": ...}` → `{"detail": ...}`
- 测试基础设施重写：SQLite → PostgreSQL + asyncpg + NullPool（解决跨 event loop 冲突）
- 认证模块测试文档重设计（v2.0）：基于实际代码，混合策略（18 可执行 + 7 skip）
- 测试目录按模块子目录组织：`tests/auth/`、`tests/documents/`、`tests/tags/` 等

**2026-06-10 前端测试轮：**
- 前端测试基础设施搭建：Vitest + RTL + MSW + jsdom（`frontend/tests/`）
- 登录注册测试完成：15 用例全部 passed（Login 6 + Register 9）
- 修复 401 拦截器 bug：`client.ts` 新增公开端点白名单（`/auth/login`、`/auth/register`），登录/注册失败的 401 不再触发 token 刷新和页面跳转
  - **澄清**：此前文档/接手记录里的「UI 登录后弹回登录页（无报错）」实为误判——真正症状是「登录失败时无错误提示」（拦截器劫持失败响应触发整页刷新，Login 组件 catch 来不及执行）；登录成功一直能正常拿到 token 并跳转文档页。本条即该问题的根因修复
- 前端测试文档 v2.0：基于实际代码重设计（`frontend/tests/auth/01-登录注册.md`）

**2026-06-10 Playwright E2E 测试轮：**
- E2E 测试基础设施搭建：Playwright + Chromium + POM 模式 + pg 直连 `kms_test`（`frontend/e2e/`）
- 登录注册 E2E 测试完成：14 用例全部 passed（Login 6 + Register 8）
- 自定义 fixture：每条用例自动 TRUNCATE 测试库，保证隔离
- 详细指南：`frontend/e2e/CLAUDE.md`

**2026-06-10 文档导入 + AI 自动打标签轮：**
- 后端：解析器注册表（6 种格式：txt/md/docx/pdf/xlsx+pptx/html）+ `POST /documents/import` 端点
- 导入后同步自动 AI 打标签（复用 generate_tags）；无 Provider 时跳过并提示
- content_type ENUM 扩充至 10 个值（pdf/docx/xlsx/pptx/html/plain_text），改为自动格式标记
- 移除了手动类型选择（创建 Modal 去掉 Select；导入按扩展名自动设）
- 知识库��筛选条从 content_type 芯片改为标签芯片（tagsApi.list + 标签点击筛选）
- 后端 46 用例 + 前端 18 用例全部 passed（解析器单测、导入集成、标签筛选、ImportDocumentsModal）

**2026-06-11 前端文档模块测试轮：**
- 前端文档模块测试重写：30 用例（29 passed + 1 skipped），合并原始 02+03 规格文档 + 设计文档
- 测试文件整合：ImportDocumentsModal.test.tsx 重写（3→7 用例）+ 新增 KnowledgeBase.test.tsx（13 用例）+ DocumentEditor.test.tsx（10 用例）
- 测试基础设施增强：factories.ts 新增文档/标签工厂 + msw-handlers.ts 全面扩充 + test-utils.tsx 新增 renderWithRouteMatch + setup.ts 新增 ResizeObserver mock
- 测试文档 v2.0 基于实际代码重写（`frontend/tests/documents/02-知识库与编辑器.md`）
- **Bug 修复**：`import_service.py` 新增 `ConnectionError` / `RuntimeError` catch（AI 连接失败时文档已入库却报"导入失败"的误判）+ `ImportDocumentsModal.tsx` 透传后端 message 到文件列表和汇总 toast

**2026-06-12 AI 面板功能化轮：**
- AIPanel 重写：从纯展示空壳改为功能完整的 AI 对话面板（集成 `useAIStore`，自由对话 + 快捷提示 + 文档选择器）
- `send_message` API 新增可选 `document_id` 参数，后端加载文档内容注入 system prompt
- AIChat 输入区新增 📎 文档引用按钮，对话中可引用文档
- AIPanel 和 AIChat 共享 Zustand store，对话互通（AIPanel 新建对话 → AIChat 左侧列表可见）
- 快捷提示交互流程：点击 → 立即显示"AI 思考中" + 文档选择器 → 选文档 → 调用对应 API → 结果写入对话
- Bug 修复：`delete_conversation` 先删消息再删对话（修复 FK 约束导致的"删除失败"）
- Bug 修复：`generate_tags` prompt 优化 —— 限制 2-3 个标签 + 优先复用已有标签 + 全量展示已有标签列表
- 后端测试 101 passed, 15 skipped；前端测试 44 passed, 1 skipped

**2026-06-12 标签模块测试轮：**
- 后端标签模块测试重写：25 用例（22 passed + 3 skip），基于原始规格 `03-标签模块.md` v1.0 与实际代码对齐差异
- 新增测试文件：`tests/tags/conftest.py`（5 个 fixture）+ `tests/tags/test_tags.py`（6 个 Test Class，25 用例）
- 测试文档 v2.0：`tests/tags/03-标签模块.md`，含差异对比表（10 项规格 vs 代码差异）
- 3 个 SKIP 用例：TagCreate 无 min_length/max_length 校验 + update_tag 无名称冲突检查
- 全部已有测试无回归：认证 27 + 文档 89 + 标签 22 = 138（+18 skip）

**2026-06-12 前端标签页面测试轮：**
- 前端标签页面测试重写：13 用例（12 passed + 1 skip），基于原始规格 `07-标签页面.md` v1.0 与实际代码对齐差异
- 测试基础设施增强：`msw-handlers.ts` 补全标签 CRUD handler（POST/PUT/DELETE/GET-by-id）
- 测试文档 v2.0：`frontend/tests/tags/03-标签页面.md`，含差异对比表（8 项规格 vs 代码差异）
- 1 个 SKIP 用例：删除确认弹窗（Modal.confirm 静态方法 jsdom 不可测 → 移交 E2E）
- 所有已有测试无回归：前端 62 passed + 2 skip（认证 15 + 文档 29 + 标签 12 + 收藏与最近 6）

**2026-06-12 收藏模块修复轮：**
- 后端收藏修复：`GET /documents?favorited=true` 筛选 + `DocumentResponse.is_favorited` 字段 + `toggle_favorite` 加存在性/可见性检查（→ 404 / 403）+ 清理 ORM 冗余 relationship
- 后端最近访问修复：新增 `document_views` 表 + `get_recent` 按实际浏览时间排序 + `GET /documents/{id}` 自动记录浏览
- DocCard 优化：星标按需渲染（`{onToggleFavorite && (...)}`）+ 时间改为 `viewed_at`
- 前端收藏/最近接入真实数据：收藏页 `favorited=true` 筛选 + `is_favorited` 字段替代硬编码 + 最近页 `viewed_at` 时间
- 后端测试 157 passed、16 skipped；前端测试 62 passed、2 skipped

**2026-06-15 设置模块功能补全轮：**
- 后端修复：`PUT /auth/me` 唯一性检查（用户名/邮箱冲突 → 409）+ preferences 浅合并 + `get_current_user` 增加 `is_active` 检查
- 后端修复：`dependencies.py` 与 `auth.py` 的 `get_db` import 统一（修复双 session 导致改密码不生效的 Bug）
- 后端修复：AI Provider 启用互斥——启用一个时自动禁用其他所有
- 前端新增：ProfilePanel（修改用户名/邮箱/头像）+ SecurityPanel（修改密码）+ AppearancePanel（浅色/深色/跟随系统主题切换）
- 前端新增：暗色模式——Ant Design `darkAlgorithm` + CSS 变量暗色覆盖 + `themeStore` Zustand 状态管理 + 全站硬编码颜色（~30 处）替换为 CSS 变量
- 前端重构：Settings.tsx 提取 AIProviderPanel/PlaceholderPanel，路由壳化
- authStore 增强：新增 `updateUser` / `changePassword` action
- 后端测试 157 passed、16 skipped（零回归）；前端 TS 零编译错误
- ⚠️ 设置模块后端测试待编写

**2026-06-15 标签用户隔离修复：**
- 安全修复：标签从全局共享改为用户隔离。`tags` 表加 `owner_id` FK + `(name, owner_id)` 复合唯一约束
- `GET /tags` → 只返回当前用户的标签；`PUT/DELETE /tags/{id}` → 校验所有权
- `GET /documents/{doc_id}` → 加所有权校验（之前遗漏）
- 6 个 AI 操作端点（summarize/tags/compare/relate/ask/send_message）→ 加文档所有权校验
- `generate_tags` → 限定当前用户标签范围 + 创建标签带 `owner_id`
- `import_service` → `generate_tags` 传入 `owner_id`
- `document_service.list_documents` tag 筛选 → 加 `Tag.owner_id` 条件
- 新增 Alembic 迁移 `e8f9a0b1c2d3_add_owner_id_to_tags`
- 标签模块测试 30 用例（27 passed + 3 skip），新增 5 个跨用户隔离测试（TC-TAG-024~028）

**2026-06-15 pgvector 语义搜索 + 图谱修复 + Chat/Embedding 分离（commit `9993dc1`）：**
- pgvector v0.8.2 编译安装，documents.embedding 列启用
- semantic_search 从占位符改为真实向量搜索（cosine_distance）
- Embedding 自动生成管道（创建/编辑文档时自动调用 Provider）
- Chat/Embedding 模型分离：is_chat_enabled / is_embedding_enabled 独立开关
- 设置页拆为 Chat 模型配置 + Embedding 模型配置两个子区
- 图谱模块权限修复：get_node_network 所有权检查 + 边操作权限验证
- 图谱前端修复：孤立节点显示 + 标题替代UUID + 全屏/导出/手动关联/编辑关联
- 重复边改为三重唯一（source+target+relation_type）
- 硅基流动接入（BAAI/bge-m3，1024维） + 回填脚本
- 知识图谱 AI 自动关联（POST /graph/auto-relate + 前端「AI 发现关联」按钮）

**2026-06-15 设置模块后端测试（commit 待提交）：**
- 新建 `tests/settings/` 目录，参照 `tests/tags/` 模式
- 测试文档 v2.0（`06-设置模块.md`）：20 用例（18 可执行 + 2 skip），含 12 项规格 vs 代码差异对比
- conftest.py：auth_headers + sample_provider/second_provider 工厂 + MockProviderAdapter（monkeypatch）
- test_settings.py：6 个 Test Class 按端点分组，覆盖 Provider CRUD + Chat/Embedding 互斥 + 连接测试(mock) + 模型获取(mock)
- 21 用例：19 passed + 2 skipped（temperature/max_tokens 缺 Pydantic validator）
- 全量回归：183 passed + 18 skipped（零回归）

**2026-06-15 设置模块前端测试：**
- 新建 `frontend/tests/settings/` 目录
- 测试文档 v2.0（`06-设置页面.md`）：19 用例（17 可执行 + 2 skip），含 8 项规格 vs 代码差异对比
- MSW handlers：补全设置 API（GET/POST/PUT/DELETE /providers + test + models）+ PUT /auth/me + POST /auth/change-password
- factories.ts：新增 `mockProviderResponse()` 工厂函数
- Settings.test.tsx：6 个 describe 块覆盖 Settings 页面 Tab 导航 + AI 模型配置 + 个人资料 + 密码安全 + 外观主题 + 占位面板
- 17 用例：15 passed + 2 skipped（Modal 关闭 + Input.Password change 事件在 jsdom 不可靠）
- 全量回归：93 passed + 4 skipped（零回归）

## 待实现功能

- **SSE 流式对话**：`chat_stream` 接口已就绪，需新增 SSE 端点 + 前端 EventSource 接收
- **Redis 缓存集成**
- **分享与评论功能**：文档分享 Modal + 评论组件（前端 API 已就绪，UI 待补）
- **密码复杂度校验**：`RegisterRequest` / `ChangePasswordRequest` 无校验（≥ 8 位 + 大小写 + 数字 + 特殊字符），待补 Pydantic validator
- **用户名格式校验**：`RegisterRequest` 无校验（3-50 字符 + 字母数字下划线），待补 validator
- ✅ ~~唯一冲突检查~~：`PUT /me` 修改 username/email 时唯一检查 + 409 已实现（2026-06-15）
- **refresh Token 轮转**：当前无 Token 轮转/黑名单机制，旧 refresh_token 在有效期内仍可使用
- **其余模块后端测试**：collaboration（参照 `tests/search/` 模式）
- **其余模块前端测试**：待规划

## 开发约定

- Git 用户：menta11 <2696390864@qq.com>
- 目标仓库：GitHub

---

> 此文件随开发进度同步更新，最后更新：2026-06-16 搜索模块前后端测试完成（后端 233 passed + 23 skipped + 前端 109 passed + 7 skipped）
