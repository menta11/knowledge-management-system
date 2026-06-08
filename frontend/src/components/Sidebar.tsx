import { useLocation, useNavigate } from 'react-router-dom';
import { LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Tooltip } from 'antd';
import { useAuthStore } from '../store/authStore';

const menuItems = [
  { icon: '📄', label: '知识库', path: '/documents' },
  { icon: '💬', label: 'AI 对话', path: '/ai' },
  { icon: '🏷️', label: '标签', path: '/tags' },
  { icon: '⭐', label: '收藏', path: '/favorites' },
  { icon: '🕐', label: '最近', path: '/recent' },
  { icon: '🕸️', label: '图谱', path: '/graph' },
  { icon: '⚙️', label: '设置', path: '/settings', bottom: true },
];

export default function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div style={{
      width: 'var(--sidebar-width)',
      background: 'var(--color-bg-sidebar)',
      borderRight: '1px solid var(--color-border)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '16px 0',
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div style={{
        width: 36, height: 36,
        background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
        borderRadius: 10, display: 'flex', alignItems: 'center',
        justifyContent: 'center', color: '#fff', fontWeight: 'bold',
        fontSize: 16, marginBottom: 20, cursor: 'pointer',
      }} onClick={() => navigate('/documents')}>K</div>

      {/* 主导航 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        {menuItems.filter(m => !m.bottom).map(item => {
          const isActive = location.pathname.startsWith(item.path);
          return (
            <div
              key={item.path}
              onClick={() => navigate(item.path)}
              style={{
                width: 76, height: 56, display: 'flex',
                flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', borderRadius: 10,
                cursor: 'pointer', gap: 3,
                background: isActive ? 'var(--color-primary)' : 'transparent',
                color: isActive ? '#fff' : 'var(--color-text-muted)',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => {
                if (!isActive) e.currentTarget.style.background = 'var(--color-bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!isActive) e.currentTarget.style.background = 'transparent';
              }}
            >
              <span style={{ fontSize: 18, lineHeight: 1 }}>{item.icon}</span>
              <span style={{ fontSize: 9, letterSpacing: 0.3 }}>{item.label}</span>
            </div>
          );
        })}
      </div>

      {/* 底部区域：用户信息 + 退出 + 设置 */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* 用户头像 + 退出 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <Tooltip title={user?.username || '用户'} placement="right">
            <Avatar
              size={28}
              icon={<UserOutlined />}
              src={user?.avatar_url}
              style={{ background: '#e0e7ff', color: '#3b82f6', fontSize: 12 }}
            />
          </Tooltip>
          <Tooltip title="退出登录" placement="right">
            <LogoutOutlined
              onClick={handleLogout}
              style={{ fontSize: 14, color: 'var(--color-text-muted)', cursor: 'pointer' }}
            />
          </Tooltip>
        </div>

        {/* 设置 */}
        {menuItems.filter(m => m.bottom).map(item => {
          const isActive = location.pathname.startsWith(item.path);
          return (
            <div
              key={item.path}
              onClick={() => navigate(item.path)}
              style={{
                width: 76, height: 56, display: 'flex',
                flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', borderRadius: 10,
                cursor: 'pointer', gap: 3,
                background: isActive ? 'var(--color-primary)' : 'transparent',
                color: isActive ? '#fff' : 'var(--color-text-muted)',
                transition: 'all 0.15s',
              }}
            >
              <span style={{ fontSize: 18, lineHeight: 1 }}>{item.icon}</span>
              <span style={{ fontSize: 9, letterSpacing: 0.3 }}>{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
