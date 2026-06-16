import { useState, useEffect, useCallback } from 'react';
import { Input, Button, App, Empty } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { graphApi } from '../../api/graph';
import { aiApi } from '../../api/ai';
import { documentsApi } from '../../api/documents';
import type { KnowledgeEdge, DocumentVersion, GraphNode } from '../../types';
import CreateEdgeModal from '../graph/CreateEdgeModal';
import CommentsTab from './CommentsTab';
import ShareTab from './ShareTab';
import { useAuthStore } from '../../store/authStore';

interface EditorSidePanelProps {
  documentId: string;
  documentOwnerId?: string;
  sharedPermission?: string | null;
}

const TABS = [
  { key: 'ai', label: '🤖 AI', emoji: '' },
  { key: 'relations', label: '🔗 关联', emoji: '' },
  { key: 'comments', label: '💬 评论', emoji: '' },
  { key: 'shares', label: '👥 分享', emoji: '' },
  { key: 'versions', label: '📜 版本', emoji: '' },
];

const RELATION_TYPE_LABELS: Record<string, string> = {
  related_to: '相关',
  depends_on: '依赖',
  derived_from: '衍生自',
  contradicts: '矛盾',
  supports: '支持',
};

export default function EditorSidePanel({ documentId, documentOwnerId, sharedPermission }: EditorSidePanelProps) {
  const [activeTab, setActiveTab] = useState('relations');
  const { message: messageApi } = App.useApp();
  const { user: currentUser } = useAuthStore();

  return (
    <div style={{
      width: 280, borderLeft: '1px solid var(--color-border)',
      display: 'flex', flexDirection: 'column',
      background: 'var(--color-bg-panel)', flexShrink: 0,
    }}>
      {/* Tab 切换 */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', overflowX: 'auto' }}>
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              flex: '0 0 auto', padding: '8px 6px', textAlign: 'center', fontSize: 10,
              cursor: 'pointer', border: 'none', background: 'none',
              color: activeTab === tab.key ? 'var(--color-primary)' : 'var(--color-text-muted)',
              borderBottom: activeTab === tab.key
                ? '2px solid var(--color-primary)'
                : '2px solid transparent',
              transition: 'all 0.15s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 内容区 */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        {activeTab === 'ai' && <AITab documentId={documentId} messageApi={messageApi} />}
        {activeTab === 'relations' && <RelationsTab documentId={documentId} messageApi={messageApi} />}
        {activeTab === 'comments' && <CommentsTab documentId={documentId} documentOwnerId={documentOwnerId || ''} />}
        {activeTab === 'shares' && <ShareTab documentId={documentId} canManage={currentUser?.id === documentOwnerId || sharedPermission === 'admin'} />}
        {activeTab === 'versions' && <VersionsTab documentId={documentId} messageApi={messageApi} />}
      </div>
    </div>
  );
}

// AI Tab
function AITab({ documentId }: { documentId: string; messageApi: ReturnType<typeof App.useApp>['message'] }) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSend = useCallback(async () => {
    if (!input.trim()) return;
    const userMsg = { role: 'user', content: input };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await aiApi.ask({ document_id: documentId, question: input });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.answer }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'AI 请求失败，请检查 AI 提供商配置。' }]);
    } finally {
      setLoading(false);
    }
  }, [input, documentId]);

  return (
    <>
      {messages.length === 0 ? (
        <div style={{ color: 'var(--color-text-muted)', fontSize: 12, textAlign: 'center', padding: 20 }}>
          向 AI 提问关于这篇文档的内容
        </div>
      ) : (
        messages.map((msg, i) => (
          <div
            key={i}
            style={{
              background: msg.role === 'user' ? 'var(--color-primary)' : 'var(--color-bg-hover)',
              color: msg.role === 'user' ? '#fff' : 'var(--color-text-primary)',
              borderRadius: 8, padding: '8px 10px', marginBottom: 6,
              fontSize: 12, lineHeight: 1.6,
              marginLeft: msg.role === 'user' ? 20 : 0,
              marginRight: msg.role === 'user' ? 0 : 20,
            }}
          >
            {msg.content}
          </div>
        ))
      )}
      {loading && (
        <div style={{ fontSize: 11, color: 'var(--color-text-muted)', textAlign: 'center', padding: 4 }}>
          AI 思考中...
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <Input
          size="small"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入问题..."
          onPressEnter={handleSend}
          style={{ fontSize: 12 }}
        />
        <Button size="small" type="primary" icon={<SendOutlined />} onClick={handleSend} loading={loading} />
      </div>
    </>
  );
}

// 关联 Tab
function RelationsTab({ documentId, messageApi }: { documentId: string; messageApi: ReturnType<typeof App.useApp>['message'] }) {
  const [edges, setEdges] = useState<KnowledgeEdge[]>([]);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const loadRelations = useCallback(() => {
    setLoading(true);
    graphApi.getFullGraph()
      .then((data) => {
        setNodes(data.nodes);
        const related = data.edges.filter(
          (e: KnowledgeEdge) => e.source_id === documentId || e.target_id === documentId
        );
        setEdges(related);
      })
      .catch(() => messageApi.error('加载关联失败'))
      .finally(() => setLoading(false));
  }, [documentId, messageApi]);

  useEffect(() => { loadRelations(); }, [loadRelations]);

  const getNodeTitle = (id: string) => nodes.find((n) => n.id === id)?.title || id.slice(0, 8);

  return (
    <>
      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 10 }}>
        关联文档 ({edges.length})
      </div>
      {loading ? (
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center' }}>加载中...</div>
      ) : edges.length === 0 ? (
        <Empty description="暂无关联文档" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        edges.map((edge) => {
          const isSource = edge.source_id === documentId;
          const relatedId = isSource ? edge.target_id : edge.source_id;
          return (
            <div
              key={edge.id}
              style={{
                display: 'flex', gap: 8, padding: 10,
                border: '1px solid var(--color-border)', borderRadius: 8,
                marginBottom: 6, cursor: 'pointer', background: 'var(--color-bg)',
              }}
            >
              <div style={{
                width: 32, height: 32, borderRadius: 6,
                background: '#dbeafe', display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                fontSize: 14, flexShrink: 0,
              }}>
                📄
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize: 12, fontWeight: 600, marginBottom: 2,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {getNodeTitle(relatedId)}
                </div>
                <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
                  关联类型：{RELATION_TYPE_LABELS[edge.relation_type] || edge.relation_type}
                </div>
              </div>
            </div>
          );
        })
      )}
      <button
        onClick={() => setCreateModalOpen(true)}
        style={{
          width: '100%', border: '1px dashed var(--color-border)', borderRadius: 8,
          padding: 8, textAlign: 'center', fontSize: 12, color: 'var(--color-text-muted)',
          cursor: 'pointer', background: 'none', marginTop: 4,
        }}
      >
        + 添加关联文档
      </button>

      <CreateEdgeModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={loadRelations}
      />

      {/* AI 建议 */}
      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', margin: '16px 0 10px' }}>AI 建议</div>
      <div style={{
        background: 'var(--color-bg-hover)', borderRadius: 8, padding: 10,
        fontSize: 12, color: 'var(--color-text-primary)', lineHeight: 1.6,
      }}>
        <div style={{ fontWeight: 600, color: 'var(--color-primary)', marginBottom: 4, fontSize: 11 }}>
          💡 发现潜在关联
        </div>
        AI 将基于文档内容为你推荐关联文档，点击工具栏中的 AI 按钮发现关联。
      </div>
    </>
  );
}

// 版本 Tab
function VersionsTab({ documentId, messageApi }: { documentId: string; messageApi: ReturnType<typeof App.useApp>['message'] }) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    documentsApi.versions(documentId)
      .then(setVersions)
      .catch(() => messageApi.error('加载版本历史失败'))
      .finally(() => setLoading(false));
  }, [documentId, messageApi]);

  return (
    <>
      {loading ? (
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center' }}>加载中...</div>
      ) : versions.length === 0 ? (
        <Empty description="暂无版本历史" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        versions.map((v, i) => (
          <div key={v.id} style={{
            display: 'flex', gap: 10, padding: '8px 0',
            borderBottom: '1px solid var(--color-border)',
          }}>
            <div style={{
              width: 8, height: 8, borderRadius: '50%',
              background: i === 0 ? 'var(--color-success)' : 'var(--color-primary)',
              marginTop: 5, flexShrink: 0,
              boxShadow: i === 0 ? '0 0 0 3px rgba(34,197,94,0.2)' : 'none',
            }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 600 }}>
                版本 {v.version_number}
                {i === 0 && <span style={{ color: 'var(--color-success)', marginLeft: 6, fontWeight: 400 }}>当前</span>}
              </div>
              <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
                {v.created_by_username && <span>👤 {v.created_by_username} · </span>}
                {v.created_at ? new Date(v.created_at).toLocaleString('zh-CN') : ''}
              </div>
              {v.change_summary && (
                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                  {v.change_summary}
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </>
  );
}
