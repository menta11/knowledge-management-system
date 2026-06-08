import { Tag as AntTag } from 'antd';

// 预定义标签色彩映射
const TAG_COLORS: Record<string, { bg: string; text: string }> = {
  blue: { bg: '#dbeafe', text: '#2563eb' },
  green: { bg: '#d1fae5', text: '#059669' },
  orange: { bg: '#ffedd5', text: '#ea580c' },
  purple: { bg: '#ede9fe', text: '#7c3aed' },
  red: { bg: '#fee2e2', text: '#ef4444' },
  gray: { bg: '#f3f4f6', text: '#6b7280' },
};

interface TagPillProps {
  name: string;
  color?: string | null;
  closable?: boolean;
  onClose?: () => void;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export default function TagPill({ name, color, closable, onClose, onClick, style }: TagPillProps) {
  const colorKey = (color || 'gray').toLowerCase();
  const colors = TAG_COLORS[colorKey] || TAG_COLORS.gray;

  return (
    <AntTag
      closable={closable}
      onClose={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={onClick}
      style={{
        background: colors.bg,
        color: colors.text,
        border: 'none',
        borderRadius: 6,
        padding: '2px 10px',
        fontSize: 12,
        cursor: onClick ? 'pointer' : 'default',
        margin: 0,
        ...style,
      }}
    >
      {name}
    </AntTag>
  );
}
