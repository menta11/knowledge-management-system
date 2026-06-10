# Knowledge Management System

全能型知识管理系统，集个人知识库、团队协作、知识图谱、AI 智能助手于一体。

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | React 19 + TypeScript + Vite 8 + Ant Design 6 + Zustand 5 |
| 后端 | Python 3.12 / FastAPI 0.115 + SQLAlchemy 2.0 |
| 数据库 | PostgreSQL 16 |
| AI | 多模型支持（GPT-5.5 / Claude Sonnet 6 / DeepSeek V4 / Gemini 3.5 Flash / Ollama） |

## 本地开发

### 前置条件

- Python 3.12
- Node.js 18+
- PostgreSQL 16

### 启动步骤

```bash
# 1. 克隆项目
git clone https://github.com/menta11/knowledge-management-system.git
cd knowledge-management-system

# 2. 配置环境变量
cp backend/.env.example backend/.env

# 3. 创建数据库（在 PostgreSQL psql 中执行）
#    CREATE USER kms_user WITH PASSWORD 'kms_password';
#    CREATE DATABASE kms OWNER kms_user;

# 4. 后端
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# 5. 前端（另一个终端）
cd frontend
npm install
npm run dev

# 访问
# 前端：http://localhost:5173
# API 文档：http://localhost:8000/docs
```

## 项目结构

```
knowledge-management-system/
├── frontend/          # React SPA
│   └── src/
│       ├── api/       # Axios API 请求层（8 模块）
│       ├── components/# 通用组件（DocCard/TopBar/TagPill/AIPanel/editor/settings）
│       ├── layouts/   # 布局组件（AppLayout/AuthLayout）
│       ├── pages/     # 页面组件（11 页面）
│       ├── store/     # Zustand 状态管理（auth/document/ai）
│       ├── types/     # TypeScript 类型定义（9 文件）
│       └── styles/    # Design Tokens
├── backend/
│   └── app/
│       ├── core/      # 核心配置（DB、JWT、bcrypt）
│       ├── models/    # 数据模型（13 张表）
│       ├── schemas/   # Pydantic 模型
│       ├── api/v1/    # API 路由（~50 端点）
│       └── services/  # 业务逻辑（7 service + ai_providers/ 适配器层）
├── backend/tests/     # 测试（按模块子目录：auth/ documents/ ...）
├── migrations/        # Alembic 数据库迁移
├── CLAUDE.md          # 项目设计指南
└── docs/              # 设计文档
```

## 核心功能

- 📝 Tiptap 富内容编辑器（Markdown + 富文本 + 代码块 + 表格）
- 🏷️ 智能标签（AI 自动生成）
- 🔍 全文搜索 + 语义搜索（语义搜索需 pgvector）
- 🕸️ 知识图谱可视化（react-force-graph-2d）
- 👥 协作与权限管理（4 级权限）
- 🤖 AI 智能助手（多模型真实调用 + 4 步添加向导 + 1M 上下文）
- ⚙️ 可视化 AI 模型配置（OpenAI/Anthropic/Google/DeepSeek/Ollama/兼容）

## 实现状态

- ✅ 后端完整 API（8 模块 ~50 端点）+ 13 张表 + JWT 认证 + 错误消息中文化
- ✅ 前端 9 个完整业务页面 + 登录注册 + 侧边栏导航
- ✅ Tiptap 编辑器 + react-force-graph-2d 图谱 + AI 对话界面
- ✅ AI Provider 适配器层（6 种类型真实 API 调用 + 1M 上下文窗口）
- ✅ 文档列表搜索（ilike）+ 文档 AI 问答（/ai/actions/ask）已接通
- ✅ 认证模块测试完成（27 用例：20 passed + 7 skipped，PostgreSQL 测试库）
- ⚠️ pgvector 未安装，语义搜索暂不可用

## 文档

详细设计文档：[docs/superpowers/specs/2026-06-08-kms-design.md](docs/superpowers/specs/2026-06-08-kms-design.md)

实施计划：[docs/superpowers/plans/2026-06-08-kms-implementation.md](docs/superpowers/plans/2026-06-08-kms-implementation.md)
