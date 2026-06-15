import { useState } from 'react';
import { Card, Switch, Input, InputNumber, Button, App, Popconfirm } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { settingsApi } from '../../api/settings';
import type { ProviderResponse, ProviderUpdate } from '../../types';

const PROVIDER_STYLES: Record<string, { icon: string; color: string; bg: string }> = {
  openai: { icon: '🟢', color: '#059669', bg: '#dcfce7' },
  anthropic: { icon: '🟣', color: '#7c3aed', bg: '#ede9fe' },
  google: { icon: '🔵', color: '#2563eb', bg: '#dbeafe' },
  deepseek: { icon: '🟠', color: '#ea580c', bg: '#ffedd5' },
  ollama: { icon: '🦙', color: '#0891b2', bg: '#e0f2fe' },
  openai_compatible: { icon: '🔗', color: '#6b7280', bg: '#f3f4f6' },
};

interface ProviderCardProps {
  provider: ProviderResponse;
  mode: 'chat' | 'embedding';
  onUpdated: () => void;
  onDeleted: () => void;
}

export default function ProviderCard({ provider, mode, onUpdated, onDeleted }: ProviderCardProps) {
  const { message: messageApi } = App.useApp();
  const [expanded, setExpanded] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const style = PROVIDER_STYLES[provider.provider_type] || PROVIDER_STYLES.openai_compatible;
  const isEnabled = mode === 'chat' ? provider.is_chat_enabled : provider.is_embedding_enabled;
  const isConnected = isEnabled && provider.api_key_masked;

  // 编辑状态
  const [form, setForm] = useState<ProviderUpdate>({
    api_key: '',
    base_url: provider.base_url || '',
    default_model: provider.default_model || '',
    default_embedding_model: provider.default_embedding_model || '',
    temperature: provider.temperature ?? undefined,
    max_tokens: provider.max_tokens ?? undefined,
  });

  const handleToggle = async (checked: boolean) => {
    try {
      const updateData = mode === 'chat'
        ? { is_chat_enabled: checked }
        : { is_embedding_enabled: checked };
      await settingsApi.updateProvider(provider.id, updateData);
      onUpdated();
      messageApi.success(checked ? '已启用' : '已禁用');
    } catch {
      messageApi.error('操作失败');
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const result = await settingsApi.testConnection(provider.id);
      if (result.success) {
        const modelsText = result.models_count != null
          ? `${result.models_count} 个模型可用`
          : '模型列表获取失败（不影响对话）';
        messageApi.success(`连接成功！延迟 ${result.latency_ms}ms，${modelsText}`);
      } else {
        messageApi.error(`连接失败：${result.message}`);
      }
    } catch {
      messageApi.error('测试连接失败');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updateData: ProviderUpdate = {};
      if (form.api_key) updateData.api_key = form.api_key;
      if (form.base_url) updateData.base_url = form.base_url;
      if (form.default_model) updateData.default_model = form.default_model;
      if (form.default_embedding_model) updateData.default_embedding_model = form.default_embedding_model;
      if (form.temperature !== undefined) updateData.temperature = form.temperature;
      if (form.max_tokens !== undefined) updateData.max_tokens = form.max_tokens;
      await settingsApi.updateProvider(provider.id, updateData);
      onUpdated();
      messageApi.success('配置已保存');
    } catch {
      messageApi.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      style={{
        borderRadius: 10,
        border: isConnected ? `1px solid ${style.color}` : '1px solid var(--color-border)',
      }}
      styles={{ body: { padding: 0 } }}
    >
      {/* 头部：图标 + 名称 + 状态 + 开关 */}
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '14px 16px', cursor: 'pointer',
        }}
        onClick={() => setExpanded(!expanded)}
      >
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: style.bg, display: 'flex',
          alignItems: 'center', justifyContent: 'center', fontSize: 18,
        }}>
          {style.icon}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{provider.name}</div>
          <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
            {provider.provider_type}
            {provider.default_model ? ` · Chat: ${provider.default_model}` : ''}
            {provider.default_embedding_model ? ` · Emb: ${provider.default_embedding_model}` : ''}
          </div>
        </div>
        <span style={{
          fontSize: 11, padding: '2px 8px', borderRadius: 10,
          background: isConnected ? '#dcfce7' : 'var(--color-bg-hover)',
          color: isConnected ? '#059669' : 'var(--color-text-muted)',
          display: 'flex', alignItems: 'center', gap: 4,
        }}>
          {isConnected ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
          {isConnected ? '已连接' : '未配置'}
        </span>
        <Switch
          size="small"
          checked={isEnabled}
          onChange={handleToggle}
          onClick={(_, e) => e.stopPropagation()}
        />
      </div>

      {/* 展开的配置表单 */}
      {expanded && (
        <div style={{
          padding: '0 16px 16px', borderTop: '1px solid var(--color-border)',
          display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 12,
        }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>
                API Key {provider.api_key_masked && `(${provider.api_key_masked})`}
              </label>
              <Input.Password
                size="small"
                placeholder="sk-..."
                value={form.api_key || ''}
                onChange={(e) => setForm((prev) => ({ ...prev, api_key: e.target.value }))}
                style={{ fontSize: 12 }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>
                Base URL
              </label>
              <Input
                size="small"
                value={form.base_url || ''}
                onChange={(e) => setForm((prev) => ({ ...prev, base_url: e.target.value }))}
                style={{ fontSize: 12 }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>
                Chat 模型
              </label>
              <Input
                size="small"
                value={form.default_model || ''}
                onChange={(e) => setForm((prev) => ({ ...prev, default_model: e.target.value }))}
                placeholder="gpt-4o"
                style={{ fontSize: 12 }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>
                Embedding 模型
              </label>
              <Input
                size="small"
                value={form.default_embedding_model || ''}
                onChange={(e) => setForm((prev) => ({ ...prev, default_embedding_model: e.target.value }))}
                placeholder="text-embedding-3-small"
                style={{ fontSize: 12 }}
              />
            </div>
            <div style={{ flex: 0.5 }}>
              <label style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>
                Temperature
              </label>
              <InputNumber
                size="small"
                min={0} max={2} step={0.1}
                value={form.temperature ?? 0.7}
                onChange={(v) => setForm((prev) => ({ ...prev, temperature: v ?? undefined }))}
                style={{ width: '100%', fontSize: 12 }}
              />
            </div>
            <div style={{ flex: 0.5 }}>
              <label style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>
                Max Tokens
              </label>
              <InputNumber
                size="small"
                min={1} max={128000} step={256}
                value={form.max_tokens ?? 4096}
                onChange={(v) => setForm((prev) => ({ ...prev, max_tokens: v ?? undefined }))}
                style={{ width: '100%', fontSize: 12 }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <Button
              size="small"
              icon={<ThunderboltOutlined />}
              onClick={handleTest}
              loading={testing}
              style={{ borderRadius: 6 }}
            >
              测试连接
            </Button>
            <Button size="small" onClick={() => setForm({
              api_key: '', base_url: provider.base_url || '',
              default_model: provider.default_model || '',
              default_embedding_model: provider.default_embedding_model || '',
              temperature: provider.temperature ?? undefined,
              max_tokens: provider.max_tokens ?? undefined,
            })} style={{ borderRadius: 6 }}>
              重置为默认
            </Button>
            <Button size="small" type="primary" onClick={handleSave} loading={saving} style={{ borderRadius: 6 }}>
              保存配置
            </Button>
            <div style={{ flex: 1 }} />
            <Popconfirm
              title="确认删除此提供商？"
              onConfirm={async () => {
                try {
                  await settingsApi.deleteProvider(provider.id);
                  onDeleted();
                  messageApi.success('已删除');
                } catch {
                  messageApi.error('删除失败');
                }
              }}
              okText="删除" okType="danger" cancelText="取消"
            >
              <Button size="small" danger style={{ borderRadius: 6 }}>删除</Button>
            </Popconfirm>
          </div>
        </div>
      )}
    </Card>
  );
}
