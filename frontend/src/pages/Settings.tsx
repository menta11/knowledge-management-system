import { useState } from 'react';
import AIProviderPanel from '../components/settings/AIProviderPanel';
import ProfilePanel from '../components/settings/ProfilePanel';
import SecurityPanel from '../components/settings/SecurityPanel';
import AppearancePanel from '../components/settings/AppearancePanel';
import PlaceholderPanel from '../components/settings/PlaceholderPanel';

const SETTINGS_TABS = [
  { key: 'ai', label: '🤖 AI 模型配置' },
  { key: 'profile', label: '👤 个人资料' },
  { key: 'security', label: '🔒 密码安全' },
  { key: 'appearance', label: '🎨 外观主题' },
  { key: 'data', label: '💾 数据管理' },
  { key: 'notifications', label: '🔔 通知设置' },
];

const TAB_PANELS: Record<string, React.FC> = {
  ai: AIProviderPanel,
  profile: ProfilePanel,
  security: SecurityPanel,
  appearance: AppearancePanel,
  data: PlaceholderPanel,
  notifications: PlaceholderPanel,
};

export default function Settings() {
  const [activeTab, setActiveTab] = useState('ai');

  const Panel = TAB_PANELS[activeTab];

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
      {/* 设置导航 */}
      <div style={{
        width: 200, borderRight: '1px solid var(--color-border)',
        padding: '16px 0', flexShrink: 0,
      }}>
        <div style={{ padding: '0 16px 12px', fontSize: 16, fontWeight: 600 }}>
          设置
        </div>
        {SETTINGS_TABS.map((tab) => (
          <div
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: '10px 16px', fontSize: 13, cursor: 'pointer',
              background: activeTab === tab.key ? '#eff6ff' : 'transparent',
              color: activeTab === tab.key ? 'var(--color-primary)' : 'var(--color-text-primary)',
              borderRight: activeTab === tab.key ? '2px solid var(--color-primary)' : '2px solid transparent',
              fontWeight: activeTab === tab.key ? 500 : 400,
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              if (activeTab !== tab.key) e.currentTarget.style.background = 'var(--color-bg-hover)';
            }}
            onMouseLeave={(e) => {
              if (activeTab !== tab.key) e.currentTarget.style.background = 'transparent';
            }}
          >
            {tab.label}
          </div>
        ))}
      </div>

      {/* 设置内容区 */}
      <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
        <Panel />
      </div>
    </div>
  );
}
