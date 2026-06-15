import { Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';

interface TopBarProps {
  title?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearch?: (value: string) => void;
  actions?: ReactNode;
}

export default function TopBar({ title, searchPlaceholder, searchValue, onSearch, actions }: TopBarProps) {
  return (
    <div style={{
      height: 'var(--topbar-height)',
      padding: '0 24px',
      display: 'flex',
      alignItems: 'center',
      gap: 16,
      borderBottom: '1px solid var(--color-border)',
      background: 'var(--color-bg)',
      flexShrink: 0,
    }}>
      {title && (
        <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text-primary)', whiteSpace: 'nowrap' }}>
          {title}
        </span>
      )}
      {onSearch && (
        <Input
          prefix={<SearchOutlined style={{ color: 'var(--color-text-muted)' }} />}
          placeholder={searchPlaceholder || '搜索...'}
          value={searchValue}
          onChange={(e) => onSearch(e.target.value)}
          allowClear
          style={{ maxWidth: 480, background: 'var(--color-bg-hover)', borderRadius: 8 }}
        />
      )}
      <div style={{ flex: 1 }} />
      {actions && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{actions}</div>}
    </div>
  );
}
