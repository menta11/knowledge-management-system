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
}

// Tiptap 内容样式通过全局 CSS 注入
const EDITOR_STYLES = `
.tiptap {
  outline: none;
  min-height: 300px;
}
.tiptap h1 { font-size: 22px; font-weight: 700; margin: 24px 0 12px; color: #111827; }
.tiptap h2 { font-size: 18px; font-weight: 600; margin: 20px 0 10px; color: #1f2937; }
.tiptap h3 { font-size: 15px; font-weight: 600; margin: 16px 0 8px; color: #374151; }
.tiptap p { margin-bottom: 12px; color: #4b5563; }
.tiptap ul, .tiptap ol { margin-bottom: 12px; padding-left: 24px; }
.tiptap li { margin-bottom: 4px; color: #4b5563; }
.tiptap code { background: #f3f4f6; padding: 2px 6px; border-radius: 4px; font-size: 13px; color: #ef4444; }
.tiptap pre { background: #1e293b; color: #e2e8f0; padding: 16px; border-radius: 8px; margin-bottom: 16px; font-size: 13px; overflow-x: auto; }
.tiptap pre code { background: none; color: inherit; padding: 0; }
.tiptap blockquote { border-left: 3px solid #3b82f6; padding-left: 16px; margin: 12px 0; color: #6b7280; font-style: italic; }
.tiptap hr { border: none; border-top: 1px solid #e5e7eb; margin: 16px 0; }
.tiptap a { color: #3b82f6; text-decoration: underline; }
.tiptap img { max-width: 100%; border-radius: 8px; }
.tiptap table { border-collapse: collapse; width: 100%; }
.tiptap td, .tiptap th { border: 1px solid #e5e7eb; padding: 8px; }
.tiptap th { background: #f3f4f6; font-weight: 600; }
.tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; color: #d1d5db; pointer-events: none; height: 0; }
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

export default function TiptapEditor({ content, onUpdate }: TiptapEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: '开始输入内容...',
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
    onUpdate: ({ editor }) => {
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
      <EditorToolbar editor={editor} />
      <div style={{ flex: 1, padding: '24px 48px', overflowY: 'auto', lineHeight: 1.8 }}>
        <EditorContent editor={editor} />
      </div>
    </>
  );
}
