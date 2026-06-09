# 知识管理系统 — 完整设计文档

> **版本：** 1.0  
> **日期：** 2026-06-08  
> **作者：** menta11  
> **状态：** 已确认

---

## 1. 项目概述

### 1.1 定位

全能型知识管理系统，集个人知识库、团队协作、知识图谱、AI 智能助手于一体。

### 1.2 目标用户

小规模使用（个人 + 小团队），非 SaaS 模式。

### 1.3 核心功能（第一版必须）

1. **富内容编辑器** — Markdown/富文本编辑器，支持代码块、数学公式、嵌入图片
2. **知识组织与搜索** — 树状目录、多级分类、标签体系、全文搜索、语义搜索
3. **知识图谱与关联** — 可视化知识图谱、节点关联、自动发现知识联系
4. **协作与分享** — 多人编辑、评论、分享、权限管理
5. **AI 智能助手** — 多模型对话、文档总结、标签生成、文档对比、关联发现

---

## 2. 技术栈

| 层 | 技术 |
|---|------|
| 前端框架 | React 18 + TypeScript + Vite |
| UI 组件库 | Ant Design 5 |
| 状态管理 | Zustand |
| 路由 | React Router v6 |
| HTTP 客户端 | Axios（含拦截器自动刷新 token） |
| 编辑器 | Tiptap（ProseMirror 内核） |
| 图谱可视化 | react-force-graph-2d |
| 后端框架 | Python 3.11+ / FastAPI |
| ORM | SQLAlchemy 2.0（异步） + Alembic 迁移 |
| 数据库 | PostgreSQL 16（pgvector 扩展 + 全文搜索） |
| 缓存 | Redis 7 |
| AI SDK | openai + anthropic（统一 Provider 接口，含 Google/DeepSeek/Ollama 兼容） |
| 认证 | JWT（access_token + refresh_token） |
| 容器化 | Docker + Docker Compose |

---

## 3. 架构设计

### 3.1 架构模式

**模块化单体（Monolithic Modular）**，非微服务。

理由：小规模使用场景，模块化单体开发效率最高，模块边界清晰便于未来拆分。

### 3.2 四层架构

```
表现层 (Presentation)     → React SPA + Ant Design
    ⬇ RESTful API + WebSocket
接口层 (API Gateway)      → FastAPI 路由 + JWT 认证 + 请求验证
    ⬇
业务逻辑层 (Business)     → 5 大模块 Service
    ⬇
数据层 (Data)             → SQLAlchemy ORM + PostgreSQL + Redis
```

### 3.3 目录结构

```
knowledge-management-system/
├── frontend/                      # React SPA
│   ├── public/
│   └── src/
│       ├── api/                   # API 请求封装
│       ├── assets/                # 静态资源
│       ├── components/            # 通用组件
│       │   ├── editor/            # 编辑器组件
│       │   ├── ai/                # AI 助手组件
│       │   ├── graph/             # 图谱组件
│       │   └── document/          # 文档组件
│       ├── hooks/                 # 自定义 Hooks
│       ├── layouts/               # 布局组件（AppLayout, AuthLayout）
│       ├── pages/                 # 页面组件
│       ├── store/                 # Zustand 状态管理
│       ├── styles/                # 全局样式 + Design Tokens
│       ├── types/                 # TypeScript 类型定义
│       ├── utils/                 # 工具函数
│       ├── App.tsx
│       └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── backend/
│   └── app/
│       ├── core/                  # 核心配置
│       │   ├── config.py          # 环境变量 / 配置
│       │   ├── database.py        # 数据库连接
│       │   ├── security.py        # JWT / 认证
│       │   └── dependencies.py    # 通用依赖注入
│       ├── models/                # SQLAlchemy ORM 模型
│       ├── schemas/               # Pydantic 请求 / 响应模型
│       ├── api/
│       │   ├── v1/                # API 路由（版本化）
│       │   │   ├── auth.py
│       │   │   ├── documents.py
│       │   │   ├── tags.py
│       │   │   ├── ai.py
│       │   │   ├── graph.py
│       │   │   ├── collaboration.py
│       │   │   ├── search.py
│       │   │   ├── settings.py
│       │   │   └── router.py      # 路由聚合
│       │   └── deps.py            # 路由级依赖
│       ├── services/              # 业务逻辑层
│       │   ├── document_service.py
│       │   ├── ai_service.py
│       │   ├── graph_service.py
│       │   ├── collaboration_service.py
│       │   ├── search_service.py
│       │   └── tag_service.py
│       └── main.py                # FastAPI 入口
│   ├── migrations/                # Alembic 数据库迁移
│   ├── tests/                     # 测试
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── .env.example
│   └── pyproject.toml
│
├── docs/                          # 设计文档
│   └── superpowers/specs/
├── docker-compose.yml             # 本地开发环境
├── CLAUDE.md                      # 项目指南
├── .gitignore
└── README.md
```

---

## 4. 数据库设计

### 4.1 表清单（13 张）

#### 用户域

**users** — 用户信息与认证

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| username | VARCHAR(50) | UQ, NOT NULL | 用户名 |
| email | VARCHAR(255) | UQ, NOT NULL | 邮箱 |
| hashed_password | VARCHAR(255) | NOT NULL | 加密密码 |
| avatar_url | VARCHAR(500) | | 头像 URL |
| is_active | BOOLEAN | DEFAULT true | 是否启用 |
| preferences | JSONB | DEFAULT '{}' | 用户偏好设置（默认模型、系统提示词等） |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

#### 文档核心域

**documents** — 文档核心表

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| owner_id | UUID | FK → users, NOT NULL | 所有者 |
| title | VARCHAR(500) | NOT NULL | 标题 |
| content | TEXT | | 内容 |
| content_type | ENUM | NOT NULL | note / ai_chat / markdown / rich_text |
| summary | TEXT | | 摘要 |
| parent_id | UUID | FK → documents(self) | 父文档（树状目录） |
| is_public | BOOLEAN | DEFAULT false | 是否公开 |
| version | INTEGER | DEFAULT 1 | 当前版本号 |
| embedding | VECTOR(1536) | | pgvector 向量（语义搜索） |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

**document_versions** — 文档版本历史

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| document_id | UUID | FK → documents, NOT NULL | 所属文档 |
| version_number | INTEGER | NOT NULL | 版本号 |
| title | VARCHAR(500) | | 该版本标题 |
| content | TEXT | | 该版本内容 |
| change_summary | VARCHAR(500) | | 变更摘要 |
| created_by | UUID | FK → users | 创建者 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |

**tags** — 标签（动态，AI 生成）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| name | VARCHAR(100) | UQ, NOT NULL | 标签名（VARCHAR，非 ENUM） |
| color | VARCHAR(7) | | 颜色代码 |
| description | VARCHAR(500) | | 描述 |
| usage_count | INTEGER | DEFAULT 0 | 使用次数 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |

**document_tags** — 文档-标签关联（多对多）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| document_id | UUID | FK → documents, PK | 文档 ID |
| tag_id | UUID | FK → tags, PK | 标签 ID |
| created_at | TIMESTAMP | DEFAULT now() | 关联时间 |

**favorites** — 用户收藏（多对多）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| user_id | UUID | FK → users, PK | 用户 ID |
| document_id | UUID | FK → documents, PK | 文档 ID |
| created_at | TIMESTAMP | DEFAULT now() | 收藏时间 |

#### 知识图谱域

**knowledge_edges** — 知识图谱边

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| source_id | UUID | FK → documents, NOT NULL | 源文档 |
| target_id | UUID | FK → documents, NOT NULL | 目标文档 |
| relation_type | ENUM | NOT NULL | related_to / depends_on / derived_from / contradicts / supports |
| weight | FLOAT | DEFAULT 1.0 | 关联权重 |
| description | VARCHAR(500) | | 关联描述 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |

#### AI 配置域

**ai_providers** — AI 提供商配置

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| name | VARCHAR(100) | NOT NULL | 提供商名称（如"硅基流动"） |
| provider_type | VARCHAR(50) | NOT NULL | openai / anthropic / google / deepseek / ollama / openai_compatible |
| api_key | VARCHAR(500) | | 加密存储的 API Key |
| base_url | VARCHAR(500) | | API 地址 |
| is_enabled | BOOLEAN | DEFAULT true | 是否启用 |
| default_model | VARCHAR(100) | | 默认模型 ID |
| default_embedding_model | VARCHAR(100) | | 默认向量化模型 |
| temperature | FLOAT | DEFAULT 0.7 | 温度参数 |
| max_tokens | INTEGER | DEFAULT 4096 | 最大 token |
| extra_config | JSONB | DEFAULT '{}' | 扩展配置 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

**ai_provider_models** — 提供商可用模型

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| provider_id | UUID | FK → ai_providers, NOT NULL | 所属提供商 |
| model_id | VARCHAR(100) | NOT NULL | 模型 ID |
| display_name | VARCHAR(100) | | 显示名称 |
| model_type | ENUM | NOT NULL | chat / embedding / multimodal |
| is_available | BOOLEAN | DEFAULT true | 是否可用 |
| last_checked_at | TIMESTAMP | | 最后检测时间 |

#### AI 对话域

**ai_conversations** — AI 对话会话

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| user_id | UUID | FK → users, NOT NULL | 所属用户 |
| title | VARCHAR(500) | | 对话标题 |
| provider_id | UUID | FK → ai_providers | 使用的提供商 |
| model_name | VARCHAR(100) | | 使用的模型名 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

**ai_messages** — AI 对话消息

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| conversation_id | UUID | FK → ai_conversations, NOT NULL | 所属对话 |
| role | ENUM | NOT NULL | system / user / assistant |
| content | TEXT | NOT NULL | 消息内容 |
| tokens_used | INTEGER | | Token 用量 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |

#### 协作域

**document_shares** — 文档分享权限

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| document_id | UUID | FK → documents, NOT NULL | 文档 |
| shared_by | UUID | FK → users, NOT NULL | 分享者 |
| shared_with | UUID | FK → users, NOT NULL | 被分享者 |
| permission | ENUM | NOT NULL | view / comment / edit / admin |
| expires_at | TIMESTAMP | | 过期时间 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |

**comments** — 文档评论（支持嵌套）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK | 主键 |
| document_id | UUID | FK → documents, NOT NULL | 文档 |
| user_id | UUID | FK → users, NOT NULL | 评论者 |
| parent_id | UUID | FK → comments(self) | 父评论（嵌套回复） |
| content | TEXT | NOT NULL | 评论内容 |
| created_at | TIMESTAMP | DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

### 4.2 ENUM 类型汇总

| ENUM | 值 | 用在哪 |
|------|---|--------|
| content_type | note, ai_chat, markdown, rich_text | documents |
| relation_type | related_to, depends_on, derived_from, contradicts, supports | knowledge_edges |
| permission | view, comment, edit, admin | document_shares |
| role | system, user, assistant | ai_messages |
| model_type | chat, embedding, multimodal | ai_provider_models |

---

## 5. API 设计

### 5.1 认证机制

- **双 Token**：access_token（30 分钟固定过期）+ refresh_token（7 天，httpOnly Cookie）
- 前端 Axios 拦截器自动处理：401 → 用 refresh_token 静默获取新 access_token → 重发请求
- 用户无感知，只有连续 7 天未访问才需重新登录

### 5.2 分享权限（4 级递增）

| 权限 | 查看 | 评论 | 编辑内容 | 分享/删除 |
|------|:---:|:---:|:---:|:---:|
| view | ✅ | ❌ | ❌ | ❌ |
| comment | ✅ | ✅ | ❌ | ❌ |
| edit | ✅ | ✅ | ✅ | ❌ |
| admin | ✅ | ✅ | ✅ | ✅ |

### 5.3 通用约定

- **分页：** `?page=1&page_size=20`，返回 `{total, items, page, page_size}`
- **排序：** `?sort_by=created_at&order=desc`
- **筛选：** `?content_type=note&tag=AI`
- **认证头：** `Authorization: Bearer {access_token}`
- **版本化：** 所有端点前缀 `/api/v1/`

### 5.4 端点清单（8 模块，约 50 端点）

#### 认证 `/api/v1/auth`（6 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| POST | /auth/register | 用户注册 | ❌ |
| POST | /auth/login | 登录，返回 access_token + refresh_token | ❌ |
| POST | /auth/refresh | 刷新 access_token | ❌ |
| GET | /auth/me | 获取当前用户信息 | ✅ |
| PUT | /auth/me | 更新用户信息 | ✅ |
| POST | /auth/change-password | 修改密码 | ✅ |

#### 文档 `/api/v1/documents`（9 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| GET | /documents | 文档列表（分页、筛选、排序） | ✅ |
| POST | /documents | 创建文档 | ✅ |
| GET | /documents/{id} | 获取文档详情 | ✅ |
| PUT | /documents/{id} | 更新文档（自动创建版本快照） | ✅ |
| DELETE | /documents/{id} | 删除文档（软删除） | ✅ |
| GET | /documents/{id}/versions | 获取版本历史列表 | ✅ |
| GET | /documents/{id}/versions/{ver} | 获取特定版本内容 | ✅ |
| POST | /documents/{id}/favorite | 收藏/取消收藏 | ✅ |
| GET | /documents/tree | 获取树状目录结构 | ✅ |

#### 标签 `/api/v1/tags`（5 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| GET | /tags | 获取所有标签（按使用量排序） | ✅ |
| POST | /tags | 创建标签 | ✅ |
| PUT | /tags/{id} | 更新标签 | ✅ |
| DELETE | /tags/{id} | 删除标签 | ✅ |
| GET | /tags/{id}/documents | 获取该标签下的文档列表 | ✅ |

#### AI `/api/v1/ai`（10 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| GET | /ai/conversations | 获取对话列表 | ✅ |
| POST | /ai/conversations | 创建新对话 | ✅ |
| DELETE | /ai/conversations/{id} | 删除对话 | ✅ |
| GET | /ai/conversations/{id}/messages | 获取对话消息历史 | ✅ |
| POST | /ai/conversations/{id}/messages | 发送消息（SSE 流式响应） | ✅ |
| POST | /ai/actions/summarize | 总结文档内容 | ✅ |
| POST | /ai/actions/tags | 为文档生成标签建议 | ✅ |
| POST | /ai/actions/compare | 对比两篇文档差异 | ✅ |
| POST | /ai/actions/relate | 自动发现文档间关联 | ✅ |
| GET | /ai/models | 获取可用模型列表 | ✅ |

#### 图谱 `/api/v1/graph`（6 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| GET | /graph | 获取完整图谱数据（节点+边） | ✅ |
| GET | /graph/node/{doc_id} | 获取某文档的关联网络 | ✅ |
| POST | /graph/edges | 手动创建关联 | ✅ |
| PUT | /graph/edges/{id} | 更新关联（修改类型/权重） | ✅ |
| DELETE | /graph/edges/{id} | 删除关联 | ✅ |
| GET | /graph/stats | 图谱统计（节点数、边数、密度） | ✅ |

#### 协作 `/api/v1/collaboration`（9 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| POST | /shares | 分享文档给其他用户 | ✅ |
| GET | /shares/document/{id} | 获取文档的分享列表 | ✅ |
| PUT | /shares/{id} | 修改分享权限 | ✅ |
| DELETE | /shares/{id} | 取消分享 | ✅ |
| GET | /shares/shared-with-me | 获取他人分享给我的文档 | ✅ |
| GET | /comments/{doc_id} | 获取文档评论列表（含嵌套） | ✅ |
| POST | /comments | 添加评论（支持回复） | ✅ |
| PUT | /comments/{id} | 编辑评论 | ✅ |
| DELETE | /comments/{id} | 删除评论 | ✅ |

#### 搜索 `/api/v1/search`（4 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| GET | /search | 全文搜索（关键词） | ✅ |
| POST | /search/semantic | 语义搜索（向量相似度） | ✅ |
| GET | /search/suggestions | 搜索建议/自动补全 | ✅ |
| GET | /search/recent | 最近访问的文档 | ✅ |

#### 设置 `/api/v1/settings`（约 5 个）

| 方法 | 路径 | 说明 | 需认证 |
|------|------|------|:---:|
| GET | /settings/ai/providers | 获取所有 AI 提供商配置 | ✅ |
| POST | /settings/ai/providers | 添加 AI 提供商 | ✅ |
| PUT | /settings/ai/providers/{id} | 更新提供商配置 | ✅ |
| DELETE | /settings/ai/providers/{id} | 删除提供商 | ✅ |
| POST | /settings/ai/providers/{id}/test | 测试提供商连接 | ✅ |
| GET | /settings/ai/providers/{id}/models | 获取提供商可用模型列表 | ✅ |

---

## 6. 前端设计

### 6.1 页面地图

```
/ (AppLayout 三栏布局)
├── / ......................... 首页 → 重定向到 /documents
├── /documents ................ 知识库列表页
│   └── /documents/:id ....... 文档详情/编辑页
├── /ai ....................... AI 对话列表页
│   └── /ai/:conversationId .. 对话详情页
├── /tags ..................... 标签管理页
│   └── /tags/:id ............ 标签下的文档列表
├── /favorites ................ 收藏页
├── /recent ................... 最近访问
├── /graph .................... 知识图谱可视化页
├── /shared ................... 分享给我的
└── /settings ................. 设置页
    ├── AI 模型配置
    ├── 个人资料
    ├── 密码安全
    ├── 外观主题
    ├── 数据管理
    └── 通知设置

/auth (AuthLayout 居中布局)
├── /login .................... 登录页
└── /register ................. 注册页
```

### 6.2 Design Tokens

**布局：**
- 侧边栏：88px（图标 + 文字标签）
- 顶部栏：56px
- AI 面板：300px（可收起）
- 卡片圆角：10px，按钮圆角：8px

**色彩：**
- 主色：`#3b82f6` / 悬停：`#2563eb`
- 页面背景：`#fff` / 侧边栏：`#f8f9fa` / 面板：`#fafafa`
- 文字：主 `#1f2937` / 次 `#6b7280` / 辅助 `#9ca3af`
- 边框：`#e5e7eb`
- 标签色彩：AI蓝 `#dbeafe/#2563eb` / 技术绿 `#d1fae5/#059669` / 对话橙 `#ffedd5/#ea580c` / 模板紫 `#ede9fe/#7c3aed` / 默认灰 `#f3f4f6/#6b7280`

**侧边栏导航：**
- 导航项：76px × 56px，圆角 10px
- 图标：18px，标签字号：9px
- 选中态：背景 `#3b82f6`，文字变白
- Logo：渐变 `#3b82f6→#6366f1`，36×36px，圆角 10px

### 6.3 组件体系

| 目录 | 组件 | 说明 |
|------|------|------|
| layouts/ | AppLayout, AuthLayout | 页面骨架 |
| components/ | Sidebar, TopBar, SearchBar, TagBadge | 全局通用 |
| components/editor/ | MarkdownEditor, PreviewPane, Toolbar | 编辑器 |
| components/ai/ | ChatPanel, MessageBubble, ModelSelector | AI 助手 |
| components/graph/ | GraphCanvas, NodeCard, EdgeLegend | 知识图谱 |
| components/document/ | DocCard, DocList, VersionDrawer, ShareModal | 文档 |

### 6.4 核心页面交互设计

**知识库列表页 /documents：**
- 文档卡片列表（图标 + 标题 + 描述 + 标签 + 时间）
- 分类筛选标签（全部/笔记/AI对话/Markdown）
- 列表/网格视图切换
- 分页导航

**文档编辑页 /documents/:id：**
- Markdown 工具栏（标题/加粗/代码/列表/引用/链接等）
- 标题编辑 + 标签管理（可添加/删除）
- 自动保存（显示"✓ 已自动保存"）
- 右侧三标签面板：AI / 关联文档 / 版本历史
- AI 智能建议（发现潜在关联）

**AI 对话页 /ai/:conversationId：**
- SSE 流式输出（打字效果）
- 模型选择器（下拉切换）
- @文档引用（自动注入文档内容到上下文）
- 快捷操作栏

**知识图谱页 /graph：**
- 力导向图（react-force-graph-2d）
- 5 种关联类型颜色区分
- 节点拖拽/缩放
- 关联类型筛选面板
- 节点详情卡片（摘要/标签/关联/操作）
- 统计栏（节点数/边数/图密度）

**设置页 /settings — AI 模型配置：**
- 每个 Provider 一张卡片，可独立启用/禁用
- API Key 加密输入，显示 `sk-xxx****xxxx`
- 「测试连接」按钮实时验证
- 添加新 Provider 4 步向导：选择类型 → 填写配置 → 测试连接 → 完成
- 支持 6 种类型：OpenAI / Anthropic / Google / DeepSeek / Ollama / OpenAI 兼容

---

## 7. AI 集成架构

### 7.1 三层设计

```
前端 AI 组件层（ChatPanel, ModelSelector, MessageBubble, QuickPrompts）
    ⬇ SSE / REST API
AI Service 层（AIConversationService, AIActionService, EmbeddingService）
    ⬇ 调用适配器
Provider 适配器层（BaseAIProvider 抽象基类）
    ├── OpenAICompatibleProvider（openai / deepseek / ollama / openai_compatible）
    ├── AnthropicProvider（Claude）
    └── GoogleProvider（Gemini，继承 OpenAICompatible）
```

### 7.2 统一 Provider 接口

所有 AI 提供商必须实现 `BaseAIProvider` 抽象基类：

- `chat(messages, model, stream, temperature, max_tokens)` — 对话接口，返回 `(text, tokens_used)`
- `chat_stream(messages, ...)` — SSE 流式输出（为未来准备）
- `test_connection()` — 验证 Provider 连接可用性
- `fetch_models()` — 获取可用模型列表
- `generate_embedding(text)` — 文本向量化（用于语义搜索）
- `count_tokens(text, model)` — 计算 Token 用量

新增模型只需实现此接口，无需修改其他代码。

### 7.3 四大 AI 操作

1. **总结文档**：输入文档 content，输出结构化摘要（要点列表），可选择性更新 documents.summary
2. **生成标签**：输入文档 title + content，输出标签建议列表，自动创建不存在的标签并关联
3. **对比文档**：输入两篇文档 content，输出差异对比报告（观点异同、互补分析）
4. **发现关联**：基于 embedding 向量相似度推荐关联，输出相似文档 + 建议关联类型，用户确认后创建

### 7.4 向量化与语义搜索流程

```
用户保存文档 → EmbeddingService.embed() → 存入 documents.embedding (pgvector)
                                      ↓ (异步)
                            suggest_tags(doc) → AI 生成标签建议
                            find_related(doc) → AI 发现相似文档
```

语义搜索：用户输入 query → embed(query) → pgvector 余弦相似度匹配 → 返回 top_k 结果

### 7.5 对话管理

- 消息格式：标准 `[{role, content}]` 数组
- 流式输出：后端 SSE，前端 EventSource 接收
- 上下文窗口：最近 20 条（可配置），超出自动摘要压缩
- 模型切换：对话中可随时切换，不丢失历史
- @文档引用：`@文档名` 自动注入文档内容到上下文
- 对话转文档：一键保存为文档（content_type=ai_chat）

---

## 8. 部署与开发环境

### 8.1 Docker Compose 服务

| 服务 | 镜像 | 端口 | 说明 |
|------|------|------|------|
| postgres | postgres:16 | 5432 | 含 pgvector 扩展 |
| redis | redis:7-alpine | 6379 | 缓存 + 会话 |
| backend | 自定义 Dockerfile | 8000 | FastAPI（热重载） |
| frontend | 自定义 Dockerfile | 3000 | React（热重载） |

### 8.2 一键启动

```bash
git clone https://github.com/menta11/knowledge-management-system.git
cd knowledge-management-system
cp backend/.env.example backend/.env
docker compose up -d
# 访问 http://localhost:3000
# API 文档 http://localhost:8000/docs
```

### 8.3 环境变量

AI 提供商的 API Key、Base URL 等通过设置页面 UI 配置，加密存储在数据库。`.env` 仅放基础连接配置和首次启动回退值。

### 8.4 后端 Python 依赖

```
fastapi, uvicorn[standard], sqlalchemy, alembic, asyncpg, redis[hiredis],
pydantic, pydantic-settings, python-jose[cryptography], passlib[bcrypt],
python-multipart, httpx, openai, anthropic, pgvector, python-dotenv
```

### 8.5 前端依赖

```
react, react-dom, react-router-dom, antd, @ant-design/icons,
axios, zustand, @tiptap/react, @tiptap/starter-kit,
react-force-graph-2d, typescript, vite
```

### 8.6 生产部署

- 前端：`npm run build` → Nginx 静态托管
- 后端：Docker + Gunicorn + Uvicorn workers
- 数据库：PostgreSQL（Docker/托管），需安装 pgvector
- 反向代理：Nginx（SSL 终止 + 静态资源 + API 转发）
- HTTPS：Let's Encrypt

---

## 9. 开发约定

- Git 用户：menta11 <2696390864@qq.com>
- 目标仓库：GitHub
- 所有设计细节以 CLAUDE.md 和本文档为准
- 后续开发 AI 应严格遵循本文档中的架构、数据库、API、UI 规范
