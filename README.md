# Knowledge Management System

全能型知识管理系统，集个人知识库、团队协作、知识图谱、AI 智能助手于一体。小规模使用场景（非 SaaS），前后端分离架构。

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | React 19 + TypeScript + Vite + Ant Design 6 + Zustand + Tiptap |
| 后端 | Python 3.12 / FastAPI + SQLAlchemy 2.0 + Alembic |
| 数据库 | PostgreSQL 17 + pgvector 0.8.2（语义搜索） |
| 缓存 | Redis（已配置，待集成） |
| AI | 多模型支持（GPT-5.5 / Claude Sonnet 6 / DeepSeek V4 / Gemini 3.5 Flash / Ollama / 兼容接口） |
| 认证 | JWT 双 Token（access 30min + refresh 7天）+ bcrypt |

## 快速开始

### 前置条件

- Python 3.12
- Node.js 18+
- PostgreSQL 17

### 本地开发

```bash
# 1. 克隆项目
git clone https://github.com/menta11/knowledge-management-system.git
cd knowledge-management-system

# 2. 配置环境变量
cp backend/.env.example backend/.env

# 3. 创建数据库（在 psql 中执行）
#    CREATE USER kms_user WITH PASSWORD 'kms_password';
#    CREATE DATABASE kms OWNER kms_user;

# 4. 启动后端
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# 5. 启动前端（另一个终端）
cd frontend
npm install
npm run dev

# 访问
# 前端：http://localhost:5173
# API 文档：http://localhost:8000/docs
# 健康检查：http://localhost:8000/health
```

### Docker Compose（备选）

```bash
docker compose up -d
docker compose exec backend alembic upgrade head
```

## 项目结构

```
knowledge-management-system/
├── frontend/                  # React SPA
│   └── src/
│       ├── api/               # Axios API 请求层（8 模块 + 拦截器）
│       ├── components/        # 通用组件（DocCard/TopBar/TagPill/AIPanel/editor/settings）
│       ├── hooks/             # 自定义 Hooks
│       ├── layouts/           # 布局组件（AppLayout/AuthLayout）
│       ├── pages/             # 页面组件（9 个业务页 + Login/Register）
│       ├── store/             # Zustand 状态管理（auth/document/ai/theme）
│       ├── types/             # TypeScript 类型定义（9 文件）
│       ├── utils/             # 工具函数
│       └── styles/            # Design Tokens
│   ├── tests/                 # 前端单元测试（Vitest + RTL + MSW）
│   └── e2e/                   # E2E 测试（Playwright + POM）
├── backend/
│   └── app/
│       ├── core/              # 核心配置（DB、安全、依赖注入）
│       ├── models/            # SQLAlchemy ORM 模型（13 张表）
│       ├── schemas/           # Pydantic 请求/响应模型
│       ├── api/v1/            # API 路由（8 模块，~50 端点）
│       ├── services/          # 业务逻辑（7 service + ai_providers/ 适配器层）
│       └── main.py            # FastAPI 入口
├── backend/tests/             # 后端测试（8 模块，按模块子目录）
├── migrations/                # Alembic 数据库迁移
├── docs/                      # 设计文档
│   └── reference/             # 专项参考文档（数据库/API/AI/设计系统/测试/变更日志）
├── docker-compose.yml         # 本地开发环境
└── CLAUDE.md                  # 项目指南（AI 协作入口）
```

## 核心功能

### 五大模块

| 模块 | 功能 | API 前缀 |
|------|------|----------|
| 📝 文档 | CRUD、版本管理、富文本编辑、树状目录、多格式导入 | `/api/v1/documents` |
| 🤖 AI | 多模型对话、文档总结/标签生成/对比/问答/关联 | `/api/v1/ai` |
| 🕸️ 图谱 | 知识关联、图谱可视化、AI 自动发现关联 | `/api/v1/graph` |
| 👥 协作 | 分享权限（4 级）、嵌套评论、权限校验 | `/api/v1/collaboration` |
| 🔍 搜索 | 全文搜索（PostgreSQL `tsquery`）、语义搜索（pgvector cosine）、自动补全 | `/api/v1/search` |

### 功能亮点

- **📝 Tiptap 富文本编辑器** — Markdown + 富文本 + 代码块高亮 + 表格 + 图片 + 任务列表
- **📄 文档导入** — 支持 7 种格式：TXT / Markdown / HTML / PDF / DOCX / XLSX / PPTX
- **🔍 双模搜索** — PostgreSQL 全文搜索 + pgvector 语义搜索（cosine_distance）
- **🕸️ 知识图谱** — react-force-graph-2d 可视化，加权有向图，AI 自动发现关联
- **👥 协作系统** — 4 级权限（view/comment/edit/admin），嵌套评论，过期分享自动过滤
- **🤖 AI 智能助手** — 多模型对话 + 5 大 AI 操作（总结/标签/对比/关联/问答），1M 上下文窗口
- **⚙️ 可视化 AI 配置** — 6 种 Provider 类型（OpenAI/Anthropic/Google/DeepSeek/Ollama/兼容），4 步添加向导，per-user 隔离
- **🌙 暗色模式** — Ant Design darkAlgorithm + CSS 变量覆盖
- **🔐 安全** — JWT 双 Token + 自动刷新 + bcrypt 密码哈希 + 全端点所有权校验

## 测试

| 层 | 用例数 | 技术栈 |
|----|--------|--------|
| 后端 | 278 passed + 26 skipped | pytest + asyncpg + NullPool（`kms_test` 测试库） |
| 前端 | 129 passed + 7 skipped | Vitest + React Testing Library + MSW + jsdom |
| E2E | 14 passed | Playwright + Chromium + POM 模式 |

覆盖 8 个模块：认证、文档、标签、AI、图谱、搜索、协作、设置。

```bash
# 后端测试
cd backend && pytest -v

# 前端单元测试
cd frontend && npm run test

# E2E 测试（需前后端运行中，后端指向 kms_test）
cd frontend && npm run test:e2e
```

## 架构

- **模块化单体**（Monolithic Modular），非微服务
- 四层架构：表现层 → 接口层 → 业务逻辑层 → 数据层
- API 版本化（`/api/v1/`）
- Service 层与路由分离，业务逻辑集中
- Pydantic Schema 与 ORM Model 分离
- AI Provider 适配器模式（`BaseAIProvider` 抽象基类 + 多适配器）

## 文档

| 文档 | 说明 |
|------|------|
| [CLAUDE.md](CLAUDE.md) | 项目指南（AI 协作入口） |
| [docs/reference/database.md](docs/reference/database.md) | 13 张表结构、ENUM 类型、设计要点 |
| [docs/reference/api.md](docs/reference/api.md) | ~50 端点总览、认证机制、响应增强 |
| [docs/reference/ai-architecture.md](docs/reference/ai-architecture.md) | Provider 适配器、五大 AI 操作、模型配置 |
| [docs/reference/design-system.md](docs/reference/design-system.md) | UI 布局、Design Tokens、前端技术选型 |
| [docs/reference/testing.md](docs/reference/testing.md) | 测试统计、目录结构、运行命令 |
| [docs/reference/changelog.md](docs/reference/changelog.md) | 模块完成状态、关键修复、完整历史 |

## 待实现

- **SSE 流式对话** — `chat_stream` 接口已就绪，需新增 SSE 端点 + 前端 EventSource 接收
- **Redis 缓存集成** — Redis 已配置但未使用
- **密码复杂度校验** — ≥ 8 位 + 大小写 + 数字 + 特殊字符
- **用户名格式校验** — 3-50 字符 + 字母数字下划线
- **refresh Token 轮转** — 当前无 Token 轮转/黑名单机制