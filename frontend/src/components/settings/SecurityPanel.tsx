import { useState } from 'react';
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

export default function SecurityPanel() {
  const { message } = App.useApp();
  const changePassword = useAuthStore((s) => s.changePassword);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async () => {
    if (!oldPassword) {
      message.error('请输入当前密码');
      return;
    }
    if (newPassword.length < 8) {
      message.error('新密码长度不能少于 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      message.error('两次输入的新密码不一致');
      return;
    }

    setSaving(true);
    try {
      await changePassword({ old_password: oldPassword, new_password: newPassword });
      message.success('密码修改成功');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const detail =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response: { data?: { detail?: string } } }).response?.data?.detail
          : undefined;
      message.error(typeof detail === 'string' ? detail : '密码修改失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const canSubmit = oldPassword && newPassword.length >= 8 && confirmPassword;

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>密码安全</h2>
        <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
          修改登录密码。密码修改后不会自动登出，建议定期更新密码。
        </p>
      </div>

      <div style={{ maxWidth: 400 }}>
        {/* 当前密码 */}
        <label style={labelStyle}>当前密码</label>
        <Input.Password
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          placeholder="输入当前密码"
          style={inputStyle}
        />

        {/* 新密码 */}
        <label style={labelStyle}>新密码</label>
        <Input.Password
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="至少 8 位字符"
          minLength={8}
          style={inputStyle}
        />

        {/* 确认新密码 */}
        <label style={labelStyle}>确认新密码</label>
        <Input.Password
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="再次输入新密码"
          style={inputStyle}
        />

        {/* 操作按钮 */}
        <div style={{ marginTop: 8 }}>
          <Button type="primary" onClick={handleChangePassword} loading={saving} disabled={!canSubmit}>
            修改密码
          </Button>
        </div>
      </div>
    </>
  );
}
