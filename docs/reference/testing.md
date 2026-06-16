# 测试指南

## 统计汇总

### 后端测试

| 模块 | 用例数 | 状态 |
|------|--------|------|
| 认证 | 27（20 passed + 7 skipped） | ✅ `tests/auth/` |
| 文档 | 103（96 passed + 7 skipped） | ✅ `tests/documents/` |
| 标签 | 25（22 passed + 3 skipped） | ✅ `tests/tags/` |
| AI | 27（24 passed + 3 skipped） | ✅ `tests/ai/` |
| 设置 | 26（24 passed + 2 skipped） | ✅ `tests/settings/` |
| 图谱 | 30（27 passed + 3 skipped） | ✅ `tests/graph/` |
| 搜索 | 25（23 passed + 2 skipped） | ✅ `tests/search/` |
| 协作 | 33（31 passed + 2 skipped） | ✅ `tests/collaboration/` |

### 前端单元测试

| 模块 | 用例数 | 状态 |
|------|--------|------|
| 登录注册 | 15 passed | ✅ `tests/auth/` |
| 文档 | 30（29 passed + 1 skipped） | ✅ `tests/documents/` |
| 标签 | 13（12 passed + 1 skip） | ✅ `tests/tags/` |
| AI 对话 | 14 passed | ✅ `tests/ai/` |
| 收藏与最近 | 6 passed | ✅ `tests/favorites/` |
| 设置 | 17（15 passed + 2 skip） | ✅ `tests/settings/` |
| 知识图谱 | 15（12 passed + 3 skip） | ✅ `tests/graph/` |
| 搜索 | 4 passed | ✅ `tests/search/` |
| 协作 | 20 passed | ✅ `tests/collaboration/` |

### E2E 测试（Playwright）

| 模块 | 用例数 | 状态 |
|------|--------|------|
| 登录注册 | 14 passed | ✅ `e2e/auth/` |
| 其余模块 | ⚠️ 待编写 | — |

## 测试目录结构

### 后端 `backend/tests/`

```
backend/tests/
├── conftest.py              # 全局 fixture（DB、session、client、数据清零）
├── factories.py             # 全局工厂函数
├── auth/                    # 认证模块 ✅
│   ├── conftest.py          # 认证专属 fixture（auth_token、second_user 等）
│   ├── test_auth.py         # 27 用例
│   └── 01-认证模块.md        # 测试文档 v2.0
├── documents/               # 文档模块 ✅
│   ├── conftest.py          # 文档专属 fixture
│   ├── test_documents.py    # CRUD + 列表 + 版本 + 收藏 + 树状目录 + 删除依赖清理（52 用例）
│   ├── test_import.py       # 导入端点 + 标签筛选（10 用例）
│   ├── test_parsers.py      # 全格式解析器（36 用例）
│   └── 02-文档模块.md        # 测试文档 v2.0
├── tags/                    # 标签模块 ✅
│   ├── conftest.py          # 标签专属 fixture
│   ├── test_tags.py         # CRUD + usage_count 联动 + 文档列表（25 用例）
│   └── 03-标签模块.md        # 测试文档 v2.0
├── ai/                      # AI 模块 ✅
│   ├── conftest.py          # MockAIAdapter + 对话/文档工厂
│   ├── test_conversations.py # 对话管理 + 发送消息（14 用例）
│   ├── test_actions.py      # AI 操作（10 用例）
│   └── 04-AI模块.md          # 测试文档 v2.0
├── graph/                   # 图谱模块 ✅
│   ├── conftest.py          # 图谱专属 fixture
│   ├── test_graph.py        # 7 端点 + 权限 + auto-relate（30 用例）
│   └── 05-图谱模块.md        # 测试文档 v2.0
├── settings/                # 设置模块 ✅
│   ├── conftest.py          # 设置专属 fixture
│   ├── test_settings.py     # Provider CRUD + 互斥 + 连接测试 + 模型获取 + 用户隔离（26 用例）
│   └── 06-设置模块.md        # 测试文档 v2.0
├── search/                  # 搜索模块 ✅
│   ├── conftest.py          # 搜索专属 fixture
│   ├── test_search.py       # 全文搜索 + 语义 + 补全 + 最近访问（25 用例）
│   └── 07-搜索模块.md        # 测试文档 v2.0
└── collaboration/           # 协作模块 ✅
    ├── conftest.py          # 协作专属 fixture（多用户 + 分享 + 评论）
    ├── test_collaboration.py # 分享管理 + 评论管理（33 用例，31 pass + 2 skip）
    └── 08-协作模块.md        # 测试文档 v2.0
```

### 前端 `frontend/tests/`

```
frontend/tests/
├── setup.ts                 # 全局 setup（jest-dom + matchMedia + ResizeObserver mock + MSW）
├── msw-handlers.ts          # MSW 默认 API handlers（认证 + 文档 + 标签 + AI + 图谱）
├── msw-server.ts            # MSW server 实例
├── test-utils.tsx           # renderWithProviders / renderWithRoutes / renderWithRouteMatch
├── factories.ts             # 测试数据工厂（用户 + 文档 + 标签 + 版本 + 导入响应 + 分享 + 评论）
├── auth/                    # 登录注册 ✅
│   ├── 01-登录注册.md        # 测试文档 v2.0
│   ├── Login.test.tsx       # 6 用例
│   └── Register.test.tsx    # 9 用例
├── documents/               # 文档模块 ✅
│   ├── 02-知识库与编辑器.md  # 测试文档 v2.0
│   ├── KnowledgeBase.test.tsx   # 知识库页面（13 用例）
│   ├── DocumentEditor.test.tsx  # 文档编辑器（10 用例）
│   └── ImportDocumentsModal.test.tsx # 导入 Modal（7 用例）
├── tags/                    # 标签页面 ✅
│   ├── 03-标签页面.md        # 测试文档 v2.0
│   └── Tags.test.tsx        # 列表 + CRUD Modal + 文档列表（13 用例）
├── ai/                      # AI 对话页面 ✅
│   ├── 04-AI对话.md          # 测试文档 v2.0
│   └── AIChat.test.tsx      # 对话列表 + 消息 + 发送 + 模型 + 文档引用（14 用例）
├── favorites/               # 收藏与最近 ✅
│   ├── 05-收藏与最近.md      # 测试文档 v2.0
│   ├── Favorites.test.tsx   # 收藏页面（4 用例）
│   └── Recent.test.tsx      # 最近页面（2 用例）
├── settings/                # 设置页面 ✅
│   ├── 06-设置页面.md        # 测试文档 v2.0
│   └── Settings.test.tsx    # 4 个 Tab 覆盖（17 用例）
├── graph/                   # 知识图谱页面 ✅
│   ├── 07-知识图谱.md        # 测试文档 v2.0
│   ├── KnowledgeGraph.test.tsx   # 图谱页面（7 用例 + 2 skip）
│   ├── CreateEdgeModal.test.tsx  # 创建关联弹窗（2 用例）
│   └── ManageEdgesModal.test.tsx # 管理关联弹窗（2 用例 + 1 skip）
├── search/                  # 搜索 API ✅
│   ├── 08-搜索.md            # 测试文档 v2.0
│   └── Search.test.tsx      # semantic + suggestions API 集成
└── collaboration/           # 协作模块 ✅
    ├── 09-协作模块.md        # 测试文档 v2.0
    ├── Shared.test.tsx      # 分享给我的页面（5 用例）
    ├── CommentsTab.test.tsx # 评论 Tab 组件（8 用例）
    └── ShareTab.test.tsx    # 分享 Tab 组件（7 用例）
```

### E2E `frontend/e2e/`

```
frontend/e2e/
├── CLAUDE.md                # E2E 测试详细指南
├── pages/                   # Page Object Model
├── fixtures/                # 自定义 fixtures（自动 DB 清理 + POM 注入）
├── helpers/                 # DB 清理工具（pg 直连 kms_test）
└── auth/                    # 登录注册 E2E（14 用例）✅
```

## 运行测试

```bash
# 后端测试
cd backend
pip install freezegun                # 安装测试依赖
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
npx vitest tests/documents/ -v       # 单个模块
npx vitest tests/tags/ -v            # 单个模块
npx vitest tests/ai/ -v              # 单个模块

# E2E 测试（需要前后端运行中，后端指向 kms_test）
cd frontend
npm run test:e2e                     # 全部 E2E
npx playwright test e2e/auth/ -v     # 单个模块
npx playwright test --headed         # 可视化浏览器
```

### 测试基础设施

- **后端**：PostgreSQL + asyncpg + NullPool（`kms_test` 测试库）
- **前端单元**：Vitest + RTL + MSW + jsdom
- **E2E**：Playwright + Chromium + POM 模式 + pg 直连 kms_test 清理

> 📖 详细指南见 [frontend/e2e/CLAUDE.md](../../frontend/e2e/CLAUDE.md)
