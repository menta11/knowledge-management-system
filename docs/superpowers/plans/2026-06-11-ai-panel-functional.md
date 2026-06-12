# AI 助手面板功能化 & 对话文档引用 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 知识库页 AI 助手面板从空壳变为功能完整的对话面板，AI 对话页面支持引用文档，两边对话互通。

**Architecture:** AIPanel 和 AIChat 共享 `useAIStore` Zustand 单例实现对话互通。后端 `send_message` 新增可选 `document_id` 参数，加载文档内容拼入 system prompt。快捷提示走 Action API 并写入对话。

**Tech Stack:** React 19 + TypeScript + Ant Design 6 + Zustand + FastAPI + SQLAlchemy 2.0

---

## 文件结构预览

```
backend/
├── app/
│   ├── schemas/ai.py          # 改: MessageCreate + document_id
│   ├── services/ai_service.py  # 改: send_message 支持 document_id
│   └── api/v1/ai.py            # 改: send_message 端点透传 document_id

frontend/src/
├── api/ai.ts                   # 改: sendMessage 请求体加 document_id
├── store/aiStore.ts            # 改: sendMessage 签名加 documentId? 参数
├── components/AIPanel.tsx      # 重写: 集成 useAIStore + 文档选择器 + 消息展示
├── pages/AIChat.tsx            # 改: 输入区加文档引用按钮
└── pages/KnowledgeBase.tsx     # 改: 移除 onQuickPrompt toast
```

---

### Task 1: 后端 — MessageCreate Schema 新增 document_id

**Files:**
- Modify: `backend/app/schemas/ai.py`

- [ ] **Step 1: 修改 MessageCreate schema**

```python
# backend/app/schemas/ai.py
class MessageCreate(BaseModel):
    content: str
    role: str = "user"
    document_id: uuid.UUID | None = None  # 新增：可选文档引用
```

---

### Task 2: 后端 — ai_service.send_message 支持 document_id

**Files:**
- Modify: `backend/app/services/ai_service.py`

- [ ] **Step 1: 修改 send_message 函数签名和逻辑**

修改 `send_message` 函数，接收可选的 `document_id` 参数。当 `document_id` 存在时，加载文档内容并注入到 system prompt 中。

```python
# backend/app/services/ai_service.py

async def send_message(
    db: AsyncSession, conv_id: uuid.UUID, content: str,
    document_id: uuid.UUID | None = None,  # 新增参数
) -> AIMessage:
    """发送消息并获取 AI 回复。

    如果指定 document_id，则将文档内容注入上下文。
    """
    # 加载对话
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if not conv:
        raise ValueError("对话不存在")

    # 保存用户消息
    user_msg = AIMessage(
        conversation_id=conv_id,
        role="user",
        content=content,
    )
    db.add(user_msg)
    await db.flush()

    # 加载最近 200 条消息作为上下文
    history_result = await db.execute(
        select(AIMessage)
        .where(AIMessage.conversation_id == conv_id)
        .order_by(AIMessage.created_at.desc())
        .limit(200)
    )
    history = list(reversed(history_result.scalars().all()))

    # 构建消息列表
    messages: list[dict] = []

    # 如果有文档引用，注入 system prompt
    system_parts: list[str] = ["你是一个知识管理助手。"]
    if document_id:
        doc = await _get_document(db, document_id)
        doc_text = (doc.content or "")[:MAX_CONTEXT_CHARS]
        system_parts.append(
            f"以下是用户引用的文档「{doc.title}」的内容，请基于这些内容回答用户的问题。"
            f"如果文档中没有相关信息，请如实说明。\n\n---\n{doc_text}\n---"
        )
    messages.append({"role": "system", "content": "\n\n".join(system_parts)})

    # 追加历史消息（跳过刚插入的 user_msg，它会在后面单独添加）
    messages.extend(
        {"role": m.role, "content": m.content}
        for m in history[:-1]  # 排除刚插入的 user_msg
    )

    # 解析 provider
    from app.services.ai_providers import get_provider_for_conversation
    adapter = await get_provider_for_conversation(db, conv)

    # 调用 AI
    kwargs = {}
    if conv.model_name:
        kwargs["model"] = conv.model_name
    ai_text, tokens_used = await adapter.chat(messages, **kwargs)

    # 保存 AI 回复
    assistant_msg = AIMessage(
        conversation_id=conv_id,
        role="assistant",
        content=ai_text,
        tokens_used=tokens_used,
    )
    db.add(assistant_msg)

    # 首条消息时自动设置对话标题
    if not conv.title and len(history) <= 1:
        conv.title = content[:100]

    await db.commit()
    await db.refresh(assistant_msg)
    return assistant_msg
```

---

### Task 3: 后端 — send_message 端点透传 document_id

**Files:**
- Modify: `backend/app/api/v1/ai.py`

- [ ] **Step 1: 修改 send_message 端点**

```python
# backend/app/api/v1/ai.py

@router.post("/conversations/{conv_id}/messages", response_model=MessageResponse)
async def send_message(
    conv_id: uuid.UUID,
    data: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AIConversation).where(AIConversation.id == conv_id))
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    try:
        return await ai_service.send_message(
            db, conv_id, data.content,
            document_id=data.document_id,  # 新增：透传 document_id
        )
    except Exception as e:
        _handle_ai_error(e)
```

- [ ] **Step 2: 提交后端改动**

```bash
git add backend/app/schemas/ai.py backend/app/services/ai_service.py backend/app/api/v1/ai.py
git commit -m "feat(ai): send_message 支持可选 document_id 引用文档"
```

---

### Task 4: 前端 — aiApi.sendMessage 请求体加 document_id

**Files:**
- Modify: `frontend/src/api/ai.ts`

- [ ] **Step 1: 修改 sendMessage 函数**

```typescript
// frontend/src/api/ai.ts

sendMessage(conversationId: string, content: string, documentId?: string): Promise<AIMessage> {
  return apiClient
    .post(`/ai/conversations/${conversationId}/messages`, {
      content,
      document_id: documentId || undefined,
    })
    .then((res) => res.data);
},
```

---

### Task 5: 前端 — aiStore.sendMessage 签名加 documentId

**Files:**
- Modify: `frontend/src/store/aiStore.ts`

- [ ] **Step 1: 修改 sendMessage 方法签名**

```typescript
// frontend/src/store/aiStore.ts

sendMessage: async (content: string, documentId?: string) => {
  const { currentConversationId } = get();
  if (!currentConversationId) return;

  const tempUserMsg: AIMessage = {
    id: `temp-${Date.now()}`,
    conversation_id: currentConversationId,
    role: 'user',
    content,
    tokens_used: null,
    created_at: new Date().toISOString(),
  };
  set((state) => ({ messages: [...state.messages, tempUserMsg], sending: true }));

  try {
    const aiMsg = await aiApi.sendMessage(currentConversationId, content, documentId);
    set((state) => ({
      messages: [...state.messages, aiMsg],
      sending: false,
    }));
  } catch {
    const errorMsg: AIMessage = {
      id: `error-${Date.now()}`,
      conversation_id: currentConversationId,
      role: 'assistant',
      content: 'AI 请求失败，请检查 AI 服务商配置是否正确（设置 → AI 模型配置 → 测试连接）。',
      tokens_used: null,
      created_at: new Date().toISOString(),
    };
    set((state) => ({ messages: [...state.messages, errorMsg], sending: false }));
  }
},
```

---

### Task 6: 前端 — KnowledgeBase.tsx 移除 onQuickPrompt toast

**Files:**
- Modify: `frontend/src/pages/KnowledgeBase.tsx`

- [ ] **Step 1: 修改 AIPanel 调用，移除 onQuickPrompt**

```tsx
// frontend/src/pages/KnowledgeBase.tsx
// 找到第 266-271 行，将：
{/* 右侧 AI 面板 */}
<AIPanel
  onQuickPrompt={(text) => {
    messageApi.info(`AI 提示：${text}（请在 AI 对话页面中使用）`);
  }}
/>

// 改为：
{/* 右侧 AI 面板 */}
<AIPanel />
```

注意：移除后 `messageApi` 和 `App.useApp()` 可能不再需要（如果只用于此处），检查后一并清理。

---

### Task 7: 前端 — AIPanel.tsx 重写

**Files:**
- Modify: `frontend/src/components/AIPanel.tsx`

- [ ] **Step 1: 重写 AIPanel 组件**

组件需要实现：
1. 引入 `useAIStore` 获取对话状态和方法
2. 引入 `useDocumentStore` 获取文档列表
3. 消息区显示对话消息（复用 AIChat 的气泡样式）
4. 无活跃对话时显示欢迎消息
5. 输入框自由对话 → `createConversation` + `sendMessage`
6. 快捷提示 → 插入文档选择器 → 调用对应 API

```tsx
import { useState, useRef, useEffect } from 'react';
import { Input, Select, Avatar, App } from 'antd';
import { SendOutlined, BulbOutlined, RobotOutlined, UserOutlined, FileTextOutlined } from '@ant-design/icons';
import { useAIStore } from '../store/aiStore';
import { useDocumentStore } from '../store/documentStore';
import { aiApi } from '../api/ai';
import type { AIMessage } from '../types';

const QUICK_PROMPTS = [
  { icon: '📝', text: '总结这篇文档的核心要点', action: 'summarize' as const },
  { icon: '🏷️', text: '为这篇文档生成标签建议', action: 'tags' as const },
  { icon: '⚖️', text: '对比两篇文档的观点差异', action: 'compare' as const },
];

interface InlineAction {
  type: 'summarize' | 'tags' | 'compare';
  docIdA?: string;
  docIdB?: string;
}

export default function AIPanel() {
  const { message: messageApi } = App.useApp();
  const {
    conversations, currentConversationId, messages, sending,
    fetchConversations, createConversation, sendMessage,
    setCurrentConversation,
  } = useAIStore();
  const { documents, fetchDocuments } = useDocumentStore();

  const [inputValue, setInputValue] = useState('');
  const [pendingAction, setPendingAction] = useState<InlineAction | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 挂载时加载对话列表和文档列表
  useEffect(() => {
    fetchConversations();
    fetchDocuments();
  }, []);

  // 消息滚动
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingAction]);

  const handleSend = async () => {
    if (!inputValue.trim() || sending) return;
    const text = inputValue.trim();
    setInputValue('');

    if (!currentConversationId) {
      const conv = await createConversation({ title: text.slice(0, 20) });
      // 等待 store 更新后发送
      setTimeout(() => {
        useAIStore.getState().sendMessage(text);
      }, 100);
    } else {
      await sendMessage(text);
    }
  };

  const handleQuickPrompt = (prompt: typeof QUICK_PROMPTS[number]) => {
    if (prompt.action === 'compare') {
      setPendingAction({ type: 'compare' });
    } else {
      setPendingAction({ type: prompt.action });
    }
  };

  const handleDocSelect = async (docId: string) => {
    if (!pendingAction) return;

    if (pendingAction.type === 'compare') {
      if (!pendingAction.docIdA) {
        setPendingAction({ ...pendingAction, docIdA: docId });
      } else if (!pendingAction.docIdB && docId !== pendingAction.docIdA) {
        // 两篇文档都选好了
        setActionLoading(true);
        setPendingAction(null);
        try {
          const res = await aiApi.compare({
            document_id_a: pendingAction.docIdA,
            document_id_b: docId,
          });
          // 确保有活跃对话
          let convId = currentConversationId;
          if (!convId) {
            const conv = await createConversation({ title: '文档对比' });
            convId = conv.id;
          }
          // 将对比结果作为系统消息插入（直接通过 store 追加本地消息 + 发送消息触发持久化）
          await sendMessage(`对比文档请求`, undefined);
          // 追加对比结果到消息列表
          const resultMsg: AIMessage = {
            id: `result-${Date.now()}`,
            conversation_id: convId,
            role: 'assistant',
            content: res.comparison,
            tokens_used: null,
            created_at: new Date().toISOString(),
          };
          useAIStore.setState((s) => ({ messages: [...s.messages, resultMsg] }));
        } catch {
          messageApi.error('对比失败，请检查 AI 服务配置');
        } finally {
          setActionLoading(false);
        }
      }
      return;
    }

    // summarize 或 tags
    setActionLoading(true);
    setPendingAction(null);
    try {
      let convId = currentConversationId;
      if (!convId) {
        const conv = await createConversation({ title: '文档分析' });
        convId = conv.id;
      }

      if (pendingAction.type === 'summarize') {
        // 发送用户消息触发对话，同时走 summarize API
        const doc = documents.find((d) => d.id === docId);
        const docTitle = doc?.title || '文档';
        await sendMessage(`请总结「${docTitle}」的核心要点`, docId);
      } else if (pendingAction.type === 'tags') {
        const res = await aiApi.generateTags({ document_id: docId });
        const resultMsg: AIMessage = {
          id: `result-${Date.now()}`,
          conversation_id: convId,
          role: 'assistant',
          content: `为文档生成的标签：${res.tags.map((t) => `「${t}」`).join('、')}`,
          tokens_used: null,
          created_at: new Date().toISOString(),
        };
        useAIStore.setState((s) => ({ messages: [...s.messages, resultMsg] }));
      }
    } catch {
      messageApi.error('操作失败，请检查 AI 服务配置');
    } finally {
      setActionLoading(false);
    }
  };

  const handleNewConversation = () => {
    setCurrentConversation(null);
  };

  const currentConv = conversations.find((c) => c.id === currentConversationId);
  const docOptions = documents.map((d) => ({
    value: d.id,
    label: d.title || '未命名文档',
  }));

  return (
    <div style={{
      width: 'var(--ai-panel-width)',
      borderLeft: '1px solid var(--color-border)',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--color-bg-panel)',
      flexShrink: 0,
    }}>
      {/* 头部 */}
      <div style={{ padding: '16px', borderBottom: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>
              🤖 AI 助手
            </div>
            <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
              {currentConv ? currentConv.title : '在线 · 随时为你服务'}
            </div>
          </div>
          {currentConversationId && (
            <button
              onClick={handleNewConversation}
              style={{
                padding: '2px 8px', fontSize: 11, borderRadius: 6,
                border: '1px solid var(--color-border)', cursor: 'pointer',
                background: 'none', color: 'var(--color-text-muted)',
              }}
            >
              新对话
            </button>
          )}
        </div>
      </div>

      {/* 快捷提示 */}
      {!currentConversationId && (
        <div style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 8 }}>
            快捷提示
          </div>
          {QUICK_PROMPTS.map((prompt, i) => (
            <div
              key={i}
              onClick={() => handleQuickPrompt(prompt)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 0', fontSize: 12, color: 'var(--color-primary)',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--color-primary-hover)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--color-primary)'; }}
            >
              <BulbOutlined style={{ fontSize: 11 }} />
              {prompt.text}
            </div>
          ))}
        </div>
      )}

      {/* 消息区 */}
      <div style={{ flex: 1, padding: '12px 16px', overflowY: 'auto' }}>
        {!currentConversationId && !pendingAction ? (
          <div style={{
            background: '#eff6ff', borderRadius: 10, padding: '10px 12px',
            fontSize: 12, lineHeight: 1.6, color: '#374151',
          }}>
            你好！我是你的 AI 知识助手。你可以向我提问关于知识库中的内容，或者使用上方的快捷提示。
          </div>
        ) : (
          <>
            {/* 历史消息 */}
            {messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  marginBottom: 8,
                }}
              >
                {msg.role !== 'user' && (
                  <Avatar
                    size={28}
                    icon={<RobotOutlined />}
                    style={{
                      background: '#eff6ff', color: 'var(--color-primary)',
                      marginRight: 6, flexShrink: 0,
                    }}
                  />
                )}
                <div style={{
                  maxWidth: '80%', padding: '8px 12px', borderRadius: 10,
                  fontSize: 12, lineHeight: 1.6,
                  background: msg.role === 'user' ? 'var(--color-primary)' : '#f3f4f6',
                  color: msg.role === 'user' ? '#fff' : 'var(--color-text-primary)',
                  wordBreak: 'break-word',
                }}>
                  {msg.content}
                </div>
                {msg.role === 'user' && (
                  <Avatar
                    size={28}
                    icon={<UserOutlined />}
                    style={{
                      background: '#e0e7ff', color: '#4f46e5',
                      marginLeft: 6, flexShrink: 0,
                    }}
                  />
                )}
              </div>
            ))}

            {/* 文档选择器 */}
            {pendingAction && (
              <div style={{
                background: '#f0fdf4', borderRadius: 10, padding: '10px 12px',
                fontSize: 12, marginBottom: 8,
              }}>
                <div style={{ marginBottom: 6, color: '#374151' }}>
                  {pendingAction.type === 'compare'
                    ? (pendingAction.docIdA
                        ? '请选择要对比的第二篇文档：'
                        : '请选择要对比的第一篇文档：')
                    : `请选择要${pendingAction.type === 'summarize' ? '总结' : '生成标签'}的文档：`}
                </div>
                <Select
                  showSearch
                  placeholder="选择文档..."
                  optionFilterProp="label"
                  options={docOptions.filter((d) => d.value !== pendingAction.docIdA)}
                  onChange={(val) => handleDocSelect(val)}
                  style={{ width: '100%' }}
                  size="small"
                />
              </div>
            )}

            {/* 加载中 */}
            {(sending || actionLoading) && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <Avatar size={28} icon={<RobotOutlined />} style={{ background: '#eff6ff', color: 'var(--color-primary)' }} />
                <div style={{
                  padding: '8px 12px', borderRadius: 10,
                  background: '#f3f4f6', fontSize: 12, color: 'var(--color-text-muted)',
                }}>
                  AI 正在思考...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* 输入区 */}
      <div style={{
        padding: '12px 16px', borderTop: '1px solid var(--color-border)',
        display: 'flex', gap: 8,
      }}>
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="询问 AI 关于知识库的内容..."
          style={{ fontSize: 12, borderRadius: 8 }}
          disabled={sending}
          onPressEnter={() => {
            if (inputValue.trim() && !sending) {
              handleSend();
            }
          }}
        />
        <button
          onClick={handleSend}
          disabled={!inputValue.trim() || sending}
          style={{
            width: 36, height: 36, background: 'var(--color-primary)',
            color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, flexShrink: 0,
            opacity: (!inputValue.trim() || sending) ? 0.5 : 1,
          }}
        >
          <SendOutlined />
        </button>
      </div>
    </div>
  );
}
```

---

### Task 8: 前端 — AIChat.tsx 输入区加文档引用按钮

**Files:**
- Modify: `frontend/src/pages/AIChat.tsx`

- [ ] **Step 1: 在 AIChat 输入区上方添加文档引用选择器**

在 AIChat 中输入区（`<Input.TextArea>` 上方）添加文档引用功能：

```tsx
// frontend/src/pages/AIChat.tsx
// 在组件顶部新增 state:
const [referencedDocId, setReferencedDocId] = useState<string | null>(null);
const [referencedDocTitle, setReferencedDocTitle] = useState<string>('');

// 在 handleSend 中传入 documentId:
const handleSend = useCallback(async () => {
  if (!inputValue.trim()) return;
  if (!currentConversationId) {
    const conv = await createConversation({ title: inputValue.trim().slice(0, 20) });
    navigate(`/ai/${conv.id}`);
    setTimeout(() => {
      useAIStore.getState().sendMessage(inputValue.trim(), referencedDocId || undefined);
    }, 100);
  } else {
    await sendMessage(inputValue.trim(), referencedDocId || undefined);
  }
  setInputValue('');
}, [inputValue, currentConversationId, createConversation, navigate, sendMessage, referencedDocId]);

// 在输入区 JSX 中（TextArea 上方）添加:
{/* 文档引用指示器 */}
{referencedDocId && (
  <div style={{
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '4px 0', fontSize: 12,
  }}>
    <FileTextOutlined style={{ color: 'var(--color-primary)' }} />
    <span style={{ color: 'var(--color-text-secondary)' }}>
      引用: {referencedDocTitle}
    </span>
    <button
      onClick={() => { setReferencedDocId(null); setReferencedDocTitle(''); }}
      style={{
        border: 'none', background: 'none', cursor: 'pointer',
        color: 'var(--color-text-muted)', fontSize: 14, padding: 0, lineHeight: 1,
      }}
    >
      ×
    </button>
  </div>
)}
```

还需要在 AIChat 组件中引入 `useDocumentStore` 来获取文档列表，在输入区添加一个 📎 按钮弹出文档选择下拉。

```tsx
// 在 AIChat 顶部 import:
import { useDocumentStore } from '../store/documentStore';
import { FileTextOutlined, PaperClipOutlined } from '@ant-design/icons';

// 在组件内:
const { documents, fetchDocuments } = useDocumentStore();
useEffect(() => { fetchDocuments(); }, [fetchDocuments]);

// 在输入区 TextArea 旁边添加 📎 按钮:
<Select
  showSearch
  placeholder="📎"
  optionFilterProp="label"
  options={documents.map((d) => ({ value: d.id, label: d.title || '未命名文档' }))}
  onChange={(val) => {
    const doc = documents.find((d) => d.id === val);
    setReferencedDocId(val);
    setReferencedDocTitle(doc?.title || '');
  }}
  style={{ width: 36, minWidth: 36 }}
  size="small"
  suffixIcon={<PaperClipOutlined />}
  value={undefined}
  allowClear={false}
/>
```

---

### Task 9: 运行测试确认无回归

**Files:** 无

- [ ] **Step 1: 运行后端测试**

```bash
cd backend
pytest tests/ -v -rs
```

预期：认证 + 文档模块测试全部通过，无新增失败。

- [ ] **Step 2: 运行前端测试**

```bash
cd frontend
npx vitest run
```

预期：认证 + 文档模块测试全部通过（44 passed + 1 skipped），无新增失败。

---

### Task 10: 手动验证功能

**Files:** 无

- [ ] **Step 1: 启动后端和前端**

```bash
# Terminal 1
cd backend
uvicorn app.main:app --reload --port 8000

# Terminal 2
cd frontend
npm run dev
```

- [ ] **Step 2: 验证知识库页 AI 面板**
  1. 打开 http://localhost:5173/documents
  2. 右侧 AI 面板显示欢迎消息和快捷提示
  3. 输入框输入 "你好" → Enter → 应创建对话并显示 AI 回复
  4. 点击 "总结这篇文档的核心要点" → 弹出文档选择器 → 选文档 → 显示 AI 总结
  5. 点击 "为这篇文档生成标签建议" → 选文档 → 显示标签列表

- [ ] **Step 3: 验证对话互通**
  1. 在 AIPanel 中对话后 → 切换到 http://localhost:5173/ai
  2. 左侧对话列表应出现刚创建的对话
  3. 点击进入 → 看到同样的消息
  4. 继续发送消息 → 切回知识库页 → AIPanel 显示最新消息

- [ ] **Step 4: 验证 AI 对话页文档引用**
  1. 打开 http://localhost:5173/ai
  2. 输入框旁 📎 按钮 → 选一篇文档
  3. 输入 "这篇文章讲了什么？"
  4. AI 应基于文档内容回答（而非说不知道）

---

### Task 11: 提交所有前端改动

**Files:** 无

- [ ] **Step 1: 提交**

```bash
git add frontend/src/api/ai.ts \
        frontend/src/store/aiStore.ts \
        frontend/src/components/AIPanel.tsx \
        frontend/src/pages/AIChat.tsx \
        frontend/src/pages/KnowledgeBase.tsx
git commit -m "feat(ai): AIPanel 功能化 + AIChat 支持文档引用 + 对话互通"
```
