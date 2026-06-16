import { Card } from 'antd';
import { StarOutlined, StarFilled } from '@ant-design/icons';
import type { Document } from '../types';
import TagPill from './TagPill';

// 文档类型图标和颜色
const DOC_TYPE_STYLES: Record<string, { icon: string; bg: string }> = {
  note: { icon: '📝', bg: '#dbeafe' },
  ai_chat: { icon: '🤖', bg: '#ede9fe' },
  markdown: { icon: '📋', bg: '#d1fae5' },
  rich_text: { icon: '📄', bg: '#ffedd5' },
};

const CONTENT_TYPE_LABELS: Record<string, string> = {
  note: '笔记',
  ai_chat: 'AI 对话',
  markdown: 'Markdown',
  rich_text: '富文本',
};

interface DocCardProps {
  document: Document;
  viewMode?: 'list' | 'grid';
  favorited?: boolean;
  tags?: { name: string; color: string | null }[];
  onToggleFavorite?: (id: string) => void;
  onClick?: (id: string) => void;
}

function formatTime(dateStr: string | null): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} 天前`;
  return date.toLocaleDateString('zh-CN');
}

function sharedPermissionLabel(p: string): string {
  const map: Record<string, string> = { view: '可查看', comment: '可评论', edit: '可编辑', admin: '完全控制' };
  return map[p] || p;
}

function SharedBadge() {
  return (
    <span style={{
      position: 'absolute', top: 0, right: 0,
      fontSize: 10, color: '#fff', background: 'var(--color-primary)',
      padding: '1px 7px', borderRadius: '0 10px 0 8px',
      fontWeight: 600,
    }}>
      分享
    </span>
  );
}

export default function DocCard({
  document,
  viewMode = 'list',
  favorited,
  tags = [],
  onToggleFavorite,
  onClick,
}: DocCardProps) {
  const typeStyle = DOC_TYPE_STYLES[document.content_type] || DOC_TYPE_STYLES.note;

  const handleFavClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite?.(document.id);
  };

  if (viewMode === 'grid') {
    const isShared = !!document.shared_by_username;

    return (
      <Card
        hoverable
        onClick={() => onClick?.(document.id)}
        style={{
          borderRadius: 'var(--radius-card)',
          border: '1px solid var(--color-border)',
          height: '100%',
          position: 'relative',
          overflow: 'hidden',
        }}
        styles={{ body: { padding: 16 } }}
      >
        {isShared && <SharedBadge />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{
              width: 36, height: 36, borderRadius: 8,
              background: typeStyle.bg, display: 'flex',
              alignItems: 'center', justifyContent: 'center', fontSize: 18,
            }}>
              {typeStyle.icon}
            </div>
            {onToggleFavorite && (
              <span onClick={handleFavClick} style={{ cursor: 'pointer', fontSize: 16 }}>
                {favorited ? <StarFilled style={{ color: '#f59e0b' }} /> : <StarOutlined style={{ color: 'var(--color-text-muted)' }} />}
              </span>
            )}
          </div>
          <div style={{
            fontWeight: 600, fontSize: 14, color: 'var(--color-text-primary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {document.title}
          </div>
          <div style={{
            fontSize: 12, color: 'var(--color-text-secondary)',
            overflow: 'hidden', textOverflow: 'ellipsis',
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
            lineHeight: 1.5, flex: 1,
          }}>
            {document.summary || document.content?.slice(0, 120) || '暂无内容'}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {tags.slice(0, 3).map((tag, i) => (
              <TagPill key={i} name={tag.name} color={tag.color} />
            ))}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
            {formatTime(document.viewed_at)}
          </div>
          {isShared && (
            <div style={{ fontSize: 10, color: 'var(--color-text-muted)', borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
              👤 来自 {document.shared_by_username} · {sharedPermissionLabel(document.shared_permission || 'view')}
            </div>
          )}
        </div>
      </Card>
    );
  }

  // 列表模式
  const isShared = !!document.shared_by_username;

  return (
    <div
      onClick={() => onClick?.(document.id)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '12px 16px',
        borderRadius: 'var(--radius-card)',
        border: '1px solid var(--color-border)',
        cursor: 'pointer',
        transition: 'all 0.15s',
        background: 'var(--color-bg)',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-primary)';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(59,130,246,0.1)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-border)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {isShared && <SharedBadge />}
      {/* 文档类型图标 */}
      <div style={{
        width: 40, height: 40, borderRadius: 8,
        background: typeStyle.bg, display: 'flex',
        alignItems: 'center', justifyContent: 'center', fontSize: 20,
        flexShrink: 0,
      }}>
        {typeStyle.icon}
      </div>

      {/* 文档信息 */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--color-text-primary)' }}>
            {document.title}
          </span>
          <span style={{
            fontSize: 11, color: 'var(--color-text-muted)',
            background: 'var(--color-bg-hover)', padding: '1px 6px',
            borderRadius: 4,
          }}>
            {CONTENT_TYPE_LABELS[document.content_type] || document.content_type}
          </span>
        </div>
        <div style={{
          fontSize: 12, color: 'var(--color-text-secondary)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          marginTop: 2,
        }}>
          {isShared ? (
            <span>👤 来自 {document.shared_by_username} · {sharedPermissionLabel(document.shared_permission || 'view')}</span>
          ) : (
            document.summary || document.content?.slice(0, 80) || '暂无内容'
          )}
        </div>
      </div>

      {/* 标签 + 时间 + 收藏 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        {!isShared && tags.length > 0 && (
          <div style={{ display: 'flex', gap: 4 }}>
            {tags.slice(0, 2).map((tag, i) => (
              <TagPill key={i} name={tag.name} color={tag.color} />
            ))}
          </div>
        )}
        <span style={{ fontSize: 12, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
          {formatTime(document.viewed_at)}
        </span>
        {onToggleFavorite && (
          <span onClick={handleFavClick} style={{ cursor: 'pointer', fontSize: 16 }}>
            {favorited ? <StarFilled style={{ color: '#f59e0b' }} /> : <StarOutlined style={{ color: 'var(--color-text-muted)' }} />}
          </span>
        )}
      </div>
    </div>
  );
}
