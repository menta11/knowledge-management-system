# 接手文档：AI 集成验证轮 + 修复（2026-06-10）

> 上一轮接手文档：AI Provider 集成（占位符替换 + 适配器层）。本轮在其基础上做**功能验证 + 修复**，并交付两个 commit。**当前最紧急的未解决问题是「UI 登录弹回登录页」，详见第四节。**

---

## 一、本次完成了什么

对上一轮的 AI 集成做端到端验证，修复验证中暴��的 5 个问题，整理提交。

### 提交
```
e45256c  fix: 接通文档搜索与文档 AI 问答，修正无 Provider 错误码与 loadUser
462c055  feat(ai): 集成多 Provider 适配器层，AI 功能端到端可用   ← 上一轮工作，本轮固化
```
（均在 `master` 分支，本项目一直直接提交到 master，无 PR 流程）

---

## 二、变更文件清单（commit `e45256c`）

| 文件 | 改动 |
|---|---|
| `backend/app/services/ai_providers/__init__.py` | 新增 `ProviderNotConfiguredError`；`get_default_provider` 无 provider 时改抛它（替代 `ValueError`） |
| `backend/app/api/v1/ai.py` | `_handle_ai_error` 新增 `ProviderNotConfiguredError → 503` 分支（置于 ValueError 前）；导入该异常；导入 `AIAskRequest` |
| `backend/app/schemas/ai.py` | 新增 `AIAskRequest(document_id, question)` |
| `backend/app/services/ai_service.py` | 新增 `ask_about_document(db, doc_id, question)` —— 基于单篇文档的无状态问答 |
| `backend/app/api/v1/ai.py` | 新增 `POST /ai/actions/ask` 路由 |
| `backend/app/services/document_service.py` | `list_documents` 加 `search` 参数 + `or_(title.ilike, content.ilike)` 过滤 |
| `backend/app/api/v1/documents.py` | `list_docs` 加 `search: str \| None = Query(None)` 并透传 |
| `backend/requirements.txt` | 补 `email-validator==2.*`（Pydantic EmailStr 依赖，原 CLAUDE.md 声称已补实则没有） |
| `frontend/src/api/ai.ts` | 新增 `ask({document_id, question})` |
| `frontend/src/components/editor/EditorSidePanel.tsx` | `AITab.handleSend` 由 `aiApi.summarize`（忽略输入）改为 `aiApi.ask`（真实问答） |
| `frontend/src/api/documents.ts` | `DocumentListParams` 加 `search?: string` |
| `frontend/src/store/documentStore.ts` | `fetchDocuments` 透传 `filters.search`（原是空 TODO 块） |
| `frontend/src/App.tsx` | 启动副作用：`useEffect` 内若 `isAuthenticated` 则调 `loadUser()`（修复刷新后 user 为 null） |
| `CLAUDE.md` | 同步：五大 AI 操作、错误映射补 `ProviderNotConfiguredError→503`、端点数 10→11、本次修复留痕、新增"已知问题"段 |

---

## 三、验证结果

### 本地已验证（无需 API Key，我用 httpx 跑通）
- ✅ 前端 `npx tsc -b` 类型检查通过
- ✅ 后端导入冒烟：**61 路由**（+1 = `/ai/actions/ask`），`ProviderNotConfiguredError` 可导入，无语法错
- ✅ 应用启动 + `/health` → 200；register/login/create-doc 链路打通
- ✅ **无 Provider 时 `summarize` → 503**（修复前是 404，证明 bug 真实存在）
- ✅ **无 Provider 时 `ask` → 503**（新端点存在 + 同错误路径）
- ✅ **搜索生效**：`search=Python`→1、`search=编程`→1、`search=不存在XYZ`→0（修复前三个都返回 1，参数被忽略）
- ✅ **登录 API 可用**：`POST /api/v1/auth/login {verifybot, Test1234!}` → 200 + access/refresh token；`/auth/me`、`/documents` 用该 token 均 200

### 尚未验证（需真实 API Key，应由人在 UI 走）
- ⏳ 真实 LLM 往返：配 Provider → 测试连接 → AI 对话 → 总结/标签 → **文档问答（新 /ask）**
- ⏳ 多 provider 类型（尤其 Anthropic 的 system-prompt 拆分路径）
- ⚠️ **UI 登录本身有问题（见下），导致 UI 端功能暂无法人工验收**

---

## 四、🔴 头号未解决问题：UI 登录后弹回登录页（无报错）

**症状**：在 UI 用 `verifybot / Test1234!` 登录，无任何错误提示，弹回登录页。

**已确认事实（重要，缩小范围）**：
- 登录 API **本身可用**（我用 httpx 在同代码上验证：返回 200 + token）
- `/auth/me`、`/documents` 用该 token 均 200
- ⇒ **不是凭据问题、不是后端鉴权问题，是前端跳转 / 拦截器 / 副作用问题**

**前端 auth 流现状（关键代码）**：
- `store/authStore.ts` `login()`：`setTokens` → `authApi.getMe()` → `set{user, isAuthenticated:true}`
- `store/authStore.ts` `loadUser()`：getMe 成功则 set；**失败则 `clearTokens()` + `set{user:null, isAuthenticated:false}`**
- `api/client.ts` 响应拦截器：**401 → 用 refresh_token 调 `/auth/refresh` → 成功重发原请求；失败 → `clearTokens()` + `window.location.href='/login'`**
- `App.tsx`（**本次新增**）：`useEffect([isAuthenticated, loadUser])` → `if (isAuthenticated) loadUser()`
- `App.tsx` `ProtectedRoute`：`!isAuthenticated → <Navigate to="/login">`

**排查方向（按优先级）**：
1. **先确认后端真在跑**：浏览器 DevTools → Network，看 `POST /api/v1/auth/login` 是否发出、状态码、响应体。若根本没成功（连接失败/CORS/代理）→ 8000 后端没起或 Vite 代理问题（用户上一轮的启动命令 `python uvicorn ...` 是错的，可能后端压根没起来）。
2. **若 login 返回 200 但随后被踢**：看 login 成功之后、跳转过程中**哪个请求返回 401**。最可能是登录后立即触发的 `loadUser()` 的 getMe，或某页面的初始 fetch。401 触发拦截器 → 若 refresh 也失败 → 清 token 跳 `/login`。
3. **重点怀疑本次 `App.tsx` 的 `loadUser` 副作用**（auth 流的最新改动）：登录后 `isAuthenticated` 置 true → 触发 `loadUser()` → 若 getMe 因任何原因 401 → 拦截器 → 清 token → 跳回登录。**快速二分验证**：临时注释 `App.tsx` 里那段 `useEffect`，看登录是否恢复正常；若恢复，说明是这段副作用引入的回归。
4. 检查 `client.ts` 拦截器是否**过于激进**：refresh 失败时无条件清 token 跳登录，即使原请求本可重试 / 即使是登录流程自身的请求。

**建议**：先用 `superpowers:systematic-debugging` 复现（DevTools Network + Console 抓 login → 跳转 → 跳回 的完整请求序列与状态码），定位到具体是哪个请求触发清 token，再动代码。**不要在没复现的情况下盲改。**

---

## 五、环境与测试数据注意事项

- **8000 端口可能有上一会话遗留的 uvicorn**（跑 commit-1 代码，**不含本次修复**）。Vite 代理 `/api` → 8000。要让 UI 跑新代码，必须重启 8000：
  ```bash
  cd backend && uvicorn app.main:app --reload --port 8000
  ```
  （注意是 `uvicorn ...` 或 `python -m uvicorn ...`，**不是** `python uvicorn ...`）
  若报端口占用：`netstat -ano | findstr :8000` 找 PID → `taskkill //PID <pid> //F`
- **验证用账号**：`verifybot / Test1234!`（邮箱 `verifybot@test.com`，DB id `e16939b6-df39-4706-8197-5c26bc47d682`），名下有一篇测试文档「搜索测试文档」（内容关于 Python 编程，可用于测搜索与文档问答）
- **数据库里的 DeepSeek provider 已被禁用**（`is_enabled=false`）：它的 `base_url` 配错（上游报 `Route /api/chat/completions not found`，多半填成 `.../api` 而非 `.../v1`），一直 502。可在设置页改对 base_url 后重新启用，或删除重配。
- 后端依赖装在**全局 Python**（无 venv）；PostgreSQL 5432 在线；前端 `node_modules` 已就绪。

---

## 六、剩余待实现（不阻塞当前功能，按优先级）

| 优先级 | 功能 | 现状 | 依赖 |
|---|---|---|---|
| **P0** | 修 UI 登录弹回 bug | 见第四节 | 前端排查 |
| P3 | 语义搜索 | `search_service.semantic_search` 返回空 | 装 pgvector + 取消注释 `Document.embedding` |
| P3 | SSE 流式对话 | `chat_stream` 适配器接口已就绪 | 新增 SSE 端点 + 前端 EventSource |
| P3 | Redis 缓存 | 配置就绪未使用 | 无 |
| — | 分享与评论 UI | 后端 API 已完成 | 前端 Modal/组件 |
| — | API Key 加密 | 当前 `ai_providers.api_key` 明文存储 | 接入加解密工具（CLAUDE.md 表格写的是"加密"，实现未做） |
| — | `tag` 列表筛选 | `/documents` 不支持 `tag` 参数（与 search 同类缺口） | 后端加 tag 过滤 |

---

## 七、文档同步状态

- `CLAUDE.md`：✅ 已同步本轮所有改动 + 已知问题段（**先读它**）
- `README.md`：✅ 修正启动步骤（`alembic upgrade head`，去掉误导的 autogenerate）+ 实现状态补搜索/问答
- 实施计划 `docs/superpowers/plans/2026-06-08-kms-implementation.md`：✅ 顶部加"已实现完毕"横幅（正文保留为历史记录，未回改）
- 设计文档 `docs/superpowers/specs/2026-06-08-kms-design.md`：未改（已确认的设计快照，不回溯）

> 注：本轮文档更新 + 本接手文档**尚未提交**（用户未明确要求 commit）。如需固化，建议单独一个 `docs:` commit。
