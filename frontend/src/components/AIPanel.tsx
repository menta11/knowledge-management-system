import { useState } from 'react';
import { Input } from 'antd';
import { SendOutlined, BulbOutlined } from '@ant-design/icons';

const QUICK_PROMPTS = [
  { icon: '⭐', text: '总结这篇文档的核心要点' },
  { icon: '⭐', text: '为这篇文档生成标签建议' },
  { icon: '⭐', text: '对比两篇文档的观点差异' },
];

interface AIPanelProps {
  onQuickPrompt?: (text: string) => void;
}

export default function AIPanel({ onQuickPrompt }: AIPanelProps) {
  const [inputValue, setInputValue] = useState('');

  return (
    <div style={{
      width: 'var(--ai-panel-width)',
      borderLeft: '1px solid var(--color-border)',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--color-bg-panel)',
      flexShrink: 0,
    }}>
      {/* 头部 */}
      <div style={{ padding: '16px', borderBottom: '1px solid var(--color-border)' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>
          🤖 AI 助手
        </div>
        <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
          在线 · 随时为你服务
        </div>
      </div>

      {/* 快捷提示 */}
      <div style={{ padding: '12px 16px' }}>
        <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 8 }}>
          快捷提示
        </div>
        {QUICK_PROMPTS.map((prompt, i) => (
          <div
            key={i}
            onClick={() => onQuickPrompt?.(prompt.text)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 0', fontSize: 12, color: 'var(--color-primary)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--color-primary-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--color-primary)'; }}
          >
            <BulbOutlined style={{ fontSize: 11 }} />
            {prompt.text}
          </div>
        ))}
      </div>

      {/* 对话区 */}
      <div style={{ flex: 1, padding: '12px 16px', overflowY: 'auto' }}>
        <div style={{
          background: '#eff6ff', borderRadius: 10, padding: '10px 12px',
          fontSize: 12, lineHeight: 1.6, color: '#374151',
        }}>
          你好！我是你的 AI 知识助手。你可以向我提问关于知识库中的内容，或者使用上方的快捷提示。
          <br /><br />
          目前 AI 服务尚未连接真实模型，回复为占位内容。请前往设置页面配置 AI 提供商。
        </div>
      </div>

      {/* 输入区 */}
      <div style={{
        padding: '12px 16px', borderTop: '1px solid var(--color-border)',
        display: 'flex', gap: 8,
      }}>
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="询问 AI 关于知识库的内容..."
          style={{ fontSize: 12, borderRadius: 8 }}
          onPressEnter={() => {
            if (inputValue.trim()) {
              onQuickPrompt?.(inputValue.trim());
              setInputValue('');
            }
          }}
        />
        <button
          onClick={() => {
            if (inputValue.trim()) {
              onQuickPrompt?.(inputValue.trim());
              setInputValue('');
            }
          }}
          style={{
            width: 36, height: 36, background: 'var(--color-primary)',
            color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, flexShrink: 0,
          }}
        >
          <SendOutlined />
        </button>
      </div>
    </div>
  );
}
