import { useState, useEffect, useCallback } from 'react';
import { Button, Select, DatePicker, App, Empty, Popconfirm, Modal, Radio, Spin } from 'antd';
import { DeleteOutlined, UserAddOutlined } from '@ant-design/icons';
import { collaborationApi } from '../../api/collaboration';
import type { DocumentShare, UserSearchResult } from '../../types';
import dayjs from 'dayjs';

interface ShareTabProps {
  documentId: string;
  canManage: boolean;
}

const PERMISSION_OPTIONS = [
  { value: 'view', label: '可查看' },
  { value: 'comment', label: '可评论' },
  { value: 'edit', label: '可编辑' },
  { value: 'admin', label: '完全控制' },
];

export default function ShareTab({ documentId, canManage }: ShareTabProps) {
  const { message: messageApi } = App.useApp();
  const [shares, setShares] = useState<DocumentShare[]>([]);
  const [loading, setLoading] = useState(false);

  // Modal 状态
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [permission, setPermission] = useState<'view' | 'comment' | 'edit' | 'admin'>('view');
  const [expiresAt, setExpiresAt] = useState<dayjs.Dayjs | null>(null);
  const [sharing, setSharing] = useState(false);

  // 用户搜索
  const [userSearch, setUserSearch] = useState('');
  const [userOptions, setUserOptions] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const loadShares = useCallback(() => {
    if (!canManage) return;
    setLoading(true);
    collaborationApi.listShares(documentId)
      .then(setShares)
      .catch(() => messageApi.error('加载分享列表失败'))
      .finally(() => setLoading(false));
  }, [documentId, messageApi, canManage]);

  useEffect(() => { loadShares(); }, [loadShares]);

  const handleSearchUsers = useCallback((value: string) => {
    if (value.length < 1) {
      setUserOptions([]);
      return;
    }
    setSearching(true);
    setUserSearch(value);
    collaborationApi.searchUsers(value, 10)
      .then(setUserOptions)
      .catch(() => messageApi.error('搜索用户失败'))
      .finally(() => setSearching(false));
  }, [messageApi]);

  const handleShare = async () => {
    if (!selectedUser) return;
    setSharing(true);
    try {
      await collaborationApi.share({
        document_id: documentId,
        shared_with: selectedUser.id,
        permission,
        expires_at: expiresAt?.toISOString(),
      });
      messageApi.success('分享成功');
      setModalOpen(false);
      setSelectedUser(null);
      setPermission('view');
      setExpiresAt(null);
      loadShares();
    } catch (err: any) {
      messageApi.error(err?.response?.data?.detail || '分享失败');
    } finally {
      setSharing(false);
    }
  };

  const handleRevoke = async (shareId: string) => {
    try {
      await collaborationApi.removeShare(shareId);
      messageApi.success('已撤销');
      loadShares();
    } catch {
      messageApi.error('撤销失败');
    }
  };

  // 无管理权限：不调 API，直接提示
  if (!canManage) {
    return (
      <Empty
        description="你无权管理此文档的分享权限"
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        style={{ paddingTop: 20 }}
      />
    );
  }

  return (
    <>
      {/* 已分享列表 */}
      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 10 }}>
        已分享 ({shares.length})
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 20, fontSize: 12, color: 'var(--color-text-muted)' }}>加载中...</div>
      ) : shares.length === 0 ? (
        <Empty description="尚未分享给任何人" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        shares.map((share) => (
          <div key={share.id} style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: 8,
            border: '1px solid var(--color-border)', borderRadius: 8,
            marginBottom: 6, background: 'var(--color-bg)',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 2 }}>
                {share.shared_with_username}
              </div>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <span style={{
                  fontSize: 10, padding: '1px 6px', borderRadius: 4,
                  background: permissionBg(share.permission),
                  color: permissionColor(share.permission),
                }}>
                  {permissionLabel(share.permission)}
                </span>
                {share.expires_at && (
                  <span style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
                    · {dayjs(share.expires_at).format('YYYY-MM-DD')} 到期
                  </span>
                )}
              </div>
            </div>
            {canManage && (
              <Popconfirm
                title="确定撤销此分享？"
                onConfirm={() => handleRevoke(share.id)}
                okText="撤销"
                cancelText="取消"
              >
                <Button size="small" danger icon={<DeleteOutlined />} type="text" />
              </Popconfirm>
            )}
          </div>
        ))
      )}

      {/* 分享按钮 */}
      {canManage && (
        <Button
          type="dashed"
          icon={<UserAddOutlined />}
          block
          onClick={() => setModalOpen(true)}
          style={{ marginTop: shares.length > 0 ? 8 : 0 }}
        >
          分享给用户
        </Button>
      )}

      {/* 分享 Modal */}
      <Modal
        title="分享文档"
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setSelectedUser(null); }}
        footer={[
          <Button key="cancel" onClick={() => setModalOpen(false)}>取消</Button>,
          <Button key="share" type="primary" loading={sharing} disabled={!selectedUser} onClick={handleShare}>确认分享</Button>,
        ]}
        destroyOnClose
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>用户</div>
            <Select
              showSearch
              value={selectedUser?.id}
              placeholder="输入用户名或邮箱搜索..."
              filterOption={false}
              onSearch={handleSearchUsers}
              onSelect={(value) => {
                const u = userOptions.find((o) => o.id === value);
                setSelectedUser(u || null);
              }}
              style={{ width: '100%' }}
              options={userOptions.map((u) => ({
                value: u.id,
                label: (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {u.avatar_url ? (
                      <img src={u.avatar_url} alt="" style={{ width: 20, height: 20, borderRadius: '50%' }} />
                    ) : (
                      <div style={{ width: 20, height: 20, borderRadius: '50%', background: 'var(--color-primary)', color: '#fff', fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {u.username[0]?.toUpperCase()}
                      </div>
                    )}
                    <span>{u.username}</span>
                  </div>
                ),
              }))}
              notFoundContent={searching ? <Spin size="small" /> : userSearch ? '未找到用户' : '输入关键词搜索'}
            />
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>权限</div>
            <Radio.Group
              value={permission}
              onChange={(e) => setPermission(e.target.value)}
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              {PERMISSION_OPTIONS.map((opt) => (
                <Radio key={opt.value} value={opt.value} style={{ fontSize: 12 }}>{opt.label}</Radio>
              ))}
            </Radio.Group>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>过期时间（可选）</div>
            <DatePicker
              value={expiresAt}
              onChange={setExpiresAt}
              style={{ width: '100%' }}
              placeholder="永不过期"
              disabledDate={(current) => current && current.isBefore(dayjs().startOf('day'))}
            />
          </div>
        </div>
      </Modal>
    </>
  );
}

function permissionLabel(p: string): string {
  const map: Record<string, string> = { view: '可查看', comment: '可评论', edit: '可编辑', admin: '完全控制' };
  return map[p] || p;
}

function permissionBg(p: string): string {
  const map: Record<string, string> = { view: '#dbeafe', comment: '#d1fae5', edit: '#ffedd5', admin: '#ede9fe' };
  return map[p] || '#f3f4f6';
}

function permissionColor(p: string): string {
  const map: Record<string, string> = { view: '#2563eb', comment: '#059669', edit: '#ea580c', admin: '#7c3aed' };
  return map[p] || '#6b7280';
}
