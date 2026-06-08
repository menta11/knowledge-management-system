import { useEffect, useState, useCallback } from 'react';
import { App, Empty, Spin } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { settingsApi } from '../api/settings';
import type { ProviderResponse } from '../types';
import ProviderCard from '../components/settings/ProviderCard';
import AddProviderModal from '../components/settings/AddProviderModal';

const SETTINGS_TABS = [
  { key: 'ai', label: '🤖 AI 模型配置' },
  { key: 'profile', label: '👤 个人资料' },
  { key: 'security', label: '🔒 密码安全' },
  { key: 'appearance', label: '🎨 外观主题' },
  { key: 'data', label: '💾 数据管理' },
  { key: 'notifications', label: '🔔 通知设置' },
];

export default function Settings() {
  const { message: messageApi } = App.useApp();

  const [activeTab, setActiveTab] = useState('ai');
  const [providers, setProviders] = useState<ProviderResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const fetchProviders = useCallback(async () => {
    try {
      const data = await settingsApi.listProviders();
      setProviders(data);
    } catch {
      messageApi.error('加载 AI 配置失败');
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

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
        {activeTab === 'ai' ? (
          <>
            {/* 标题 */}
            <div style={{ marginBottom: 20 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>AI 模型配置</h2>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                管理 AI 提供商、API 密钥和模型参数。配置后即时生效，无需重启。
              </p>
            </div>

            {/* Provider 卡片列表 */}
            {loading ? (
              <div style={{ textAlign: 'center', padding: 40 }}>
                <Spin />
              </div>
            ) : providers.length === 0 ? (
              <Empty description="暂无 AI 提供商配置">
                <button
                  onClick={() => setAddModalOpen(true)}
                  style={{
                    background: 'var(--color-primary)', color: '#fff',
                    border: 'none', borderRadius: 8, padding: '8px 16px',
                    cursor: 'pointer', fontSize: 13,
                  }}
                >
                  + 添加第一个 AI 模型
                </button>
              </Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {providers.map((provider) => (
                  <ProviderCard
                    key={provider.id}
                    provider={provider}
                    onUpdated={fetchProviders}
                    onDeleted={fetchProviders}
                  />
                ))}

                {/* 添加新 Provider 按钮 */}
                <div
                  onClick={() => setAddModalOpen(true)}
                  style={{
                    border: '2px dashed var(--color-border)', borderRadius: 10,
                    padding: '20px 16px', textAlign: 'center', cursor: 'pointer',
                    color: 'var(--color-text-muted)', fontSize: 13,
                    transition: 'all 0.15s',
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
                  <PlusOutlined style={{ fontSize: 18, marginBottom: 4 }} />
                  <div>添加新的 AI 模型提供商</div>
                </div>
              </div>
            )}
          </>
        ) : (
          /* 其他设置项（占位） */
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>
              {SETTINGS_TABS.find((t) => t.key === activeTab)?.label?.[0] || '⚙️'}
            </div>
            <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 8 }}>
              {SETTINGS_TABS.find((t) => t.key === activeTab)?.label}
            </div>
            <div style={{ fontSize: 13 }}>此功能正在开发中，敬请期待</div>
          </div>
        )}
      </div>

      {/* 添加 Provider 向导 */}
      <AddProviderModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={fetchProviders}
      />
    </div>
  );
}
