import { useState } from 'react';
import { Modal, Upload, App } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd';
import { documentsApi } from '../api/documents';
import { useDocumentStore } from '../store/documentStore';

const { Dragger } = Upload;

interface FileStatus {
  name: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  error?: string;
  tagMessage?: string;
}

interface ImportDocumentsModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ImportDocumentsModal({ open, onClose }: ImportDocumentsModalProps) {
  const { message: messageApi } = App.useApp();
  const fetchDocuments = useDocumentStore((s) => s.fetchDocuments);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [fileStatuses, setFileStatuses] = useState<FileStatus[]>([]);
  const [importing, setImporting] = useState(false);

  const handleStart = async () => {
    if (fileList.length === 0) return;
    setImporting(true);

    const statuses: FileStatus[] = fileList.map((f) => ({
      name: f.name,
      status: 'pending' as const,
    }));
    setFileStatuses([...statuses]);

    let successCount = 0;
    let taggedCount = 0;
    let failCount = 0;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i].originFileObj as File;
      if (!file) continue;

      statuses[i].status = 'processing';
      setFileStatuses([...statuses]);

      try {
        const result = await documentsApi.import(file);
        statuses[i].status = 'done';
        successCount++;
        if (result.tag_status === 'generated') {
          taggedCount++;
        } else if (result.message) {
          statuses[i].tagMessage = result.message;
        }
      } catch (err: unknown) {
        statuses[i].status = 'failed';
        const detail =
          err && typeof err === 'object' && 'response' in err
            ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
            : null;
        statuses[i].error = (typeof detail === 'string' && detail) || '导入失败';
        failCount++;
      }
      setFileStatuses([...statuses]);
    }

    setImporting(false);
    await fetchDocuments();

    const parts: string[] = [`成功导入 ${successCount} 篇`];
    if (taggedCount > 0) parts.push(`${taggedCount} 篇已自动打标签`);
    if (taggedCount < successCount) {
      const skipMsgs = [...new Set(statuses.filter(s => s.tagMessage).map(s => s.tagMessage))];
      if (skipMsgs.length === 1) {
        parts.push(skipMsgs[0]);
      } else {
        parts.push(`${successCount - taggedCount} 篇未自动打标签`);
      }
    }
    if (failCount > 0) parts.push(`${failCount} 篇失败`);
    messageApi.success(parts.join('；'), 5);

    if (failCount === 0) {
      onClose();
    }
  };

  const handleClose = () => {
    setFileList([]);
    setFileStatuses([]);
    setImporting(false);
    onClose();
  };

  return (
    <Modal
      title="导入文档"
      open={open}
      onCancel={handleClose}
      footer={[
        <button
          key="cancel"
          onClick={handleClose}
          style={{
            padding: '5px 16px', borderRadius: 8, border: '1px solid #d9d9d9',
            background: '#fff', cursor: 'pointer',
          }}
        >
          取消
        </button>,
        <button
          key="start"
          onClick={handleStart}
          disabled={importing || fileList.length === 0}
          style={{
            padding: '5px 16px', borderRadius: 8, border: 'none',
            background: (importing || fileList.length === 0) ? '#a0c4ff' : '#3b82f6',
            color: '#fff', cursor: (importing || fileList.length === 0) ? 'not-allowed' : 'pointer',
          }}
        >
          {importing ? '导入中…' : '开始导入'}
        </button>,
      ]}
      destroyOnClose
    >
      <Dragger
        multiple
        fileList={fileList}
        beforeUpload={() => false}
        onChange={({ fileList: newList }) => setFileList([...newList])}
        onRemove={(file) => {
          setFileList((prev) => prev.filter((f) => f.uid !== file.uid));
        }}
        accept=".md,.markdown,.txt,.docx,.pdf,.xlsx,.pptx,.htm,.html"
        disabled={importing}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p style={{ color: '#6b7280', fontSize: 14 }}>点击或拖拽文件到此处</p>
        <p style={{ color: '#9ca3af', fontSize: 12 }}>
          支持 .md .txt .docx .pdf .xlsx .pptx .html（单文件 ≤ 20MB）
        </p>
      </Dragger>

      {fileStatuses.length > 0 && (
        <div style={{ marginTop: 16 }}>
          {fileStatuses.map((fs, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '6px 0', fontSize: 13,
              color: fs.status === 'failed' ? '#ef4444' : fs.status === 'done' ? '#059669' : '#6b7280',
            }}>
              <span>
                {fs.status === 'processing' ? '⏳' : fs.status === 'done' ? '✅' : fs.status === 'failed' ? '❌' : '○'}
              </span>
              <span style={{ flex: 1 }}>
                {fs.name}
                {fs.tagMessage && (
                  <span style={{ fontSize: 11, color: '#6b7280', marginLeft: 8 }}>
                    {fs.tagMessage}
                  </span>
                )}
              </span>
              {fs.error && <span style={{ fontSize: 12 }}>{fs.error}</span>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
