import { useState } from 'react';
import { Modal, Input, InputNumber, Button, App, Steps } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { settingsApi } from '../../api/settings';
import type { ProviderCreate, TestConnectionResult } from '../../types';

const PROVIDER_TYPES = [
  { value: 'openai', label: 'OpenAI', desc: 'GPT-5.5 / o3 / o4-mini', icon: '🟢' },
  { value: 'anthropic', label: 'Anthropic', desc: 'Claude Sonnet 6 / Opus / Haiku', icon: '🟣' },
  { value: 'google', label: 'Google', desc: 'Gemini 3.5 Flash / Pro', icon: '🔵' },
  { value: 'deepseek', label: 'DeepSeek', desc: 'V4 / R2', icon: '🟠' },
  { value: 'ollama', label: 'Ollama', desc: '本地模型服务', icon: '🦙' },
  { value: 'openai_compatible', label: 'OpenAI 兼容', desc: 'Azure / Moonshot / 其他', icon: '🔗' },
];

interface AddProviderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export default function AddProviderModal({ open, onClose, onCreated }: AddProviderModalProps) {
  const { message: messageApi } = App.useApp();
  const [step, setStep] = useState(0);
  const [providerType, setProviderType] = useState('');
  const [creating, setCreating] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [createdProviderId, setCreatedProviderId] = useState<string | null>(null);

  // 表单状态
  const [form, setForm] = useState({
    name: '',
    api_key: '',
    base_url: '',
    default_model: '',
    default_embedding_model: '',
    temperature: 0.7,
    max_tokens: 16384,
  });

  const handleReset = () => {
    setStep(0);
    setProviderType('');
    setForm({ name: '', api_key: '', base_url: '', default_model: '', default_embedding_model: '', temperature: 0.7, max_tokens: 16384 });
    setTestResult(null);
    setCreatedProviderId(null);
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  // Step 2: 创建 Provider
  const handleCreate = async () => {
    if (!providerType || !form.name) {
      messageApi.warning('请填写必填字段');
      return;
    }

    setCreating(true);
    try {
      const data: ProviderCreate = {
        name: form.name,
        provider_type: providerType,
        api_key: form.api_key || undefined,
        base_url: form.base_url || undefined,
        default_model: form.default_model || undefined,
        default_embedding_model: form.default_embedding_model || undefined,
        temperature: form.temperature,
        max_tokens: form.max_tokens,
      };
      const provider = await settingsApi.createProvider(data);
      setCreatedProviderId(provider.id);
      setStep(2);
    } catch {
      messageApi.error('创建失败');
    } finally {
      setCreating(false);
    }
  };

  // Step 2 → Step 3: 测试连接
  const handleTest = async () => {
    if (!createdProviderId) return;
    setTesting(true);
    try {
      const result = await settingsApi.testConnection(createdProviderId);
      setTestResult(result);
    } catch {
      setTestResult({ success: false, message: '测试失败', latency_ms: null, models_count: null });
    } finally {
      setTesting(false);
    }
  };

  // 各步骤的默认 Base URL
  const getDefaultUrl = (type: string) => {
    switch (type) {
      case 'openai': return 'https://api.openai.com/v1';
      case 'anthropic': return 'https://api.anthropic.com';
      case 'google': return 'https://generativelanguage.googleapis.com';
      case 'deepseek': return 'https://api.deepseek.com/v1';
      case 'ollama': return 'http://localhost:11434';
      default: return '';
    }
  };

  return (
    <Modal
      title="添加 AI 模型提供商"
      open={open}
      onCancel={handleClose}
      footer={null}
      width={600}
      destroyOnClose
    >
      {/* 步骤指示器 */}
      <Steps
        size="small"
        current={step}
        style={{ marginBottom: 24, marginTop: 8 }}
        items={[
          { title: '选择类型' },
          { title: '填写配置' },
          { title: '测试连接' },
          { title: '完成' },
        ]}
      />

      {/* Step 1: 选择类型 */}
      {step === 0 && (
        <div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
            gap: 10,
          }}>
            {PROVIDER_TYPES.map((pt) => (
              <div
                key={pt.value}
                onClick={() => {
                  setProviderType(pt.value);
                  setForm((prev) => ({
                    ...prev,
                    name: prev.name || pt.label,
                    base_url: prev.base_url || getDefaultUrl(pt.value),
                  }));
                }}
                style={{
                  padding: 14, borderRadius: 10, cursor: 'pointer',
                  border: providerType === pt.value
                    ? '2px solid var(--color-primary)'
                    : '1px solid var(--color-border)',
                  background: providerType === pt.value ? '#eff6ff' : '#fff',
                  transition: 'all 0.15s',
                }}
              >
                <div style={{ fontSize: 24, marginBottom: 4 }}>{pt.icon}</div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2 }}>{pt.label}</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{pt.desc}</div>
              </div>
            ))}
          </div>
          {providerType === 'openai_compatible' && (
            <div style={{
              background: '#eff6ff', borderRadius: 8, padding: '8px 12px',
              fontSize: 12, color: '#2563eb', marginTop: 12,
            }}>
              💡 OpenAI 兼容模式支持任何兼容 OpenAI API 格式的服务（Azure OpenAI、Moonshot、智谱、硅基流动等）
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
            <Button onClick={handleClose}>取消</Button>
            <Button
              type="primary"
              disabled={!providerType}
              onClick={() => setStep(1)}
            >
              下一步
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: 填写配置 */}
      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>提供商名称 *</label>
            <Input
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="例如：OpenAI / 硅基流动"
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>API Key</label>
            <Input.Password
              value={form.api_key}
              onChange={(e) => setForm((prev) => ({ ...prev, api_key: e.target.value }))}
              placeholder="sk-..."
            />
            <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>
              API Key 将加密存储，不会以明文形式保存
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>Base URL</label>
            <Input
              value={form.base_url}
              onChange={(e) => setForm((prev) => ({ ...prev, base_url: e.target.value }))}
              placeholder="https://api.openai.com/v1"
            />
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>Chat 模型</label>
              <Input
                value={form.default_model}
                onChange={(e) => setForm((prev) => ({ ...prev, default_model: e.target.value }))}
                placeholder="gpt-5.5"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>Embedding 模型</label>
              <Input
                value={form.default_embedding_model}
                onChange={(e) => setForm((prev) => ({ ...prev, default_embedding_model: e.target.value }))}
                placeholder="text-embedding-3-small"
              />
            </div>
            <div style={{ width: 120 }}>
              <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>Temperature</label>
              <InputNumber
                min={0} max={2} step={0.1}
                value={form.temperature}
                onChange={(v) => setForm((prev) => ({ ...prev, temperature: v ?? 0.7 }))}
                style={{ width: '100%' }}
              />
            </div>
            <div style={{ width: 120 }}>
              <label style={{ fontSize: 12, fontWeight: 500, marginBottom: 4, display: 'block' }}>Max Tokens</label>
              <InputNumber
                min={1} max={1000000} step={256}
                value={form.max_tokens}
                onChange={(v) => setForm((prev) => ({ ...prev, max_tokens: v ?? 4096 }))}
                style={{ width: '100%' }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <Button onClick={() => setStep(0)}>上一步</Button>
            <Button
              type="primary"
              onClick={handleCreate}
              loading={creating}
              disabled={!form.name}
            >
              测试连接
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: 测试连接 */}
      {step === 2 && (
        <div>
          {!testResult ? (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <Button
                type="primary"
                onClick={handleTest}
                loading={testing}
                icon={!testing && <ThunderboltOutlined />}
                style={{ borderRadius: 8, marginBottom: 12 }}
              >
                {testing ? '正在测试连接...' : '开始测试连接'}
              </Button>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                将验证 API Key 有效性并获取可用模型列表
              </div>
            </div>
          ) : (
            <div>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                marginBottom: 12, fontSize: 14,
                color: testResult.success ? 'var(--color-success)' : 'var(--color-danger)',
              }}>
                {testResult.success ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                <span style={{ fontWeight: 600 }}>
                  {testResult.success ? '连接成功！' : '连接失败'}
                </span>
              </div>
              <div style={{
                background: '#f8f9fa', borderRadius: 8, padding: 12,
                fontFamily: 'monospace', fontSize: 12, lineHeight: 1.8,
              }}>
                <div>{testResult.success ? '✅' : '❌'} {testResult.message}</div>
                {testResult.latency_ms && <div>⏱ 延迟: {testResult.latency_ms}ms</div>}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
            <Button onClick={() => setStep(1)}>上一步</Button>
            <Button
              type="primary"
              onClick={() => {
                setStep(3);
                onCreated();
              }}
            >
              确认添加
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: 完成 */}
      {step === 3 && (
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
          <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>模型添加成功！</div>
          <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 20 }}>
            {form.name} 已成功配置并可以开始使用
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
            <Button onClick={() => { handleReset(); setStep(0); }}>
              继续添加
            </Button>
            <Button type="primary" onClick={handleClose}>
              开始使用
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
