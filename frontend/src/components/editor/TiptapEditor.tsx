import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Link } from '@tiptap/extension-link';
import { Image } from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import { TaskList } from '@tiptap/extension-task-list';
import { TaskItem } from '@tiptap/extension-task-item';
import { useEffect } from 'react';
import EditorToolbar from './EditorToolbar';

interface TiptapEditorProps {
  content: string;
  onUpdate?: (html: string) => void;
  readOnly?: boolean;
}

// Tiptap 内容样式通过全局 CSS 注入
const EDITOR_STYLES = `
.tiptap {
  outline: none;
  min-height: 300px;
}
.tiptap h1 { font-size: 22px; font-weight: 700; margin: 24px 0 12px; color: var(--color-text-primary); }
.tiptap h2 { font-size: 18px; font-weight: 600; margin: 20px 0 10px; color: var(--color-text-primary); }
.tiptap h3 { font-size: 15px; font-weight: 600; margin: 16px 0 8px; color: var(--color-text-primary); }
.tiptap p { margin-bottom: 12px; color: var(--color-text-secondary); }
.tiptap ul, .tiptap ol { margin-bottom: 12px; padding-left: 24px; }
.tiptap li { margin-bottom: 4px; color: var(--color-text-secondary); }
.tiptap code { background: var(--color-bg-hover); padding: 2px 6px; border-radius: 4px; font-size: 13px; color: #ef4444; }
.tiptap pre { background: #1e293b; color: #e2e8f0; padding: 16px; border-radius: 8px; margin-bottom: 16px; font-size: 13px; overflow-x: auto; }
.tiptap pre code { background: none; color: inherit; padding: 0; }
.tiptap blockquote { border-left: 3px solid var(--color-primary); padding-left: 16px; margin: 12px 0; color: var(--color-text-muted); font-style: italic; }
.tiptap hr { border: none; border-top: 1px solid var(--color-border); margin: 16px 0; }
.tiptap a { color: var(--color-primary); text-decoration: underline; }
.tiptap img { max-width: 100%; border-radius: 8px; }
.tiptap table { border-collapse: collapse; width: 100%; }
.tiptap td, .tiptap th { border: 1px solid var(--color-border); padding: 8px; }
.tiptap th { background: var(--color-bg-hover); font-weight: 600; }
.tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; color: var(--color-text-muted); pointer-events: none; height: 0; }
.tiptap ul[data-type="taskList"] { list-style: none; padding: 0; }
.tiptap ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 8px; }
`;

// 注入样式（只执行一次）
if (typeof document !== 'undefined' && !document.getElementById('tiptap-styles')) {
  const style = document.createElement('style');
  style.id = 'tiptap-styles';
  style.textContent = EDITOR_STYLES;
  document.head.appendChild(style);
}

export default function TiptapEditor({ content, onUpdate, readOnly }: TiptapEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: readOnly ? '' : '开始输入内容...',
      }),
      Link.configure({
        openOnClick: false,
      }),
      Image,
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content,
    editable: !readOnly,
    onUpdate: readOnly ? undefined : ({ editor }) => {
      onUpdate?.(editor.getHTML());
    },
    editorProps: {
      attributes: {
        style: 'outline: none; min-height: 300px;',
      },
    },
  });

  // 外部 content 变化时同步（如切换文档）
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  return (
    <>
      {!readOnly && <EditorToolbar editor={editor} />}
      <div style={{ flex: 1, padding: '24px 48px', overflowY: 'auto', lineHeight: 1.8 }}>
        <EditorContent editor={editor} />
      </div>
    </>
  );
}
