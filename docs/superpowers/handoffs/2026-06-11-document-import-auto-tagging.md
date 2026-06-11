# 接手文档：文档导入 + AI 自动打标签 + 标签筛选（2026-06-11）

> 上一轮接手文档：前端登录注册测试 + 401 拦截器 bug 修复（`docs/superpowers/handoffs/2026-06-10-frontend-auth-test.md`）。本轮聚焦文档导入功能实现：6 种格式解析器、导入端点 + 自动 AI 打标签、content_type 改为自动格式标记、知识库页标签筛选芯片替换手动类型选择。

---

## 一、本次完成了什么

### 背景

系统最初的目标是「导入已有文档 → AI 分析 → 自动打标签」，但上一轮结束时只有手动新建文档功能，分类靠用户手动选 `content_type`（note/ai_chat/markdown/rich_text），真正能 AI 打标签的 `POST /ai/actions/tags` 却需要手动触发。本轮按 `docs/superpowers/specs/2026-06-10-document-import-auto-tagging-design.md` 设计文档，全面补齐这一核心定位缺口。

### 核心成果

1. **全格式文档导入**（7 种格式：md/txt/docx/pdf/xlsx/pptx/html，解析器注册表架构）
2. **导入后同步自动 AI 打标签**（复用现有 `ai_service.generate_tags`，无 Provider 时跳过不阻断导入）
3. **content_type 从手动分类改为自动格式标记**（ENUM 扩充至 10 个值，创建 Modal 去掉类型选择，导入按扩展名自动设）
4. **知识库页筛选条替换为标签芯片**（`GET /documents?tag=xxx` + 前端动态标签芯片 + 视图切换保留）

---

## 二、变更文件清单

### 后端代码改动

| 文件 | 改动 |
|---|---|
| `backend/app/models/document.py` | `content_type` ENUM 定义扩充至 10 个值（+ pdf/docx/xlsx/pptx/html/plain_text） |
| `backend/app/services/document_service.py` | `list_documents` 新增 `tag` 参数，join `document_tags` + `tags` 过滤 |
| `backend/app/api/v1/documents.py` | 新增 `POST /import` 路由 + 错误映射（415/413/422）；`list_docs` 新增 `tag` 查询参数 |
| `backend/app/schemas/document.py` | 新增 `DocumentImportResponse`（document + tags + tag_status）|
| `backend/requirements.txt` | +7 个解析依赖（python-docx/pypdf/openpyxl/python-pptx/beautifulsoup4/markdown/chardet）|

### 后端新增文件

| 文件 | 说明 |
|---|---|
| `backend/app/services/parsers/__init__.py` | `ParsedDocument` 数据结构 + 注册表装饰器 + `parse()` 分发 + 自定义异常 |
| `backend/app/services/parsers/text.py` | `.txt` 纯文本解析（UTF-8/chardet 编码检测 + 段落拆分 + HTML 转义）+ `.md` Markdown 解析 |
| `backend/app/services/parsers/docx.py` | `.docx` Word 解析（段落/标题 → HTML） |
| `backend/app/services/parsers/pdf.py` | `.pdf` PDF 文本提取 + 空内容检测（扫描件提示） |
| `backend/app/services/parsers/office.py` | `.xlsx` 表格解析（→ `<table>`）+ `.pptx` 幻灯片文本提取 |
| `backend/app/services/parsers/html.py` | `.html/.htm` HTML 解析（去脚本/样式 + 白名单标签过滤） |
| `backend/app/services/import_service.py` | 导入编排（解析 → 建文档 → 同步 AI 打标签），`FileTooLargeError` |
| `backend/migrations/versions/9529583a738b_add_import_content_types.py` | `ALTER TYPE content_type ADD VALUE` × 6 |

### 前端代码改动

| 文件 | 改动 |
|---|---|
| `frontend/src/pages/KnowledgeBase.tsx` | 加导入按钮 + ImportDocumentsModal 挂载；创建 Modal 去掉文档类型 Select；筛选条从 CONTENT_TYPES 改为标签芯片（tagsApi.list + 动态渲染） |
| `frontend/src/api/documents.ts` | 新增 `documentsApi.import()`（FormData + multipart） |
| `frontend/src/types/document.ts` | 新增 `DocumentImportResponse` 接口 |
| `frontend/tests/msw-handlers.ts` | 新增 `POST /documents/import` MSW handler |

### 前端新增文件

| 文件 | 说明 |
|---|---|
| `frontend/src/components/ImportDocumentsModal.tsx` | 拖拽多选 + 逐篇进度 + 汇总 toast + 失败原因展示 |

### 后端测试（全部新建）

| 文件 | 说明 |
|---|---|
| `backend/tests/documents/parsers/test_registry.py` | 注册表 12 用例 |
| `backend/tests/documents/parsers/test_text.py` | .txt 5 用例 + .md 4 用例 |
| `backend/tests/documents/parsers/test_docx.py` | .docx 3 用例（含 HTML 转义验证） |
| `backend/tests/documents/parsers/test_pdf.py` | .pdf 3 用例（含空内容 → EmptyContentError） |
| `backend/tests/documents/parsers/test_office.py` | .xlsx 2 用例 + .pptx 2 用例 |
| `backend/tests/documents/parsers/test_html.py` | .html 3 用例（结构保留 + 脚本去除） |
| `backend/tests/documents/conftest.py` | 文档模块 auth_headers fixture |
| `backend/tests/documents/test_import.py` | 导入集成 7 用例（happy/skip/providerless/format/too-large/empty-pdf/title-override） |
| `backend/tests/documents/test_tag_filter.py` | 标签筛选集成 3 用例（匹配/不存在/组合 search） |

### 前端测试（全部新建）

| 文件 | 说明 |
|---|---|
| `frontend/tests/documents/ImportDocumentsModal.test.tsx` | 渲染 + 关闭 + 取消按钮 3 用例 |

### 文档更新

| 文件 | 改动 |
|---|---|
| `CLAUDE.md` | 实现状态（后端 3 条 + 前端 3 条）+ 新增「文档导入轮」修复记录 + 时间戳更新到 2026-06-11 |
| `docs/superpowers/specs/2026-06-10-document-import-auto-tagging-design.md` | 设计文档（已提交） |
| `docs/superpowers/plans/2026-06-10-document-import-auto-tagging.md` | 实施计划（已提交） |

---

## 三、实现要点

### 解析器注册表架构

- 装饰器模式：`@_register(["ext"])` 将解析器函数注册到 `_PARSER_REGISTRY` dict，`parse()` 按扩展名分发。
- 统一接口：所有解析器签名为 `(filename: str, raw: bytes) -> ParsedDocument`，输出归一化 HTML。
- **关键坑**：解析器模块必须被导入才能触发 `@_register`。在 `parsers/__init__.py` 底部用 `from app.services.parsers import text, docx, pdf, office, html` 批量导入。否则注册表为空，所有文件都报 415。
- 所有解析器输出文本片段需 HTML 转义（`& < >`），除非来源本身是受信任 HTML（markdown 库输出、bs4 清洗结果）。

### content_type ENUM 迁移

- Alembic `op.execute("ALTER TYPE content_type ADD VALUE 'xxx'")` 逐个加值。
- **关键坑**：测试库（`kms_test`）用 `Base.metadata.create_all()` 建表，不会跑迁移。必须在 `models/document.py` 中也更新 ENUM 定义，并对 `kms_test` 手动跑 `ALTER TYPE ADD VALUE`（或直接重新 CREATE TYPE）。

### Tiptap 编辑器限制

- Tiptap 只认 HTML：`setContent(content)` 把传入字符串当 HTML 解析，纯文本会丢换行变成一坨。
- 所以所有解析器输出**必须是 HTML**。`.txt` 包 `<p>`、`.md` 用 markdown 库转 HTML、`.docx` 段落映射 `<p>/<h1-3>`、`.xlsx` 构建 `<table>`。

### 导入端点设计

- `POST /documents/import` 用 `multipart/form-data`（`UploadFile`），**必须放在 `/tree` 路由之前**以匹配纯路径 `/import`。FastAPI 按代码顺序匹配路由。
- 错误映射：`UnsupportedFormatError → 415`、`FileTooLargeError → 413`、`EmptyContentError/ParseError → 422`。
- 无 AI Provider 时 `generate_tags` 抛 `ProviderNotConfiguredError`，import_service 捕获后设置 `tag_status="skipped"`，文档本身照常建成。

---

## 四、测试结果

```
后端: 46 passed in 36.53s
前端: 18 passed (15 auth + 3 import modal)
```

### 后端详细

| 测试文件 | 用例数 | 重点覆盖 |
|---------|--------|---------|
| test_registry.py | 12 | ParsedDocument / ContentTypeForExt / ParseDispatch（含不支持扩展名抛异常）|
| test_text.py | 9 | UTF-8 中文 / 段落拆分 / HTML 转义 / 文件名标题 / Markdown 标题列表代码 |
| test_docx.py | 3 | 标题映射 h1-h3 / 空文档 / HTML 实体转义 |
| test_pdf.py | 3 | 文本提取 / 多段落 / 空 PDF → EmptyContentError |
| test_office.py | 4 | xlsx 表格 + 空工作簿 / pptx 幻灯片 + 空演示 |
| test_html.py | 3 | body 提取 / script/style 去除 / 空 body |
| test_import.py | 7 | md 导入 201 / 无 Provider → skipped / txt plain_text / title 覆盖 / 不支持格式 415 / 超大 413 / 空 PDF 422 |
| test_tag_filter.py | 3 | 按标签筛选 / 不存在标签 → 空 / tag+search 组合 |

### 前端详细

| 测试文件 | 用例数 | 重点覆盖 |
|---------|--------|---------|
| Login.test.tsx | 6 | 登录渲染/成功跳转/失败提示/必填拦截/loading/导航 |
| Register.test.tsx | 9 | 注册渲染/成功登录/重复用户/邮箱/密码/确认/必填/用户名/导航 |
| ImportDocumentsModal.test.tsx | 3 | Modal 打开/关闭/取消按钮 |

### Smoke 测试

```bash
# 导入一篇 Markdown
curl -X POST http://localhost:8000/api/v1/documents/import \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test.md"
# → 201, title=test, content_type=markdown, tag_status=skipped, content=<h1>...</h1>
```

---

## 五、实现中发现并修复的���题

### 解析器注册表为空导致所有文件 415

- **现象**：导入 .md 文件收到 415 Unsupported Media Type，仅不支持的扩展名（.bin）预期 415。
- **根因**：`_PARSER_REGISTRY` 靠各解析器模块的 `@_register` 装饰器填充，但 `import_service` 只导入了 `parsers/__init__.py`，未触发子模块导入。
- **修复**：在 `parsers/__init__.py` 底部加 `from app.services.parsers import text, docx, pdf, office, html`。

### 测试库 content_type ENUM 不包含新值

- **现象**：导入 .txt 文件报 DBAPIError `InvalidTextRepresentationError: content_type invalid value "plain_text"`。
- **根因**：`kms_test` 用 `create_all()` 建表，不跑迁移。迁移只往生产库加值。模型中的 ENUM 虽已更新，但已有的 ENUM 类型不会被重建。
- **修复**：对 `kms_test` 手动执行 `ALTER TYPE content_type ADD VALUE 'plain_text'`（等 6 个值）。后续如果在干净库上重建，更新后的模型会包含所有值。

### Markdown 解析器 codehilite 扩展兼容

- **现象**：markdown 库的 `codehilite` 扩展需要 Pygments，未安装时不报错但代码块不带高亮标签。
- **处理**：不作为硬依赖，`codehilite` 是可选的——有 Pygments 则高亮，没有则代码块正常渲染（仅 `<code>`）。

---

## 六、后续工作建议

### 按优先级

| 优先级 | 任务 | 说明 |
|--------|------|------|
| P1 | 编写其余模块测试 | documents/tags/ai/graph/collaboration/search/settings（参照 `tests/auth/` 和 `tests/documents/` 模式，前后端对称） |
| P2 | 知识库页 Document 卡片显示标签 | 当前 `DocCard` 支持 `tags` prop，但 KnowledgeBase 页未传入实际标签数据（`GET /documents` 未 join tags） |
| P2 | 标签颜色自动分配 | AI 生成的标签 color 为 null，TagPill 默认灰色。可考虑按命名规则自动配色 |
| P3 | 语义搜索 | 安装 pgvector + 取消注释 `Document.embedding` + embedding 管线 |
| P3 | SSE 流式对话 | `chat_stream` 适配器接口已就绪 |
| P3 | Redis 缓存 | 配置就绪未使用 |
| — | 分享与评论 UI | 后端 API 已完成，前端待补 |
| — | API Key 加密 | `ai_providers.api_key` 明文存储 |

### 编写其他模块测试的流程

1. 阅读原始测试文档（若存在）
2. 阅读对应模块的实际代码，列出差异
3. 按 `backend/tests/{module}/` 或 `frontend/tests/{module}/` 目录结构编写
4. 必要时补充 MSW handlers 或后端 fixture
5. `cd backend && PYTHONPATH=. python -m pytest tests/{module}/ -v` 或 `cd frontend && npx vitest run tests/{module}/ -v`

---

## 七、环境注意事项

- **后端依赖**：已在全局 Python 新增 7 个解析库（python-docx/pypdf/openpyxl/python-pptx/beautifulsoup4/markdown/chardet）+ 测试用 reportlab。`backend/requirements.txt` 已同步。
- **测试库 ENUM**：`kms_test` 已手动执行 `ALTER TYPE content_type ADD VALUE`（6 个新值）。如果重建 kms_test，`create_all` 会用更新后的模型创建含所有 10 个值的 ENUM。
- **迁移**：Alembic migration `9529583a738b` 已执行（生产库 + 测试库）。新接手者若在全新 DB 上部署，正常 `alembic upgrade head` 即可。
- **Python 路径**：后端测试需 `PYTHONPATH=.` 前缀才能找到 `app` 模块。
- **已清 8000 端口**：上一轮验收时遗留的 uvicorn 进程已 kill。
- **验证账号**：`verifybot / Test1234!`（邮箱 `verifybot@test.com`），名下有一篇「搜索测试文档」和一���本次导入的「test_import」。
- **前端测试无需后端**：MSW 拦截所有 API 请求，可独立运行。

---

## 八、文档同步状态

- `CLAUDE.md`：✅ 已同步（实现状态 + 修复记录 + 时间戳更新到 2026-06-11）
- `docs/superpowers/specs/2026-06-10-document-import-auto-tagging-design.md`：✅ 已提交（设计文档）
- `docs/superpowers/plans/2026-06-10-document-import-auto-tagging.md`：✅ 已提交（实施计划）
- 上一轮接手文档：未改（历史记录，不回溯）
- 本轮接手文档：✅ 本文件（`docs/superpowers/handoffs/2026-06-11-document-import-auto-tagging.md`）
- `README.md`：未改（本次无重大架构变更影响 README）
