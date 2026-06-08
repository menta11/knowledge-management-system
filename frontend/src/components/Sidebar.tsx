import { useLocation, useNavigate } from 'react-router-dom';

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
      <div style={{
        width: 36,
        height: 36,
        background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
        borderRadius: 10,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
        marginBottom: 20,
      }}>K</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        {menuItems.filter(m => !m.bottom).map(item => (
          <div
            key={item.path}
            onClick={() => navigate(item.path)}
            style={{
              width: 76,
              height: 56,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 10,
              cursor: 'pointer',
              gap: 3,
              background: location.pathname.startsWith(item.path) ? 'var(--color-primary)' : 'transparent',
              color: location.pathname.startsWith(item.path) ? '#fff' : 'var(--color-text-muted)',
              transition: 'all 0.15s',
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>{item.icon}</span>
            <span style={{ fontSize: 9, letterSpacing: 0.3 }}>{item.label}</span>
          </div>
        ))}
      </div>

      <div>
        {menuItems.filter(m => m.bottom).map(item => (
          <div
            key={item.path}
            onClick={() => navigate(item.path)}
            style={{
              width: 76,
              height: 56,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 10,
              cursor: 'pointer',
              gap: 3,
              background: location.pathname.startsWith(item.path) ? 'var(--color-primary)' : 'transparent',
              color: location.pathname.startsWith(item.path) ? '#fff' : 'var(--color-text-muted)',
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>{item.icon}</span>
            <span style={{ fontSize: 9, letterSpacing: 0.3 }}>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
