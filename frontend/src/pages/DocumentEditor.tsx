import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, App, Modal, Empty, Spin } from 'antd';
import {
  ArrowLeftOutlined, DeleteOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { documentsApi } from '../api/documents';
import { tagsApi } from '../api/tags';
import TiptapEditor from '../components/editor/TiptapEditor';
import EditorSidePanel from '../components/editor/EditorSidePanel';
import TagPill from '../components/TagPill';
import type { Document } from '../types';
import type { Tag } from '../types';

export default function DocumentEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();

  const [document, setDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [docTags, setDocTags] = useState<Tag[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [showTagSelector, setShowTagSelector] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 权限控制
  const sharedPerm = document?.shared_permission;
  const isOwner = !sharedPerm;
  const canEdit = isOwner || sharedPerm === 'edit' || sharedPerm === 'admin';
  const isReadOnly = !canEdit;

  // 加载文档
  useEffect(() => {
    if (!id) return;
    setLoading(true);
    documentsApi.get(id)
      .then((doc) => {
        setDocument(doc);
        setDocTags(doc.tags ?? []);
        setLastSaved(doc.updated_at ? new Date(doc.updated_at) : null);
      })
      .catch(() => {
        messageApi.error('加载文档失败');
        navigate('/documents');
      })
      .finally(() => setLoading(false));
  }, [id, navigate, messageApi]);

  // 加载标签
  useEffect(() => {
    tagsApi.list().then(setAllTags).catch(() => {});
  }, []);

  // 自动保存
  const handleContentUpdate = useCallback((html: string) => {
    if (!id || !document) return;

    // 防抖保存：2 秒无操作后保存
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        setSaving(true);
        await documentsApi.update(id, { content: html });
        setLastSaved(new Date());
        setSaving(false);
      } catch {
        setSaving(false);
      }
    }, 2000);
  }, [id, document]);

  // 标题更新
  const handleTitleChange = useCallback((title: string) => {
    if (!id || !document) return;
    setDocument((prev) => prev ? { ...prev, title } : null);

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        await documentsApi.update(id, { title });
        setLastSaved(new Date());
      } catch {
        messageApi.error('保存标题失败');
      }
    }, 1000);
  }, [id, document, messageApi]);

  // 添加标签
  const handleAddTag = useCallback((tag: Tag) => {
    if (!id) return;
    documentsApi.addTag(id, tag.id)
      .then((updatedDoc) => {
        setDocTags(updatedDoc.tags ?? []);
        setShowTagSelector(false);
        messageApi.success(`已添加标签「${tag.name}」`);
      })
      .catch(() => {
        messageApi.error('添加标签失败');
      });
  }, [id, messageApi]);

  // 移除标签
  const handleRemoveTag = useCallback((tagId: string) => {
    if (!id) return;
    documentsApi.removeTag(id, tagId)
      .then((updatedDoc) => {
        setDocTags(updatedDoc.tags ?? []);
      })
      .catch(() => {
        messageApi.error('移除标签失败');
      });
  }, [id, messageApi]);

  // 删除文档
  const handleDelete = useCallback(() => {
    if (!id) return;
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除「${document?.title}」吗？此操作不可恢复。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await documentsApi.delete(id);
          messageApi.success('文档已删除');
          navigate('/documents');
        } catch {
          messageApi.error('删除失败');
        }
      },
    });
  }, [id, document, navigate, messageApi]);

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" tip="加载文档中..." />
      </div>
    );
  }

  if (!document) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Empty description="文档不存在" />
      </div>
    );
  }

  const saveStatusText = saving
    ? '保存中...'
    : lastSaved
      ? `已自动保存 · ${lastSaved.toLocaleTimeString('zh-CN')}`
      : '未保存';

  return (
    <>
      {/* 顶部栏 */}
      <div style={{
        height: 52, borderBottom: '1px solid var(--color-border)',
        display: 'flex', alignItems: 'center', padding: '0 20px', gap: 12, flexShrink: 0,
      }}>
        <button
          onClick={() => navigate('/documents')}
          style={{
            display: 'flex', alignItems: 'center', gap: 4,
            color: 'var(--color-text-secondary)', fontSize: 13,
            cursor: 'pointer', padding: '4px 8px', borderRadius: 6,
            border: 'none', background: 'none',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-hover)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
        >
          <ArrowLeftOutlined /> 知识库
        </button>
        <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>/</span>
        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          {document.title}
        </span>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{
            fontSize: 11, color: saving ? 'var(--color-text-muted)' : 'var(--color-success)',
            display: 'flex', alignItems: 'center', gap: 4,
          }}>
            <CheckCircleOutlined />
            {saveStatusText}
          </span>
          {isOwner && (
            <Button size="small" icon={<DeleteOutlined />} onClick={handleDelete} style={{ borderRadius: 8 }}>
              删除
            </Button>
          )}
        </div>
      </div>

      {/* 权限提示横幅 */}
      {document.shared_permission === 'view' && (
        <div style={{
          background: '#dbeafe', color: '#1e40af', padding: '8px 16px',
          fontSize: 13, textAlign: 'center', borderBottom: '1px solid #bfdbfe',
        }}>
          👁️ 你对此文档只有<strong>查看</strong>权限，无法编辑或评论
        </div>
      )}
      {document.shared_permission === 'comment' && (
        <div style={{
          background: '#d1fae5', color: '#065f46', padding: '8px 16px',
          fontSize: 13, textAlign: 'center', borderBottom: '1px solid #a7f3d0',
        }}>
          💬 你对此文档有<strong>评论</strong>权限，无法编辑文档内容
        </div>
      )}

      {/* 编辑器布局 */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* 编辑器主区域 */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* 标题 + 标签 */}
          <div style={{ padding: '28px 48px 0', flexShrink: 0 }}>
            <input
              value={document.title}
              onChange={isReadOnly ? undefined : (e) => handleTitleChange(e.target.value)}
              placeholder="无标题文档"
              readOnly={isReadOnly}
              style={{
                border: 'none', outline: 'none', fontSize: 28, fontWeight: 700,
                width: '100%', color: 'var(--color-text-primary)', background: 'transparent',
                cursor: isReadOnly ? 'default' : 'text',
              }}
            />
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              marginTop: 10, paddingBottom: 16, borderBottom: '1px solid var(--color-border)',
            }}>
              {docTags.map((tag) => (
                <TagPill
                  key={tag.id}
                  name={tag.name}
                  color={tag.color}
                  closable={isOwner}
                  onClose={isOwner ? () => handleRemoveTag(tag.id) : undefined}
                />
              ))}
              {isOwner && (
                <button
                  onClick={() => setShowTagSelector(true)}
                  style={{
                    padding: '3px 10px', borderRadius: 12, fontSize: 11,
                    color: 'var(--color-text-muted)', border: '1px dashed var(--color-border)',
                    cursor: 'pointer', background: 'none',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--color-primary)';
                    e.currentTarget.style.color = 'var(--color-primary)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--color-border)';
                    e.currentTarget.style.color = 'var(--color-text-muted)';
                  }}
                >
                  + 添加标签
                </button>
              )}
            </div>
          </div>

          {/* Tiptap 编辑器 */}
          <TiptapEditor
            content={document.content || ''}
            onUpdate={isReadOnly ? undefined : handleContentUpdate}
            readOnly={isReadOnly}
          />
        </div>

        {/* 右侧面板 */}
        {id && <EditorSidePanel documentId={id} documentOwnerId={document?.owner_id} sharedPermission={document?.shared_permission} />}
      </div>

      {/* 标签选择器 Modal */}
      <Modal
        title="添加标签"
        open={showTagSelector}
        onCancel={() => setShowTagSelector(false)}
        footer={null}
        width={360}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '12px 0' }}>
          {allTags
            .filter((t) => !docTags.some((dt) => dt.id === t.id))
            .map((tag) => (
              <TagPill
                key={tag.id}
                name={tag.name}
                color={tag.color}
                onClick={() => handleAddTag(tag)}
                style={{ cursor: 'pointer' }}
              />
            ))}
          {allTags.filter((t) => !docTags.some((dt) => dt.id === t.id)).length === 0 && (
            <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
              所有标签已添加，或暂无可用标签
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
