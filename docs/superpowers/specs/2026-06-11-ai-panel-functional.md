# AI 助手面板功能化 & 对话文档引用 — 设计规格

> 状态：待实施 | 日期：2026-06-11

## 一、背景与动机

### 1.1 当前问题

知识库页面右侧 AI 助手面板（AIPanel）是纯展示组件，输入内容或点击快捷提示只弹 toast "请在 AI 对话页面中使用"，不能真正使用。更深层的问题是 `send_message` API 不支持引用文档，导致 AI 对话页面也无法基于文档内容回答问题。

### 1.2 用户期望

1. **知识库页 AI 面板可直接使用**：自由对话 + 快捷提示（总结/标签/对比文档）
2. **AI 对话页面可引用文档**：聊天时能指定"在聊哪篇文档"
3. **两边对话互通**：AIPanel 和 AIChat 共享对话历史，切页面不丢失上下文

### 1.3 目标

- AIPanel 从"空壳"变为功能完整的 AI 对话面板
- `send_message` API 支持可选 `document_id`，对话中引用文档
- AIChat 输入区加文档引用功能
- AIPanel 和 AIChat 通过 Zustand store 共享对话状态

---

## 二、现状分析

### 2.1 后端 API

| API | 用途 | 是否传文档 | 是否持久化 |
|-----|------|:---:|:---:|
| `POST /ai/conversations` | 创建对话 | — | ✅ |
| `POST /ai/conversations/{id}/messages` | 发送消息 | ❌ 不带文档 | ✅ |
| `POST /ai/actions/ask` | 基于文档问答 | ✅ document_id | ❌ 无状态 |
| `POST /ai/actions/summarize` | 总结文档 | ✅ document_id | ❌ 无状态 |
| `POST /ai/actions/tags` | 生成标签 | ✅ document_id | ✅ Tag/DocumentTag 持久化 |
| `POST /ai/actions/compare` | 对比两篇文档 | ✅ document_id_a/b | ❌ 无状态 |
| `POST /ai/actions/relate` | 发现关联 | ✅ document_id | ❌ 无状态 |

**核心缺口：** `send_message` 不带文档，AI 对话页面的 LLM 不知道用户在聊哪篇文档。

### 2.2 文档传给 LLM 的机制

文档传给大模型是**后端完成**的。前端只传 `document_id`，后端 `ai_service.py` 从数据库加载 `doc.title` + `doc.content`，拼入 prompt 发送给 LLM。无需前端传文档内容。

### 2.3 生成标签流程

`import_service.py` 和 AIPanel 快捷提示调用的是**同一个函数** `ai_service.generate_tags()`：

```
ai_service.generate_tags(db, doc_id):
  1. 从 DB 加载 doc.content
  2. 拼 prompt 发给 LLM → 返回标签名列表
  3. 创建/复用 Tag 行 + DocumentTag 关联 + usage_count++
```

区别：导入时自动触发；AIPanel 手动触发。底层完全一致。

### 2.4 前端现有模式

| 组件 | 模式 | 状态 |
|------|------|------|
| `AIChat.tsx` | `useAIStore` → `createConversation` + `sendMessage` | ✅ 完整 |
| `EditorSidePanel.tsx` AITab | 本地 state + `aiApi.ask({document_id, question})` | ✅ 完整 |
| `AIPanel.tsx` | 纯展示，`onQuickPrompt` 回调 | ❌ 空壳 |

### 2.5 引用文档数量

`MessageCreate` schema 无 `document_id` 字段。本次设计为**单个** `document_id`，理由：
- 多文档对比有专用 `/actions/compare` 端点
- 通用对话中引用单篇文档是最高频场景
- 保持 prompt 简洁

---

## 三、设计方案

### 3.1 核心改动：`send_message` 支持 `document_id`

**Schema 变更：**

```python
# backend/app/schemas/ai.py
class MessageCreate(BaseModel):
    content: str
    role: str = "user"
    document_id: uuid.UUID | None = None  # 新增
```

**Service 层变更：**

```python
# backend/app/services/ai_service.py
async def send_message(
    db: AsyncSession, conv_id: uuid.UUID, content: str,
    document_id: uuid.UUID | None = None,
) -> AIMessage:
    # 加载文档内容（如果指定）
    doc_context = ""
    if document_id:
        doc = await _get_document(db, document_id)
        doc_context = f"\n\n[引用的文档]\n标题: {doc.title}\n内容:\n{(doc.content or '')[:MAX_CONTEXT_CHARS]}"

    # 构建消息列表时在 system prompt 中注入文档上下文
    messages = [
        {"role": "system", "content": f"你是知识管理助手。{doc_context}"},
        *history_messages,
    ]
    # ... 其余逻辑不变
```

### 3.2 统一的三界面架构

```
                    useAIStore (Zustand 单例)
                    conversations[] / messages[] / currentConversationId
                    sendMessage(content, documentId?)
         ┌───────────────┼────────────────┐
         │               │                │
    ┌────▼────┐   ┌──────▼──────┐   ┌─────▼────────┐
    │ AIPanel │   │   AIChat    │   │EditorSidePanel│
    │知识库页  │   │  /ai 页面   │   │  编辑器内      │
    │         │   │             │   │               │
    │文档选择器│   │📎引用按钮   │   │已知documentId  │
    │+快捷提示 │   │+对话管理    │   │无状态问答(不改) │
    └─────────┘   └─────────────┘   └───────────────┘
```

| 界面 | 文档引用方式 | 对话持久化 |
|------|------------|:---:|
| AIPanel | 快捷提示弹出文档选择器 | ✅ |
| AIChat | 📎 按钮选文档 → 后续消息带 documentId | ✅ |
| EditorSidePanel | 已知当前文档 ID | ⚠️ 暂不改 |

### 3.3 对话互通机制

AIPanel 和 AIChat 共享 `useAIStore`（Zustand 单例）：
- AIPanel 创建对话 → AIChat 左侧列表立即出现
- AIChat 切换对话 → AIPanel 显示同一对话消息
- `currentConversationId` 全局唯一，切页面自动同步

### 3.4 AIPanel 组件设计

```
AIPanel
├── 头部
│   ├── "🤖 AI 助手" 标题
│   ├── 对话标题（有活跃对话时显示）
│   └── "新对话" 按钮
├── 快捷提示区
│   ├── "总结这篇文档的核心要点" → 消息区插入文档选择器 → sendMessage(prompt, docId)
│   ├── "为这篇文档生成标签建议" → 消息区插入文档选择器 → generateTags(docId)
│   └── "对比两篇文档的观点差异" → 消息区插入双文档选择器 → compare(docIdA, docIdB)
├── 消息区
│   ├── 欢迎消息（无对话时，保留原文案）
│   ├── 消息气泡列表（复用 AIChat 样式：用户蓝色靠右，AI 灰色靠左）
│   └── 文档选择器行（内联 Select）
└── 输入区
    ├── 文档引用指示器 "📄 xxx [×]"（已选文档时显示）
    └── 输入框 + 发送按钮
```

### 3.5 AIChat 组件改动

```
AIChat（改造部分）
└── 输入区
    ├── 文档引用指示器 "📄 引用: xxx [×]"（新增）
    ├── 📎 文档选择按钮（新增）
    └── 输入框 + 发送按钮（不变）
```

### 3.6 交互流程

**AIPanel 自由对话：**
```
用户输入 "什么是知识图谱？" → Enter
  → createConversation → sendMessage("什么是知识图谱？")
  → 消息区显示: 用户气泡 + AI 回复气泡
  → 切换 /ai → 对话出现在左侧列表
```

**AIPanel 快捷提示 - 总结文档：**
```
用户点击 "总结这篇文档的核心要点"
  → 消息区出现文档选择器 "请选择文档 [▼]"
  → 用户选 "机器学习入门"
  → sendMessage("请总结这篇文档的核心要点", documentId="xxx")
  → 后端加载 doc.content → LLM 返回总结
  → 消息区显示 AI 总结气泡
```

**AIChat 引用文档对话：**
```
用户点击 📎 → 下拉选 "深度学习入门"
  → 输入框上方显示 "📄 引用: 深度学习入门 [×]"
  → 用户输入 "核心观点是什么？" → sendMessage(content, documentId)
  → 后端加载文档 → LLM 基于文档回答
```

---

## 四、变更清单

### 后端

| 文件 | 改动 | 说明 |
|------|------|------|
| `backend/app/schemas/ai.py` | 改 | `MessageCreate` + `document_id: UUID \| None = None` |
| `backend/app/services/ai_service.py` | 改 | `send_message` 接收 `document_id`，加载文档拼入 system prompt |
| `backend/app/api/v1/ai.py` | 改 | `send_message` 端点透传 `document_id` |

### 前端

| 文件 | 改动 | 说明 |
|------|------|------|
| `frontend/src/api/ai.ts` | 改 | `sendMessage` 请求体加 `document_id` |
| `frontend/src/store/aiStore.ts` | 改 | `sendMessage` 签名加 `documentId?` 参数 |
| `frontend/src/components/AIPanel.tsx` | 重写 | 集成 useAIStore + 文档选择器 + 消息展示 |
| `frontend/src/pages/AIChat.tsx` | 改 | 输入区加文档引用按钮 |
| `frontend/src/pages/KnowledgeBase.tsx` | 改 | 移除 onQuickPrompt toast handler |

### 不改

- 数据库模型 — 不新增字段
- `/actions/*` 端点 — 保持不动
- `EditorSidePanel.tsx` — 已正常工作

---

## 五、边界与约束

1. **单文档引用**：`document_id` 是单个 UUID，不支持多文档同时引用
2. **文档引用仅在单轮生效**：`document_id` 只影响当次消息的 prompt 构造，不存储在对话级别
3. **对比操作走独立端点**：`compare` 结果直接插入消息列表展示，不通过 `sendMessage`
4. **快捷提示的标签生成**：走 `generateTags` API（写入 Tag/DocumentTag），结果展示在消息区
5. **欢迎消息保留**：无活跃对话时显示原文案，有消息后替换为消息列表
