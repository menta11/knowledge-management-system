import { App } from 'antd';
import { SunOutlined, MoonOutlined, BgColorsOutlined } from '@ant-design/icons';
import { useAuthStore } from '../../store/authStore';
import { useThemeStore } from '../../store/themeStore';
import type { ThemeMode } from '../../store/themeStore';

const THEME_OPTIONS: { key: ThemeMode; label: string; icon: React.ReactNode; description: string }[] = [
  {
    key: 'light',
    label: '浅色模式',
    icon: <SunOutlined style={{ fontSize: 28 }} />,
    description: '始终使用浅色主题',
  },
  {
    key: 'dark',
    label: '深色模式',
    icon: <MoonOutlined style={{ fontSize: 28 }} />,
    description: '始终使用深色主题，护眼省电',
  },
  {
    key: 'auto',
    label: '跟随系统',
    icon: <BgColorsOutlined style={{ fontSize: 28 }} />,
    description: '根据系统设置自动切换',
  },
];

export default function AppearancePanel() {
  const { message } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const currentTheme = useThemeStore((s) => s.mode);
  const setTheme = useThemeStore((s) => s.setTheme);

  const handleSelect = async (mode: ThemeMode) => {
    setTheme(mode);

    // Persist to backend if user is logged in
    if (user) {
      try {
        await updateUser({
          preferences: { ...user.preferences, theme: mode },
        });
      } catch {
        // Silently ignore — localStorage already persisted
      }
    }
    message.success(
      mode === 'auto'
        ? '已切换为跟随系统主题'
        : mode === 'dark'
          ? '已切换为深色模式'
          : '已切换为浅色模式'
    );
  };

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>外观主题</h2>
        <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
          选择你喜欢的界面主题。深色模式有助于减少屏幕光对眼睛的刺激。
        </p>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        {THEME_OPTIONS.map((opt) => {
          const isSelected = currentTheme === opt.key;
          return (
            <div
              key={opt.key}
              onClick={() => handleSelect(opt.key)}
              style={{
                width: 200,
                padding: 24,
                borderRadius: 10,
                border: `2px solid ${isSelected ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: isSelected ? '#eff6ff' : 'var(--color-bg)',
                cursor: 'pointer',
                textAlign: 'center',
                transition: 'all 0.15s',
                color: isSelected ? 'var(--color-primary)' : 'var(--color-text-primary)',
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.borderColor = 'var(--color-primary)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.borderColor = 'var(--color-border)';
                }
              }}
            >
              <div style={{ marginBottom: 12 }}>{opt.icon}</div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{opt.label}</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{opt.description}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
