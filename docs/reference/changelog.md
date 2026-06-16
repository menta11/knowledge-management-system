# 变更日志

## 模块完成状态

| 模块 | 后端 | 后端测试 | 前端 | 前端测试 | E2E |
|------|:---:|:---:|:---:|:---:|:---:|
| 认证 | ✅ | ✅ 27用例 | ✅ | ✅ 15用例 | ✅ 14用例 |
| 文档 | ✅ | ✅ 103用例 | ✅ | ✅ 30用例 | — |
| 标签 | ✅ | ✅ 25用例 | ✅ | ✅ 13用例 | — |
| AI | ✅ | ✅ 27用例 | ✅ | ✅ 14用例 | — |
| 图谱 | ✅ | ✅ 30用例 | ✅ | ✅ 15用例 | — |
| 搜索 | ✅ | ✅ 25用例 | ✅ | ✅ 4用例 | — |
| 协作 | ✅ | ✅ 33用例 | ✅ | ✅ 20用例 | — |
| 设置 | ✅ | ✅ 26用例 | ✅ | ✅ 17用例 | — |
| 收藏/最近 | ✅ | ✅（含文档模块） | ✅ | ✅ 6用例 | — |

> 总计：后端 278 passed + 26 skipped · 前端 129 passed + 7 skipped · E2E 14 passed

## 详细历史

<details>
<summary>2026-06-16 · 协作模块前后端测试（重构版 v2.0）</summary>

### 后端测试（33 用例，31 pass + 2 skip）
- 分享管理：POST/GET/PUT/DELETE /shares（8 用例 + 3 异常 + 1 skip）
- 评论管理：GET/POST/PUT/DELETE /comments（8 用例 + 4 异常）
- 权限校验：非所有者/admin 禁止分享/查看、view 不能评论、仅作者编辑/删除
- 过期过滤：SQL UPDATE 直接改 `expires_at` 验证（freezegun 无法冻结 DB `func.now()`）
- 子评论级联：删除父评论后子评论 `parent_id` 置 NULL
- 发现 21 项设计文档 vs 实际代码差异，全部以代码为准

### 前端测试（20 用例，全部 pass）
- Shared.test.tsx：分享给我的页面加载 / 空状态 / 点击跳转 / 错误提示 / 总数显示
- CommentsTab.test.tsx：评论列表嵌套 / 发送 / 回复 / 编辑 / 删除 / 空状态 / 错误提示
- ShareTab.test.tsx：分享列表 / Modal + 用户搜索 / 提交分享 / 撤销 / 无权限 / 错误提示

### 测试基础设施
- msw-handlers.ts：新增 10 个 collaboration 相关 API handler
- factories.ts：新增 `mockDocumentShare` / `mockComment` / `mockUserSearchResult`
- CommentsTab 测试需 `useAuthStore.setState()` 初始化已登录用户

### 文档
- `backend/tests/collaboration/08-协作模块.md` — 后端测试文档 v2.0（21 项差异对齐）
- `frontend/tests/collaboration/09-协作模块.md` — 前端测试文档 v2.0
- 更新 testing.md / changelog.md / CLAUDE.md 测试统计

</details>

## 关键修复记录

以下为仍具有诊断价值的修复，如需排查类似问题可参考：

| 日期 | 问题 | 修复 |
|------|------|------|
| 2026-06-10 | passlib 1.7.4 不兼容 bcrypt 5.x | 改用 bcrypt 直接调用 |
| 2026-06-10 | 401 拦截器劫持登录失败响应，导致无错误提示 | `client.ts` 新增公开端点白名单 |
| 2026-06-10 | `migrations/env.py` autogenerate 生成空迁移 | 添加 `import app.models` |
| 2026-06-10 | AI 连接失败时文档已入库却报"导入失败" | `import_service.py` 新增 ConnectionError/RuntimeError catch |
| 2026-06-12 | `delete_conversation` FK 约束导致删除失败 | 先删消息再删对话 |
| 2026-06-12 | `generate_tags` 生成过多标签 | prompt 优化：限制 2-3 个 + 优先复用已有 |
| 2026-06-15 | `dependencies.py` 与 `auth.py` 双 session 导致改密码不生效 | `get_db` import 统一 |
| 2026-06-15 | 标签全局共享 → 用户间互相可见/修改 | 加 `owner_id` FK + `(name, owner_id)` 复合唯一 |
| 2026-06-15 | 图谱边重复创建 | 改为三重唯一（source+target+relation_type） |
| 2026-06-15 | 设置页 Provider 启用互斥未生效 | 启用一个时自动禁用其他所有 |
| 2026-06-16 | AI Provider 配置全局共享 → 用户间互相可见/修改 | `ai_providers.user_id` + `ai_provider_models.user_id` FK，全链路（model/schema/service/route/resolver）加 per-user 隔离 + 所有权校验 |
| 2026-06-16 | AI 对话删除无所有权校验 → 可删任意用户对话 | `delete_conversation` / `get_messages` / `send_message` / `save_messages` 加所有权校验 |
| 2026-06-16 | 协作模块全部端点无权限校验 | 8 个分享/评论端点补全所有权 + 访问控制 + 过期过滤 |
| 2026-06-16 | ORM 返回给 Pydantic `from_attributes` 触发懒加载 → MissingGreenlet | service 层返回纯 dict（手动构造字段），不走 from_attributes |
| 2026-06-16 | `soft_delete_document`（实为硬删除）仅清 `document_tags`，其余 6 类依赖（versions/shares/comments/favorites/views/edges）触发 FK 违反 500 | `hard_delete_document` 显式按序清理 7 类依赖 + 子文档 `parent_id` 置 NULL 提升为根 |

## 详细历史

<details>
<summary>2026-06-16 · 文档删除 FK 违反修复</summary>

### 问题
- 7 张表（`document_versions` / `document_shares` / `comments` / `favorites` / `document_views` / `knowledge_edges` / `documents.parent_id`）通过外键引用 `documents.id`，ORM 和迁移均未指定 `ondelete`，PG 默认 NO ACTION
- `soft_delete_document`（实际硬删除）仅清理 `document_tags`，其余依赖存在时 `db.delete(doc)` 触发 `IntegrityError` 500
- 被编辑过（99% 文档符合）、分享过、评论过、收藏过、浏览过、图谱中、有子文档 → 删除全部 500

### 修复
- 重命名为 `hard_delete_document`，明确语义
- 按依赖顺序显式清理 6 类子记录：tags → versions → shares → comments → favorites → views → edges
- 子文档 `parent_id` 置 NULL，提升为根节点（不级联删除子树）
- 单 `commit()`，原子性保证

### 测试
- `TestDeleteDocument` 新增 7 个回归用例 + 1 个综合用例（覆盖每类依赖）
- 文档模块总计 103 用例（96 passed + 7 skipped），原 93 用例（87 passed + 6 skipped）

</details>

<details>
<summary>2026-06-16 · 协作模块后端修复 + 前端 UI</summary>

### 后端安全修复
- 分享端点权限校验：share_document / get_document_shares / update_share / delete_share 补全所有权检查
- 评论端点权限校验：访问控制 + 过期分享过滤 + 仅作者编辑 + 作者/文档所有者删除
- 子评论级联：删除父评论时子评论 parent_id 置 NULL
- ShareCreate/ShareUpdate permission 字段改为 Literal 类型
- Comment.updated_at 添加 server_default
- 禁止分享给自己

### 后端 API 增强
- CommentResponse 新增 user 嵌套字段（CommentUserResponse）
- ShareResponse 新增 document_title / shared_by_username / shared_with_username
- 新增 GET /auth/users/search 用户搜索端点
- GET /documents + GET /documents/{id} 融合分享文档 + shared_permission / shared_by_username 字段
- 全文搜索/最近访问/自动补全均纳入分享文档范围，撤销分享后自动过滤

### 前端
- EditorSidePanel 新增 💬评论 和 👥分享 Tab
- CommentsTab：嵌套评论列表 + 新建/回复/编辑/删除 + 行内操作
- ShareTab：分享列表 + 搜索用户 + 权限选择 + 过期时间 + 撤销
- DocCard 分享标记：右上角"分享"角标 + 底部 👤 来自 xxx · 权限
- 编辑器权限横幅：👁️ 仅查看 / 💬 仅评论 / 可编辑三种模式
- TiptapEditor 支持 readOnly 模式，无权限时隐藏工具栏/删除/标签管理
- 版本 Tab 显示实际修改人（created_by_username）

### 修复
- ORM 懒加载 MissingGreenlet：service 层返回纯 dict，不走 from_attributes
- 被分享非 admin 用户不能分享/查看分享列表，后端+前端双重保护
- 只读权限不能评论（后端 check + 前端无输入框）
- 编辑权限可保存文档（PUT /documents 放权给 edit/admin 分享者）
- 版本记录 created_by 从 doc.owner_id 改为实际操作用户

</details>

<details>
<summary>2026-06-16 · AI Provider 用户级隔离 + 对话安全修复</summary>

### AI Provider 用户隔离（Bug Fix）
- **根因：** `AIProvider` / `AIProviderModel` 表无 `user_id` 列，导致一个用户配置的 AI 提供商被所有用户共享
- 数据模型：两张表添加 `user_id FK → users` + `index` + `owner` relationship
- 数据库迁移：`1899e489fbff` — 添加 nullable 列 → 回填 → NOT NULL → FK
- Service 层：`settings_service` 所有操作限定当前用户，互斥逻辑仅影响同用户
- Resolver 层：`get_default_provider` / `get_default_adapter` / `get_embedding_adapter` 新增 `user_id` 参数
- Route 层：6 个 settings 端点注入 `current_user.id`；更新/删除/测试/获取模型加所有权校验
- 调用链修复：`ai_service` / `search_service` / `embedding_service` / `graph_service` 全部透传 `user_id`

### AI 对话安全修复
- `DELETE /ai/conversations/{id}` 添加 `AIConversation.user_id` 所有权校验
- `GET /ai/conversations/{id}/messages` 同上
- `POST /ai/conversations/{id}/messages` 同上
- `POST /ai/conversations/{id}/messages/batch` 同上

### 测试
- 新增 `TestUserIsolation` 类（5 用例）：用户 A 看不到用户 B 的 Provider / 不能更新 / 不能删除 / 互斥不跨用户
- 设置模块总计 26 用例（24 passed + 2 skip）

</details>

<details>
<summary>2026-06-16 · 搜索模块前后端测试</summary>

- 后端搜索测试：fulltext + semantic + autocomplete + recent（25 用例，23 passed + 2 skip）
- 前端搜索测试：semantic + suggestions API 集成（4 用例）
- 图谱模块前后端测试完成（后端 30 用例 + 前端 15 用例）

**测试总计：** 后端 233 passed + 23 skipped · 前端 109 passed + 7 skipped

</details>

<details>
<summary>2026-06-15 · pgvector 语义搜索 + 图谱修复 + Chat/Embedding 分离</summary>

- pgvector v0.8.2 编译安装，documents.embedding 列启用
- semantic_search 从占位符改为真实向量搜索（cosine_distance）
- Embedding 自动生成管道（创建/编辑文档时自动调用 Provider）
- Chat/Embedding 模型分离：is_chat_enabled / is_embedding_enabled 独立开关
- 图谱模块权限修复：get_node_network 所有权检查 + 边操作权限验证
- 图谱前端修复：孤立节点显示 + 标题替代UUID + 全屏/导出/手动关联/编辑关联
- 知识图谱 AI 自动关联（POST /graph/auto-relate + 前端「AI 发现关联」按钮）
- 硅基流动接入（BAAI/bge-m3，1024维）+ 回填脚本

</details>

<details>
<summary>2026-06-15 · 设置模块功能补全 + 标签用户隔离</summary>

- 设置模块后端测试：21 用例（19 passed + 2 skip）
- 设置模块前端测试：17 用例（15 passed + 2 skip）
- 标签用户隔离修复：`tags` 表加 `owner_id` FK + 复合唯一约束
- 前端暗色模式：Ant Design darkAlgorithm + CSS 变量覆盖 + themeStore
- 前端设置页面补全：ProfilePanel / SecurityPanel / AppearancePanel

</details>

<details>
<summary>2026-06-12 · AI 面板功能化 + 标签模块测试</summary>

- AIPanel 重写：功能完整的 AI 对话面板（自由对话 + 快捷提示 + 文档选择器）
- `send_message` API 新增可选 `document_id` 参数
- AIPanel 和 AIChat 共享 Zustand store，对话互通
- 后端标签模块测试：25 用例（22 passed + 3 skip）
- 前端标签页面测试：13 用例（12 passed + 1 skip）
- 后端收藏/最近修复：`document_views` 表 + `is_favorited` 字段
- 前端收藏/最近测试：6 用例

</details>

<details>
<summary>2026-06-11 · 前端文档模块测试</summary>

- 前端文档模块测试重写：30 用例（29 passed + 1 skip）
- KnowledgeBase.test.tsx（13 用例）+ DocumentEditor.test.tsx（10 用例）+ ImportDocumentsModal.test.tsx（7 用例）
- 测试基础设施增强：factories + msw-handlers + test-utilsx

</details>

<details>
<summary>2026-06-10 · 文档导入 + 认证测试 + E2E</summary>

- 后端：解析器注册表（6 种格式）+ `POST /documents/import` + AI 自动打标签
- content_type ENUM 扩充至 10 个值
- 认证模块测试：27 用例（20 passed + 7 skip）
- 前端测试基础设施搭建：Vitest + RTL + MSW + jsdom
- 登录注册测试：15 用例
- Playwright E2E：14 用例
- 错误消息中文化（auth.py + dependencies.py）
- 测试基础设施重写：SQLite → PostgreSQL + asyncpg + NullPool

</details>

<details>
<summary>2026-06-08 · 项目初始化</summary>

- 13 张表 ORM 模型 + Alembic 迁移
- 8 个路由模块、~50 个端点
- JWT 双 Token 认证
- 全文搜索（PostgreSQL `plainto_tsquery`）
- AI Provider 适配器层（BaseAIProvider + 3 个适配器 + 工厂函数）
- 前端路由 + 布局 + 登录注册 + 知识库页面 + 文档编辑器
- 知识图谱页面（react-force-graph-2d）
- AI 对话页面

</details>
