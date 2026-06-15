interface PlaceholderPanelProps {
  tabKey: string;
}

const TAB_META: Record<string, { emoji: string; label: string }> = {
  data: { emoji: '💾', label: '💾 数据管理' },
  notifications: { emoji: '🔔', label: '🔔 通知设置' },
};

export default function PlaceholderPanel({ tabKey }: PlaceholderPanelProps) {
  const meta = TAB_META[tabKey] || { emoji: '⚙️', label: '设置' };

  return (
    <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>{meta.emoji}</div>
      <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 8 }}>{meta.label}</div>
      <div style={{ fontSize: 13 }}>此功能正在开发中，敬请期待</div>
    </div>
  );
}
