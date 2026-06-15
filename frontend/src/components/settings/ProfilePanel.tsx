import { useState, useEffect } from 'react';
import { Input, Button, App } from 'antd';
import { useAuthStore } from '../../store/authStore';

const labelStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 500,
  color: 'var(--color-text-secondary)',
  marginBottom: 4,
  display: 'block',
};

const inputStyle: React.CSSProperties = {
  marginBottom: 16,
};

export default function ProfilePanel() {
  const { message } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setEmail(user.email);
      setAvatarUrl(user.avatar_url || '');
    }
  }, [user]);

  const handleSave = async () => {
    if (!username.trim()) {
      message.error('用户名不能为空');
      return;
    }
    if (!email.trim()) {
      message.error('邮箱不能为空');
      return;
    }
    setSaving(true);
    try {
      await updateUser({
        username: username.trim(),
        email: email.trim(),
        avatar_url: avatarUrl.trim() || undefined,
      });
      message.success('个人资料已更新');
    } catch (err: unknown) {
      const detail =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response: { data?: { detail?: string } } }).response?.data?.detail
          : undefined;
      message.error(typeof detail === 'string' ? detail : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (user) {
      setUsername(user.username);
      setEmail(user.email);
      setAvatarUrl(user.avatar_url || '');
    }
  };

  if (!user) return null;

  const isModified =
    username !== user.username ||
    email !== user.email ||
    avatarUrl !== (user.avatar_url || '');

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>个人资料</h2>
        <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
          修改用户名、邮箱和头像地址。修改后需重新登录刷新认证状态。
        </p>
      </div>

      <div style={{ maxWidth: 480 }}>
        {/* 用户 ID（只读） */}
        <label style={labelStyle}>用户 ID</label>
        <Input value={user.id} disabled style={{ marginBottom: 16 }} />

        {/* 注册时间（只读） */}
        <label style={labelStyle}>注册时间</label>
        <Input
          value={user.created_at ? new Date(user.created_at).toLocaleString('zh-CN') : '未知'}
          disabled
          style={{ marginBottom: 16 }}
        />

        {/* 账户状态（只读） */}
        <label style={labelStyle}>账户状态</label>
        <Input
          value={user.is_active ? '正常' : '已禁用'}
          disabled
          style={{
            marginBottom: 16,
            color: user.is_active ? 'var(--color-success)' : 'var(--color-danger)',
          }}
        />

        {/* 用户名 */}
        <label style={labelStyle}>用户名</label>
        <Input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="输入用户名"
          maxLength={50}
          style={inputStyle}
        />

        {/* 邮箱 */}
        <label style={labelStyle}>邮箱</label>
        <Input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="输入邮箱地址"
          type="email"
          maxLength={255}
          style={inputStyle}
        />

        {/* 头像 URL */}
        <label style={labelStyle}>头像地址</label>
        <Input
          value={avatarUrl}
          onChange={(e) => setAvatarUrl(e.target.value)}
          placeholder="https://example.com/avatar.png"
          style={inputStyle}
        />

        {/* 操作按钮 */}
        <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
          <Button type="primary" onClick={handleSave} loading={saving} disabled={!isModified}>
            保存修改
          </Button>
          <Button onClick={handleReset} disabled={!isModified}>
            重置
          </Button>
        </div>
      </div>
    </>
  );
}
