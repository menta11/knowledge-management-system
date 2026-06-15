import { useState, useRef, useEffect } from 'react';
import { Input, Select, Avatar, App } from 'antd';
import { SendOutlined, BulbOutlined, RobotOutlined, UserOutlined } from '@ant-design/icons';
import { useAIStore } from '../store/aiStore';
import { useDocumentStore } from '../store/documentStore';
import { aiApi } from '../api/ai';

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
    fetchConversations, createConversation, sendMessage, addMessages,
    setCurrentConversation,
  } = useAIStore();
  const { documents, fetchDocuments } = useDocumentStore();

  const [inputValue, setInputValue] = useState('');
  const [pendingAction, setPendingAction] = useState<InlineAction | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchConversations();
    fetchDocuments();
  }, [fetchConversations, fetchDocuments]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingAction]);

  const ensureConversation = async (title: string) => {
    if (!currentConversationId) {
      await createConversation({ title });
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim() || sending) return;
    const text = inputValue.trim();
    setInputValue('');

    await ensureConversation(text.slice(0, 20));
    await sendMessage(text);
  };

  const handleQuickPrompt = (prompt: (typeof QUICK_PROMPTS)[number]) => {
    setActionLoading(true);
    setPendingAction({ type: prompt.action });
  };

  const handleDocSelect = async (docId: string) => {
    if (!pendingAction) return;

    // ---- compare: 两阶段选择 ----
    if (pendingAction.type === 'compare') {
      if (!pendingAction.docIdA) {
        setPendingAction({ ...pendingAction, docIdA: docId });
      } else if (!pendingAction.docIdB && docId !== pendingAction.docIdA) {
        setActionLoading(true);
        const docIdA = pendingAction.docIdA;
        setPendingAction(null);
        try {
          await ensureConversation('文档对比');
          const res = await aiApi.compare({
            document_id_a: docIdA as any,
            document_id_b: docId as any,
          });
          const docA = documents.find((d) => d.id === docIdA);
          const docB = documents.find((d) => d.id === docId);
          // 直接保存用户意图 + AI 结果，不再经过 AI
          await addMessages([
            { role: 'user', content: `对比「${docA?.title || '文档A'}」和「${docB?.title || '文档B'}」` },
            { role: 'assistant', content: res.comparison },
          ]);
        } catch {
          messageApi.error('对比失败，请检查 AI 服务配置');
        } finally {
          setActionLoading(false);
        }
      }
      return;
    }

    // ---- summarize / tags ----
    setActionLoading(true);
    setPendingAction(null);
    try {
      const doc = documents.find((d) => d.id === docId);
      const docTitle = doc?.title || '文档';

      if (pendingAction.type === 'summarize') {
        await ensureConversation(`总结：${docTitle}`);
        await sendMessage(`请总结「${docTitle}」的核心要点`, docId);
      } else if (pendingAction.type === 'tags') {
        await ensureConversation(`标签：${docTitle}`);
        // 先生成标签（写入 DB）
        const res = await aiApi.generateTags({ document_id: docId as any });
        // 直接保存用户意图 + AI 结果，不再经过 AI
        await addMessages([
          { role: 'user', content: `为「${docTitle}」生成标签` },
          { role: 'assistant', content: `为「${docTitle}」生成了标签：${res.tags.map((t: string) => `「${t}」`).join('、')}` },
        ]);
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
      {!currentConversationId && !pendingAction && (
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
        {!currentConversationId && !pendingAction && !actionLoading ? (
          <div style={{
            background: '#eff6ff', borderRadius: 10, padding: '10px 12px',
            fontSize: 12, lineHeight: 1.6, color: '#374151',
          }}>
            你好！我是你的 AI 知识助手。你可以向我提问关于知识库中的内容，或者使用上方的快捷提示。
          </div>
        ) : (
          <>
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
                  background: msg.role === 'user' ? 'var(--color-primary)' : 'var(--color-bg-hover)',
                  color: msg.role === 'user' ? '#fff' : 'var(--color-text-primary)',
                  wordBreak: 'break-word',
                  whiteSpace: 'pre-wrap',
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

            {(sending || actionLoading) && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <Avatar size={28} icon={<RobotOutlined />} style={{ background: '#eff6ff', color: 'var(--color-primary)' }} />
                <div style={{
                  padding: '8px 12px', borderRadius: 10,
                  background: 'var(--color-bg-hover)', fontSize: 12, color: 'var(--color-text-muted)',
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
