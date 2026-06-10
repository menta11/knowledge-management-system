# 设计文档：文档导入 + AI 自动打标签 + 标签筛选（2026-06-10）

> 状态：已与用户 brainstorm 确认，待写实现计划。
> 关联：系统初始设计快照 `docs/superpowers/specs/2026-06-08-kms-design.md`（不回溯，本文件为独立增量 spec）。

---

## 1. 背景与目标

做这个知识管理系统的初衷是**把过去积累的文档导入系统，由 AI 分析并打标签**。但当前实现与此相悖：

- **只有「新建文档」（手敲），没有「导入」**——无法批量纳入已有文档。
- **分类被设计成「手动选固定文档类型」**（`content_type` ENUM：note/ai_chat/markdown/rich_text），而真正该承担分类的 **AI 自动标签**却被放在需要手动触发的角落（`POST /ai/actions/tags`）。

### 目标（本次交付）

1. 支持**导入**多种格式的已有文档（md/txt/docx/pdf/xlsx/pptx/html）。
2. 导入后**同步自动用 AI 打标签**（复用现有 `ai_service.generate_tags`）。
3. 把 `content_type` **重新定位为「格式/来源」标记并改为自动**，移除手动类型选择的负担。
4. **知识库页筛选条从 `content_type` 改为标签筛选**——后端 `/documents` 支持 `tag` 参数，前端用标签芯片替换原有的文档类型芯片。

### 非目标（明确排除，见 §11）

- 不保留原始文件二进制（只抽文本）
- 导入后不自动生成总结（总结仍手动触发）
- 不做扫描版 PDF 的 OCR
- 不并发导入（顺序即可）

---

## 2. 关键决策（已确认）

| 决策 | 选择 | 理由 |
|------|------|------|
| 导入格式范围 | md/txt/docx/pdf/xlsx/pptx/html（全要） | 用户语料混合来源 |
| AI 分析时机 | **同步自动、仅打标签**（总结仍手动） | 1 次 LLM 调用，无需后台框架；总结留给用户在详情页触发 |
| `content_type` 处置 | **保留但改为自动标记**（导入按文件格式自动设） | 它是技术属性，移除会破坏编辑器渲染；分类交给 AI 标签 |
| 架构 | **解析器注册表 + 单文件导入端点 + 前端批量循环**（方案 A） | 逐篇进度、复用标签管线、零新基础设施 |
| 决策点 ① ENUM vs VARCHAR | **扩充 ENUM** | 改动最小、安全；VARCHAR 留作未来选项 |
| 决策点 ② 扫描版 OCR | **本期不做**（提不出文本时提示） | 成本高，YAGNI |
| 批量导入 | 支持（一次多选/拖拽多个） | 用户有积累语料 |
| 原始文件 | 不存（只抽文本入 `content`） | YAGNI |
| 知识库筛选 | **标签筛选替换 content_type 筛选**（后端 + 前端） | 标签是真正的分类维度；content_type 退化为格式标记 |

---

## 3. 关键技术约束（已核实）

**Tiptap 编辑器只认 HTML。** `frontend/src/components/editor/TiptapEditor.tsx`：
- `content` 是字符串，`onUpdate` 吐 `editor.getHTML()`，外部变化靠 `editor.commands.setContent(content)` 同步。
- Tiptap 把传入字符串当 HTML 解析——**纯文本会丢失换行变成一坨**。

**结论：导入解析出的文本必须先归一化为 HTML 再存入 `content`。** `content` 永远是 HTML；`content_type` 只标记来源格式。每个解析器负责输出 HTML。

---

## 4. 数据模型与迁移

### `content_type` ENUM 扩充

新增值：`pdf / docx / xlsx / pptx / html / plain_text`（保留原 `note / ai_chat / markdown / rich_text`）。

迁移要点：
- **Alembic autogenerate 检测不到 ENUM 新增值**，必须手写迁移。
- 用 `op.execute("ALTER TYPE content_type ADD VALUE 'pdf'")` 逐个添加。
- PostgreSQL 12+ 允许 `ADD VALUE` 在事务内执行（新值在事务提交后可用，迁移无碍）。
- 迁移文件：`migrations/versions/<rev>_add_import_content_types.py`，含 `upgrade`（加值）与 `downgrade`（注：PG 不支持直接删 ENUM 值，`downgrade` 记录为 no-op 并注释说明）。

### `content_type` 映射表（扩展名 → 值）

| 扩展名 | content_type |
|--------|--------------|
| `.md` / `.markdown` | `markdown` |
| `.txt` | `plain_text` |
| `.docx` | `docx` |
| `.pdf` | `pdf` |
| `.xlsx` | `xlsx` |
| `.pptx` | `pptx` |
| `.htm` / `.html` | `html` |
| 手动新建 | `note`（默认）/ `rich_text` |
| AI 对话产物 | `ai_chat`（既有，不变） |

---

## 5. 架构总览

```
[前端 ImportDocumentsModal]
   └─ 逐篇 POST /api/v1/documents/import (multipart, 单文件)
        └─ [import_service.import_document]
             ├─ parsers 注册表按扩展名分发 → {title, content_html}
             ├─ document_service.create_document（content_type 自动设）
             └─ ai_service.generate_tags（try；无 Provider 则跳过）
        └─ 返回 {document, tags, tag_status}
   └─ 全部完成后 fetchDocuments 刷新 + 汇总 toast

[前端 KnowledgeBase 标签筛选]
   └─ 页面加载时 tagsApi.list() → 渲染标签芯片
   └─ 点击标签 → GET /documents?tag=xxx → 后端 join document_tags + tags 过滤
```

零新基础设施（无 Celery / BackgroundTasks）。

---

## 6. 后端设计

### 6.1 解析器注册表 `backend/app/services/parsers/`

统一接口：

```python
# parsers/__init__.py
from dataclasses import dataclass

@dataclass
class ParsedDocument:
    title: str          # 默认取文件名去扩展名
    content_html: str   # 归一化后的 HTML

# 每个解析器签名: (filename: str, raw: bytes) -> ParsedDocument
# 注册表: 扩展名 -> 解析器函数
def parse(filename: str, raw: bytes) -> ParsedDocument: ...  # 分发；未知扩展名抛 UnsupportedFormatError
```

解析器实现（每个文件一个，便于独立测试）：

| 模块 | 扩展名 | 库 | 处理 |
|------|--------|----|------|
| `text.py` | .md/.markdown | `markdown` | md→HTML（保留标题/列表/代码结构）|
| `text.py` | .txt | 内置 | UTF-8 解码；按段落（`\n\n`，回退 `\n`）拆分，每段转义后包 `<p>` |
| `docx.py` | .docx | `python-docx` | 遍历段落，按样式映射（Heading 1/2/3→`<h1-3>`，其余→`<p>`），文本转义 |
| `pdf.py` | .pdf | `pypdf` | 逐页 `extract_text()`，按空行分段，每段 `<p>`；提取不到文本时抛 `EmptyContentError`（疑似扫描件）|
| `office.py` | .xlsx | `openpyxl` | 遍历 sheet 行构建 `<table>`（每行 `<tr>`、每格 `<td>`；编辑器 Table 扩展已启用可渲染）|
| `office.py` | .pptx | `python-pptx` | 每张幻灯片的文本框 → `<p>` |
| `html.py` | .htm/.html | `beautifulsoup4` | 取 `body`，移除 `<script>/<style>`，清洗后保留基本结构标签（p/h1-3/ul/ol/li/a/strong/em/code）|

通用约束：
- 所有解析器输出的文本片段必须**转义 HTML 特殊字符**（`& < >`），除非该片段本身就是受信任的 HTML（如 markdown 库输出、bs4 清洗结果）。
- `title`：`os.path.splitext(os.path.basename(filename))[0]`；空则回退 `"未命名文档"`。

自定义异常：`UnsupportedFormatError`、`ParseError`、`EmptyContentError`。

### 6.2 导入编排 `backend/app/services/import_service.py`

```python
async def import_document(
    db: AsyncSession,
    owner_id: uuid.UUID,
    filename: str,
    raw: bytes,
    title_override: str | None = None,
    parent_id: uuid.UUID | None = None,
) -> ImportResult: ...
```

流程：
1. 校验大小（≤ 20MB，否则 `FileTooLargeError`）。
2. `parsers.parse(filename, raw)` → `ParsedDocument`（捕获 `UnsupportedFormatError`/`ParseError`/`EmptyContentError` 原样向上抛，由路由映射状态码）。
3. `document_service.create_document(db, owner_id, {title, content, content_type})`，其中：
   - `title = title_override or parsed.title`
   - `content = parsed.content_html`
   - `content_type = content_type_for_ext(filename)`（见 §4 映射表）
4. **自动打标签**：`try: tags = await ai_service.generate_tags(db, doc.id)`；`except ProviderNotConfiguredError: tag_status="skipped"`。文档本身已建成，不因无 Provider 失败。
5. 返回 `ImportResult(document, tags, tag_status, message)`。

### 6.3 路由 `POST /api/v1/documents/import`

- 请求：`multipart/form-data`，字段 `file: UploadFile`（必填）、`title: str | None`、`parent_id: UUID | None`。
- 响应：`DocumentImportResponse { document: DocumentResponse, tags: list[str], tag_status: Literal["generated","skipped"], message: str | None }`，状态码 **201**。
- 错误映射（在路由层）：
  - `UnsupportedFormatError` → 415 `不支持的文件格式: .xxx`
  - `FileTooLargeError` → 413 `文件过大（上限 20MB）`
  - `EmptyContentError` → 422 `无法提取文本内容（疑似扫描版 PDF，暂不支持 OCR）`
  - `ParseError` → 422 `解析失败: <原因>`
  - 其余异常 → 500（兜底）
- 文本编码：`.txt` 解析器先按 UTF-8 解码，失败用 `chardet` 检测后解码。

### 6.4 新增 Schema（`backend/app/schemas/document.py`）

```python
class DocumentImportResponse(BaseModel):
    document: DocumentResponse
    tags: list[str]
    tag_status: Literal["generated", "skipped"]
    message: str | None = None
```

### 6.5 文档列表支持标签筛选（`GET /api/v1/documents`）

现有 `list_documents` 服务接受 `content_type` 和 `search` 参数，新增 `tag` 参数：

- **`document_service.list_documents`**：新增 `tag: str | None = None` 参数。当提供时，在查询中 join `document_tags` + `tags`，添加 `Tag.name == tag` 条件。
- **`documents.py` 路由 `list_docs`**：新增 `tag: str | None = Query(None)` 查询参数，透传到服务层。
- 标签名精确匹配（大小写敏感，与标签页展示一致）。
- 筛选组合：`tag` 可与 `content_type`、`search` 同时使用（AND 关系）。

---

## 7. 前端设计

### 7.1 `ImportDocumentsModal`（新组件）

- AntD `Upload`（`multiple` + `drag`），不立即上传，仅收集 `FileList`。
- 点「开始导入」后**顺序**处理：对每个文件调 `documentsApi.import(file)`，维护每项状态：
  - `pending` → `processing`（请求中：后端单次同步完成 解析+建文档+打标签）→ `done` / `failed`
  - 失败项显示后端返回的 `detail` 原因。
- 全部完成后：`useDocumentStore.fetchDocuments()` 刷新列表 + 汇总 toast「成功导入 N 篇，M 篇已自动打标签；K 篇失败」。
- 支持中途「关闭」（已完成的保留，未处理的不导入）。

### 7.2 入口与改动

- **`KnowledgeBase.tsx`**：TopBar `actions` 在「新建文档」旁加「导入文档」按钮（`UploadOutlined` 图标），打开 `ImportDocumentsModal`。
- **`KnowledgeBase.tsx` 创建 Modal**：去掉「文档类型」`Select`（267-273 行），只留标题（手动新建默认 `note`，由后端 schema 默认值保证）。
- **`KnowledgeBase.tsx` 筛选条**：删除 `CONTENT_TYPES` 常量和按 `content_type` 筛选的芯片。改为：
  - 页面加载时调用 `tagsApi.list()` 获取全部标签（`usage_count` 降序排列）。
  - 渲染标签芯片：「全部」+ 每个标签显示名称和文档数（`tag.usage_count`）。
  - 点击标签 → `setFilters({ tag: tagName || undefined })`（复用现有 `DocumentFilters.tag` 和 `documentStore` 透传逻辑）。
  - 标签芯片样式复用 `TagPill` 组件的配色。
  - 如果标签数量过多（>10），只展示前 10 个（按 usage_count 降序），末尾显示「…查看全部」链接跳转到 `/tags`。

### 7.3 API 与类型

- `frontend/src/api/documents.ts` 新增：
  ```ts
  import(file: File, opts?: { title?: string; parent_id?: string }): Promise<DocumentImportResponse>
  ```
  实现为 `FormData` + `apiClient.post('/documents/import', form, { headers: {'Content-Type':'multipart/form-data'} })`。
- `frontend/src/types/` 新增 `DocumentImportResponse` 类型，与后端 schema 对应。
- **标签筛选无需改 API 层**：`DocumentListParams` 已有 `tag?: string`，`DocumentFilters` 已有 `tag?: string`，`documentStore.fetchDocuments` 已透传 `filters.tag`。后端 `tag` 参数到位后前端自动生效。

---

## 8. 数据流（端到端）

1. 用户在知识库页点「导入文档」→ Modal 选/拖多个文件 → 点「开始导入」。
2. 前端逐文件：`POST /api/v1/documents/import`（multipart）。
3. 后端 `import_document`：解析 → 建文档（`content_type` 自动）→ `generate_tags`（无 Provider 则跳过）→ 返回。
4. 前端 Modal 更新该项状态（processing → ✅完成 / ❌失败+原因）。
5. 全部完成 → `fetchDocuments()` 刷新 → 汇总 toast。
6. 用户点开任一导入文档 → Tiptap 正常渲染 HTML 内容 → 卡片/详情显示 AI 标签。

### 标签筛选流
1. 知识库页加载时 → `tagsApi.list()` 获取标签列表（按 usage_count 降序）。
2. 渲染标签芯片（全部 + 各标签）。
3. 点击某标签 → `setFilters({ tag: tagName })` → `documentStore.fetchDocuments()` → `GET /documents?tag=xxx`。
4. 后端 join `document_tags` + `tags` 过滤 → 返回该标签下的文档。
5. 点「全部」→ `setFilters({ tag: undefined })` → 恢复全部文档。

---

## 9. 错误处理（汇总）

| 场景 | 行为 |
|------|------|
| 不支持的扩展名 | 该篇 415，前端标记失败+原因，**继续其余篇** |
| 解析异常 | 该篇 422，前端标记失败+原因，继续其余篇 |
| PDF 提取不到文本（疑似扫描件） | 该篇 422 +「疑似扫描件」提示，继续其余篇 |
| 文件 > 20MB | 该篇 413 拒绝 |
| 未配置 AI Provider | 文档**照常建成**（201），`tag_status="skipped"`；汇总 toast「未配置 AI Provider，N 篇未自动打标签」 |
| 文本编码非 UTF-8 | `chardet` 检测后解码 |
| 单篇失败 | 不影响其他篇（前端循环继续）|

---

## 10. 测试策略（前后端对称，沿用现有基建）

### 后端 `backend/tests/documents/`
- `parsers/test_text.py` / `test_docx.py` / `test_pdf.py` / `test_office.py` / `test_html.py`：每解析器用夹具样例文件断言 `{title, content_html}`（含 HTML 转义、结构保留）。
- `test_import.py`（集成，`POST /documents/import`）：
  - happy path（md 导入 → 201 + document + tags）
  - 无 Provider → 201 + `tag_status="skipped"`（文档已建）
  - 不支持格式 → 415
  - 超大文件 → 413
  - 自动打标签回填（断言 `document_tags` 关联 + `tag.usage_count` 增长）
- `test_tag_filter.py`（集成，`GET /documents?tag=xxx`）：
  - 创建若干文档并打上不同标签 → 按 tag 筛选 → 断言结果仅含该标签的文档
  - 不存在的 tag 名 → 返回空列表
  - tag 与 search 组合筛选
- 沿用 `backend/tests/conftest.py` 的 PostgreSQL + asyncpg + NullPool 基建。

### 前端 `frontend/tests/documents/`
- `ImportDocumentsModal.test.tsx`（MSW）：
  - 渲染 + 多文件上传交互
  - 逐篇进度态（pending→processing→done）断言
  - 单篇失败展示原因、其余继续
  - 完成后 `fetchDocuments` 被调用 + 汇总 toast 文案
- `KnowledgeBase.filter.test.tsx`（MSW）：
  - 标签芯片渲染（从 mock tagsApi.list 返回的数据）
  - 点击标签 → 请求含 `tag` 参数
  - 点「全部」→ 参数清除
- 沿用 `frontend/tests/` 的 Vitest + RTL + MSW 基建。

---

## 11. 范围边界（YAGNI）

- ❌ 不保留原始文件二进制（要原件可重新导入）
- ❌ 导入不自动生成总结（手动触发 `POST /ai/actions/summarize`）
- ❌ 不做 OCR（扫描件提示）
- ❌ 不并发导入（顺序循环即可）

---

## 12. 验收标准

- [ ] 可导入 .md/.txt/.docx/.pdf/.xlsx/.pptx/.html 七种格式，单次可多选/拖拽多个。
- [ ] 每篇导入后**同步自动打上 AI 标签**（已配 Provider 时），卡片/详情可见标签。
- [ ] 导入的文档在 Tiptap 编辑器中能正常渲染（HTML 结构保留，非一坨纯文本）。
- [ ] `content_type` 按文件格式自动设置，全程无手动类型选择（含手动新建 Modal）。
- [ ] 未配 Provider 时文档照常建成，仅跳过标签，并有清晰汇总提示。
- [ ] 单篇失败（坏格式/解析失败/超大）不阻断其余篇，失败原因可见。
- [ ] **知识库页筛选条显示标签芯片**（全部 + 各标签），点击可按标签筛选文档，后端 `GET /documents?tag=xxx` 正确过滤。
- [ ] 后端解析器单测 + 导入集成测试 + 标签筛选测试通过；前端 Modal + 标签筛选测试通过。

---

## 13. 影响的文件清单（供实现计划参考）

**新增（后端）：**
- `backend/app/services/parsers/__init__.py`（`ParsedDocument` + 注册表 + `parse()` + 异常）
- `backend/app/services/parsers/text.py`
- `backend/app/services/parsers/docx.py`
- `backend/app/services/parsers/pdf.py`
- `backend/app/services/parsers/office.py`
- `backend/app/services/parsers/html.py`
- `backend/app/services/import_service.py`
- `migrations/versions/<rev>_add_import_content_types.py`

**修改（后端）：**
- `backend/app/schemas/document.py`（+ `DocumentImportResponse`）
- `backend/app/api/v1/documents.py`（+ `POST /import` 路由 + 错误映射；+ `tag` 查询参数）
- `backend/app/services/document_service.py`（+ `tag` 参数 + join 逻辑）
- `backend/requirements.txt`（+ python-docx/pypdf/openpyxl/python-pptx/beautifulsoup4/markdown/chardet）

**新增（前端）：**
- `frontend/src/components/ImportDocumentsModal.tsx`
- `frontend/tests/documents/ImportDocumentsModal.test.tsx`
- `frontend/tests/documents/KnowledgeBase.filter.test.tsx`

**修改（前端）：**
- `frontend/src/api/documents.ts`（+ `import()`）
- `frontend/src/types/`（+ `DocumentImportResponse`）
- `frontend/src/pages/KnowledgeBase.tsx`（+ 导入按钮/Modal；创建 Modal 去掉类型选择；筛选条从 content_type 改为标签芯片）

**新增（后端测试）：**
- `backend/tests/documents/parsers/test_*.py`、`backend/tests/documents/test_import.py`、`backend/tests/documents/test_tag_filter.py`

---

## 14. 新增依赖

**后端：** `python-docx`、`pypdf`、`openpyxl`、`python-pptx`、`beautifulsoup4`、`markdown`、`chardet`
**前端：** 无新增（复用 AntD `Upload` + 既有 Axios）
