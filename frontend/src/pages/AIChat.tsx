import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Input, Button, App, Empty, Spin, Avatar, Select, Popconfirm } from 'antd';
import {
  PlusOutlined, SendOutlined, DeleteOutlined,
  RobotOutlined, UserOutlined, FileTextOutlined, PaperClipOutlined,
} from '@ant-design/icons';
import { useAIStore } from '../store/aiStore';
import { useDocumentStore } from '../store/documentStore';

export default function AIChat() {
  const { conversationId: routeConversationId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();

  const {
    conversations, currentConversationId, messages, loading, sending,
    fetchConversations, createConversation, deleteConversation,
    setCurrentConversation, sendMessage,
  } = useAIStore();

  const [inputValue, setInputValue] = useState('');
  const [searchValue, setSearchValue] = useState('');
  const [referencedDocId, setReferencedDocId] = useState<string | null>(null);
  const [referencedDocTitle, setReferencedDocTitle] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { documents, fetchDocuments } = useDocumentStore();

  // 加载对话列表
  useEffect(() => {
    fetchConversations();
    fetchDocuments();
  }, [fetchConversations, fetchDocuments]);

  // 路由中有 conversationId 时切换
  useEffect(() => {
    if (routeConversationId && routeConversationId !== currentConversationId) {
      setCurrentConversation(routeConversationId);
    }
  }, [routeConversationId, currentConversationId, setCurrentConversation]);

  // 消息滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCreate = useCallback(async () => {
    try {
      const conv = await createConversation({ title: '新对话' });
      navigate(`/ai/${conv.id}`);
    } catch {
      messageApi.error('创建对话失败');
    }
  }, [createConversation, navigate, messageApi]);

  const handleDelete = useCallback(async (id: string) => {
    try {
      await deleteConversation(id);
      if (currentConversationId === id) {
        const remaining = conversations.filter((c) => c.id !== id);
        if (remaining.length > 0) {
          navigate(`/ai/${remaining[0].id}`);
        } else {
          navigate('/ai');
        }
      }
      messageApi.success('已删除对话');
    } catch {
      messageApi.error('删除失败');
    }
  }, [deleteConversation, currentConversationId, conversations, navigate, messageApi]);

  const handleSend = useCallback(async () => {
    if (!inputValue.trim()) return;
    if (!currentConversationId) {
      // 自动创建新对话
      const conv = await createConversation({ title: inputValue.trim().slice(0, 20) });
      navigate(`/ai/${conv.id}`);
      // 发送到新对话
      setTimeout(() => {
        useAIStore.getState().sendMessage(inputValue.trim(), referencedDocId || undefined);
      }, 100);
    } else {
      await sendMessage(inputValue.trim(), referencedDocId || undefined);
    }
    setInputValue('');
  }, [inputValue, currentConversationId, createConversation, navigate, sendMessage, referencedDocId]);

  const filteredConversations = searchValue
    ? conversations.filter((c) => c.title?.toLowerCase().includes(searchValue.toLowerCase()))
    : conversations;

  const currentConv = conversations.find((c) => c.id === currentConversationId);

  return (
    <>
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* 左侧对话列表 */}
        <div style={{
          width: 240, borderRight: '1px solid var(--color-border)',
          display: 'flex', flexDirection: 'column', background: 'var(--color-bg-panel)',
          flexShrink: 0,
        }}>
          {/* 新建按钮 + 搜索 */}
          <div style={{ padding: '12px 12px 8px' }}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              block
              onClick={handleCreate}
              style={{ borderRadius: 8, marginBottom: 8 }}
            >
              新建对话
            </Button>
            <Input
              size="small"
              placeholder="搜索对话..."
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              style={{ borderRadius: 6, fontSize: 12 }}
            />
          </div>

          {/* 对话列表 */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '4px 8px' }}>
            {filteredConversations.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 20, color: 'var(--color-text-muted)', fontSize: 12 }}>
                {conversations.length === 0 ? '暂无对话' : '无匹配结果'}
              </div>
            ) : (
              filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => navigate(`/ai/${conv.id}`)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '8px 10px', borderRadius: 8, marginBottom: 2,
                    cursor: 'pointer',
                    background: conv.id === currentConversationId ? 'var(--color-primary)' : 'transparent',
                    color: conv.id === currentConversationId ? '#fff' : 'var(--color-text-primary)',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => {
                    if (conv.id !== currentConversationId) {
                      e.currentTarget.style.background = 'var(--color-bg-hover)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (conv.id !== currentConversationId) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  <RobotOutlined style={{ fontSize: 14, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 13, fontWeight: 500,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {conv.title || '新对话'}
                    </div>
                  </div>
                  <Popconfirm
                    title="确认删除此对话？"
                    onConfirm={(e) => {
                      e?.stopPropagation();
                      handleDelete(conv.id);
                    }}
                    onCancel={(e) => e?.stopPropagation()}
                    okText="删除"
                    cancelText="取消"
                  >
                    <DeleteOutlined
                      onClick={(e) => e.stopPropagation()}
                      style={{ fontSize: 12, opacity: 0.5, flexShrink: 0 }}
                    />
                  </Popconfirm>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 右侧聊天区 */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {/* 聊天头部 */}
          <div style={{
            height: 52, borderBottom: '1px solid var(--color-border)',
            display: 'flex', alignItems: 'center', padding: '0 20px', gap: 12, flexShrink: 0,
          }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>
              {currentConv?.title || 'AI 对话'}
            </span>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Select
                size="small"
                placeholder="选择模型"
                style={{ width: 160 }}
                defaultValue={undefined}
                options={[
                  { value: 'gpt-4o', label: 'GPT-4o' },
                  { value: 'gpt-4o-mini', label: 'GPT-4o-mini' },
                  { value: 'claude-sonnet-4-6', label: 'Claude Sonnet' },
                  { value: 'claude-opus-4-8', label: 'Claude Opus' },
                  { value: 'deepseek-v3', label: 'DeepSeek V3' },
                ]}
              />
            </div>
          </div>

          {/* 消息区 */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
            {!currentConversationId ? (
              <div style={{
                flex: 1, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', height: '100%',
              }}>
                <div style={{ fontSize: 48, marginBottom: 16 }}>🤖</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>AI 智能助手</div>
                <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginBottom: 24, textAlign: 'center' }}>
                  选择左侧对话或新建一个对话开始聊天
                </div>
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                  新建对话
                </Button>
              </div>
            ) : loading ? (
              <div style={{ textAlign: 'center', padding: 60 }}>
                <Spin />
              </div>
            ) : messages.length === 0 ? (
              <Empty description="开始对话吧" style={{ marginTop: 60 }} />
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    marginBottom: 12,
                  }}
                >
                  {msg.role !== 'user' && (
                    <Avatar
                      size={32}
                      icon={<RobotOutlined />}
                      style={{
                        background: '#eff6ff', color: 'var(--color-primary)',
                        marginRight: 8, flexShrink: 0,
                      }}
                    />
                  )}
                  <div style={{
                    maxWidth: '70%', padding: '10px 14px', borderRadius: 12,
                    fontSize: 14, lineHeight: 1.6,
                    background: msg.role === 'user' ? 'var(--color-primary)' : 'var(--color-bg-hover)',
                    color: msg.role === 'user' ? '#fff' : 'var(--color-text-primary)',
                  }}>
                    {msg.content}
                  </div>
                  {msg.role === 'user' && (
                    <Avatar
                      size={32}
                      icon={<UserOutlined />}
                      style={{
                        background: '#e0e7ff', color: '#4f46e5',
                        marginLeft: 8, flexShrink: 0,
                      }}
                    />
                  )}
                </div>
              ))
            )}
            {sending && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <Avatar size={32} icon={<RobotOutlined />} style={{ background: '#eff6ff', color: 'var(--color-primary)' }} />
                <div style={{
                  padding: '10px 14px', borderRadius: 12,
                  background: 'var(--color-bg-hover)', fontSize: 13, color: 'var(--color-text-muted)',
                }}>
                  AI 正在思考...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入区 */}
          <div style={{
            padding: '12px 24px 16px', borderTop: '1px solid var(--color-border)',
          }}>
            {/* 文档引用指示器 */}
            {referencedDocId && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '4px 0 8px', fontSize: 12,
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
            <div style={{ display: 'flex', gap: 8 }}>
              <Input.TextArea
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="输入消息，Enter 发送，Shift+Enter 换行..."
                autoSize={{ minRows: 1, maxRows: 4 }}
                style={{ borderRadius: 8, fontSize: 14, resize: 'none' }}
                onPressEnter={(e) => {
                  if (!e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
              {/* 文档引用按钮 */}
              <Select
                showSearch
                placeholder="📎 引用文档"
                optionFilterProp="label"
                options={documents.map((d) => ({ value: d.id, label: d.title || '未命名文档' }))}
                onChange={(val) => {
                  const doc = documents.find((d) => d.id === val);
                  if (doc) {
                    setReferencedDocId(val);
                    setReferencedDocTitle(doc.title || '');
                  }
                }}
                style={{ width: 160, minWidth: 120 }}
                size="small"
                value={referencedDocId ? `${referencedDocId}::${referencedDocTitle}` : undefined}
                labelRender={
                  referencedDocId
                    ? () => <span style={{ fontSize: 12 }}>{referencedDocTitle}</span>
                    : undefined
                }
              />
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={handleSend}
                loading={sending}
                style={{ borderRadius: 8, height: 40, width: 40 }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
