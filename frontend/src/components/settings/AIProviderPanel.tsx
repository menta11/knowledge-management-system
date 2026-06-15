import { useEffect, useState, useCallback } from 'react';
import { App, Empty, Spin } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { settingsApi } from '../../api/settings';
import type { ProviderResponse } from '../../types';
import ProviderCard from './ProviderCard';
import AddProviderModal from './AddProviderModal';

function SectionHeader({ title, desc }: { title: string; desc: string }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>{title}</h3>
      <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 0 }}>{desc}</p>
    </div>
  );
}

export default function AIProviderPanel() {
  const { message: messageApi } = App.useApp();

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

  const AddButton = () => (
    <div
      onClick={() => setAddModalOpen(true)}
      style={{
        border: '2px dashed var(--color-border)',
        borderRadius: 10,
        padding: '16px',
        textAlign: 'center',
        cursor: 'pointer',
        color: 'var(--color-text-muted)',
        fontSize: 13,
        transition: 'all 0.15s',
        marginTop: 8,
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
      <PlusOutlined style={{ fontSize: 16, marginBottom: 2 }} />
      <div>添加新的 AI 模型提供商</div>
    </div>
  );

  return (
    <>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>AI 模型配置</h2>
        <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
          管理 AI 提供商，分别配置 Chat 和 Embedding 模型。配置后即时生效，无需重启。
        </p>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin />
        </div>
      ) : providers.length === 0 ? (
        <Empty description="暂无 AI 提供商配置">
          <AddButton />
        </Empty>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {/* ── Chat 模型配置 ── */}
          <section>
            <SectionHeader
              title="Chat 模型配置"
              desc="用于 AI 对话、文档总结、标签生成等。同时只能启用一个。"
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {providers.map((provider) => (
                <ProviderCard
                  key={`chat-${provider.id}`}
                  provider={provider}
                  mode="chat"
                  onUpdated={fetchProviders}
                  onDeleted={fetchProviders}
                />
              ))}
            </div>
            <AddButton />
          </section>

          {/* ── Embedding 模型配置 ── */}
          <section>
            <SectionHeader
              title="Embedding 模型配置"
              desc="用于语义搜索和知识图谱向量化。同时只能启用一个。"
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {providers.map((provider) => (
                <ProviderCard
                  key={`emb-${provider.id}`}
                  provider={provider}
                  mode="embedding"
                  onUpdated={fetchProviders}
                  onDeleted={fetchProviders}
                />
              ))}
            </div>
            <AddButton />
          </section>
        </div>
      )}

      <AddProviderModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={fetchProviders}
      />
    </>
  );
}
