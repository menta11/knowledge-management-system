import { Editor } from '@tiptap/react';
import {
  UndoOutlined, RedoOutlined,
  BoldOutlined, ItalicOutlined, StrikethroughOutlined,
  OrderedListOutlined, UnorderedListOutlined,
  LinkOutlined, PictureOutlined, TableOutlined,
} from '@ant-design/icons';

interface EditorToolbarProps {
  editor: Editor | null;
}

interface ToolButtonProps {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
}

function ToolBtn({ onClick, active, title, children }: ToolButtonProps) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 32, height: 32, display: 'flex', alignItems: 'center',
        justifyContent: 'center', borderRadius: 6, cursor: 'pointer',
        border: 'none', background: active ? 'var(--color-bg-hover)' : 'none',
        color: active ? 'var(--color-primary)' : 'var(--color-text-secondary)',
        fontSize: 14, transition: 'all 0.15s',
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = 'var(--color-bg-hover)';
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = 'none';
      }}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <div style={{ width: 1, height: 20, background: 'var(--color-border)', margin: '0 6px' }} />;
}

export default function EditorToolbar({ editor }: EditorToolbarProps) {
  if (!editor) return null;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 2,
      padding: '8px 48px', borderBottom: '1px solid var(--color-border)', flexShrink: 0,
    }}>
      {/* 撤销/重做 */}
      <ToolBtn onClick={() => editor.chain().focus().undo().run()} title="撤销">
        <UndoOutlined />
      </ToolBtn>
      <ToolBtn onClick={() => editor.chain().focus().redo().run()} title="重做">
        <RedoOutlined />
      </ToolBtn>

      <Divider />

      {/* 标题 */}
      <ToolBtn
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        active={editor.isActive('heading', { level: 1 })}
        title="标题 1"
      >
        <span style={{ fontWeight: 700, fontSize: 13 }}>H1</span>
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        active={editor.isActive('heading', { level: 2 })}
        title="标题 2"
      >
        <span style={{ fontWeight: 600, fontSize: 12 }}>H2</span>
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        active={editor.isActive('heading', { level: 3 })}
        title="标题 3"
      >
        <span style={{ fontWeight: 600, fontSize: 11 }}>H3</span>
      </ToolBtn>

      <Divider />

      {/* 格式 */}
      <ToolBtn
        onClick={() => editor.chain().focus().toggleBold().run()}
        active={editor.isActive('bold')}
        title="粗体"
      >
        <BoldOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleItalic().run()}
        active={editor.isActive('italic')}
        title="斜体"
      >
        <ItalicOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleStrike().run()}
        active={editor.isActive('strike')}
        title="删除线"
      >
        <StrikethroughOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleCode().run()}
        active={editor.isActive('code')}
        title="行内代码"
      >
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>&lt;/&gt;</span>
      </ToolBtn>

      <Divider />

      {/* 列表/引用 */}
      <ToolBtn
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        active={editor.isActive('bulletList')}
        title="无序列表"
      >
        <UnorderedListOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        active={editor.isActive('orderedList')}
        title="有序列表"
      >
        <OrderedListOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        active={editor.isActive('blockquote')}
        title="引用"
      >
        <span style={{ fontSize: 16 }}>❝</span>
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title="分割线"
      >
        <span style={{ fontSize: 14 }}>—</span>
      </ToolBtn>

      <Divider />

      {/* 插入 */}
      <ToolBtn
        onClick={() => {
          const url = window.prompt('输入链接地址:');
          if (url) editor.chain().focus().setLink({ href: url }).run();
        }}
        active={editor.isActive('link')}
        title="插入链接"
      >
        <LinkOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => {
          const url = window.prompt('输入图片地址:');
          if (url) editor.chain().focus().setImage({ src: url }).run();
        }}
        title="插入图片"
      >
        <PictureOutlined />
      </ToolBtn>
      <ToolBtn
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        title="插入表格"
      >
        <TableOutlined />
      </ToolBtn>
    </div>
  );
}
