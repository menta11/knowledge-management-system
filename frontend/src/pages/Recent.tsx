import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Empty } from 'antd';
import { searchApi } from '../api/search';
import TopBar from '../components/TopBar';
import DocCard from '../components/DocCard';
import type { Document } from '../types';

export default function Recent() {
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRecent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchApi.recent({ page: 1, page_size: 30 });
      setDocuments(data);
    } catch {
      messageApi.error('加载最近访问失败');
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    fetchRecent();
  }, [fetchRecent]);

  return (
    <>
      <TopBar title="最近访问" />
      <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
        <div style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>🕐 最近访问</h2>
          <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            你最近浏览过的文档
          </p>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
            加载中...
          </div>
        ) : documents.length === 0 ? (
          <Empty
            description="暂无最近访问的文档"
            style={{ padding: 60 }}
          >
            <a onClick={() => navigate('/documents')}>前往知识库浏览文档</a>
          </Empty>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {documents.map((doc) => (
              <DocCard
                key={doc.id}
                document={doc}
                viewMode="list"
                onClick={(id) => navigate(`/documents/${id}`)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
