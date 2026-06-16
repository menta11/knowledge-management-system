import { useState, useEffect, useCallback } from 'react';
import { Input, Button, App, Empty, Popconfirm } from 'antd';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { collaborationApi } from '../../api/collaboration';
import { useAuthStore } from '../../store/authStore';
import type { Comment } from '../../types';

interface CommentsTabProps {
  documentId: string;
  documentOwnerId: string;
}

function formatTime(dateStr: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function CommentsTab({ documentId, documentOwnerId }: CommentsTabProps) {
  const { user: currentUser } = useAuthStore();
  const { message: messageApi } = App.useApp();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  // 行内编辑状态
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  // 回复状态
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');

  const loadComments = useCallback(() => {
    setLoading(true);
    collaborationApi.comments(documentId)
      .then(setComments)
      .catch(() => messageApi.error('加载评论失败'))
      .finally(() => setLoading(false));
  }, [documentId, messageApi]);

  useEffect(() => { loadComments(); }, [loadComments]);

  const handleSend = async () => {
    if (!input.trim()) return;
    setSending(true);
    try {
      await collaborationApi.addComment({ document_id: documentId, content: input.trim() });
      setInput('');
      loadComments();
    } catch {
      messageApi.error('发送评论失败');
    } finally {
      setSending(false);
    }
  };

  const handleReply = async (parentId: string) => {
    if (!replyContent.trim()) return;
    try {
      await collaborationApi.addComment({
        document_id: documentId,
        content: replyContent.trim(),
        parent_id: parentId,
      });
      setReplyingTo(null);
      setReplyContent('');
      loadComments();
    } catch {
      messageApi.error('回复失败');
    }
  };

  const handleEdit = async (commentId: string) => {
    if (!editContent.trim()) return;
    try {
      await collaborationApi.updateComment(commentId, { content: editContent.trim() });
      setEditingId(null);
      loadComments();
    } catch {
      messageApi.error('编辑失败');
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await collaborationApi.deleteComment(commentId);
      loadComments();
      messageApi.success('已删除');
    } catch {
      messageApi.error('删除失败');
    }
  };

  const canDelete = (comment: Comment) => {
    if (!currentUser) return false;
    return comment.user_id === currentUser.id || currentUser.id === documentOwnerId;
  };

  // 渲染单条评论
  const renderComment = (comment: Comment, depth: number = 0) => {
    const isEditing = editingId === comment.id;
    const isReplying = replyingTo === comment.id;
    const avatar = comment.user?.avatar_url;
    const username = comment.user?.username || '未知用户';

    return (
      <div key={comment.id} style={{ marginLeft: depth > 0 ? 20 : 0 }}>
        <div style={{
          padding: '10px 0',
          borderBottom: '1px solid var(--color-border)',
        }}>
          {/* 用户信息行 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            {avatar ? (
              <img src={avatar} alt="" style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover' }} />
            ) : (
              <div style={{
                width: 22, height: 22, borderRadius: '50%',
                background: 'var(--color-primary)', color: '#fff',
                fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {username[0]?.toUpperCase()}
              </div>
            )}
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-primary)' }}>
              {username}
            </span>
            <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
              {formatTime(comment.created_at)}
            </span>
          </div>

          {/* 内容 或 编辑框 */}
          {isEditing ? (
            <div style={{ marginBottom: 6 }}>
              <Input.TextArea
                size="small"
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={2}
                style={{ fontSize: 12 }}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <Button size="small" type="primary" onClick={() => handleEdit(comment.id)}>保存</Button>
                <Button size="small" onClick={() => setEditingId(null)}>取消</Button>
              </div>
            </div>
          ) : (
            <div style={{
              fontSize: 13, color: 'var(--color-text-primary)',
              lineHeight: 1.6, wordBreak: 'break-word',
            }}>
              {comment.content}
            </div>
          )}

          {/* 操作按钮 */}
          <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
            <button
              onClick={() => { setReplyingTo(comment.id); setReplyContent(''); }}
              style={{
                fontSize: 11, color: 'var(--color-text-muted)', cursor: 'pointer',
                border: 'none', background: 'none', padding: 0,
              }}
            >
              回复
            </button>
            {comment.user_id === currentUser?.id && (
              <button
                onClick={() => { setEditingId(comment.id); setEditContent(comment.content || ''); }}
                style={{
                  fontSize: 11, color: 'var(--color-text-muted)', cursor: 'pointer',
                  border: 'none', background: 'none', padding: 0,
                }}
              >
                <EditOutlined /> 编辑
              </button>
            )}
            {canDelete(comment) && (
              <Popconfirm
                title="确定删除这条评论？"
                onConfirm={() => handleDelete(comment.id)}
                okText="删除"
                cancelText="取消"
              >
                <button style={{
                  fontSize: 11, color: 'var(--color-text-muted)', cursor: 'pointer',
                  border: 'none', background: 'none', padding: 0,
                }}>
                  <DeleteOutlined /> 删除
                </button>
              </Popconfirm>
            )}
          </div>

          {/* 回复输入框 */}
          {isReplying && (
            <div style={{ marginTop: 8 }}>
              <Input.TextArea
                size="small"
                placeholder={`回复 ${username}...`}
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                rows={2}
                style={{ fontSize: 12 }}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <Button size="small" type="primary" onClick={() => handleReply(comment.id)}>回复</Button>
                <Button size="small" onClick={() => setReplyingTo(null)}>取消</Button>
              </div>
            </div>
          )}
        </div>

        {/* 子回复 */}
        {comment.replies.length > 0 && (
          <div>
            {comment.replies.map((reply) => renderComment(reply, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* 评论列表 */}
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 8 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 20, fontSize: 12, color: 'var(--color-text-muted)' }}>加载中...</div>
        ) : comments.length === 0 ? (
          <Empty description="暂无评论" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          comments.map((c) => renderComment(c))
        )}
      </div>

      {/* 输入框 */}
      <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 10, display: 'flex', gap: 8 }}>
        <Input.TextArea
          size="small"
          placeholder="添加评论..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={2}
          style={{ fontSize: 12 }}
        />
        <Button
          type="primary"
          size="small"
          onClick={handleSend}
          loading={sending}
          style={{ alignSelf: 'flex-end' }}
        >
          发送
        </Button>
      </div>
    </div>
  );
}
