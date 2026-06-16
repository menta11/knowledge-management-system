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

### 测试命令

```bash
# 后端测试
cd backend && pip install freezegun
pytest tests/<module>/ -v               # 单个模块
pytest -v -rs                           # 全部

# 前端单元测试
cd frontend
npm run test                            # 全部（vitest run）
npx vitest tests/<module>/ -v           # 单个模块

# E2E 测试（需要前后端运行中）
#     启动后端前必须设置（PowerShell）：
#       $env:APP_ENV = "testing"
#       $env:DATABASE_URL = "postgresql+asyncpg://kms_user:kms_password@localhost:5432/kms_test"
cd frontend
npm run test:e2e                        # 全部
npx playwright test e2e/<module>/ -v    # 单个模块
```

详细测试统计与目录结构见 [docs/reference/testing.md](docs/reference/testing.md)。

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
│   ├── tests/                 # 前端单元测试（Vitest + RTL + MSW）
│   └── e2e/                   # E2E 测试（Playwright，详见 e2e/CLAUDE.md）
├── backend/
│   └── app/
│       ├── core/              # 核心配置（DB、安全、依赖注入）
│       ├── models/            # SQLAlchemy ORM 模型（13 张表）
│       ├── schemas/           # Pydantic 请求/响应模型
│       ├── api/v1/            # API 路由（按模块，8 个路由文件）
│       ├── services/          # 业务逻辑层（7 个 service + ai_providers/ 适配器层）
│       └── main.py            # FastAPI 入口
├── backend/tests/             # 测试（按模块子目录组织）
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

## 当前状态

**后端：** 13 张表 + ~50 端点 + JWT 双 Token + 全文搜索 + 语义搜索（pgvector）+ AI Provider 适配器（6 种类型，per-user 隔离）+ 文档导入（7 种格式解析器）+ 协作权限校验（8 端点）+ 对话所有权校验 + 文档硬删除（7 类依赖清理 + 子文档提升为根）

**前端：** 路由 + 布局 + 9 个业务页 + AI 对话面板 + 知识图谱 + 暗色模式 + 文档编辑器（Tiptap）+ 分享管理 + 嵌套评论 + 权限横幅 + DocCard 分享标记

**测试：** 后端 247 passed + 24 skipped · 前端 109 passed + 7 skipped · E2E 14 passed

> 协作模块测试待编写。完整历史见 [docs/reference/changelog.md](docs/reference/changelog.md)。

## 待实现功能

- **SSE 流式对话**：`chat_stream` 接口已就绪，需新增 SSE 端点 + 前端 EventSource 接收
- **Redis 缓存集成**
- **密码复杂度校验**：`RegisterRequest` / `ChangePasswordRequest` 无校验（≥ 8 位 + 大小写 + 数字 + 特殊字符）
- **用户名格式校验**：`RegisterRequest` 无校验（3-50 字符 + 字母数字下划线）
- **refresh Token 轮转**：当前无 Token 轮转/黑名单机制
- **协作模块测试**：后端 + 前端

## 开发约定

- Git 用户：menta11 <2696390864@qq.com>
- 目标仓库：GitHub

## 详细文档

| 文档 | 说明 | 何时阅读 |
|------|------|---------|
| [docs/reference/database.md](docs/reference/database.md) | 13 张表结构、ENUM 类型、设计要点 | 数据建模、查询优化 |
| [docs/reference/api.md](docs/reference/api.md) | ~50 端点总览、认证机制、通用约定 | 接口开发、对接 |
| [docs/reference/ai-architecture.md](docs/reference/ai-architecture.md) | Provider 适配器、五大 AI 操作、模型配置 | AI 功能开发 |
| [docs/reference/design-system.md](docs/reference/design-system.md) | UI 布局、Design Tokens、前端技术选型 | 前端 UI 开发 |
| [docs/reference/testing.md](docs/reference/testing.md) | 测试统计、目录结构、运行命令 | 编写/运行测试 |
| [docs/reference/changelog.md](docs/reference/changelog.md) | 模块完成状态表、关键修复、完整历史 | 接手回顾、排错 |
