import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Empty } from 'antd';
import { collaborationApi } from '../api/collaboration';
import TopBar from '../components/TopBar';
import DocCard from '../components/DocCard';
import type { Document } from '../types';

export default function Shared() {
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchShared = useCallback(async () => {
    setLoading(true);
    try {
      const res = await collaborationApi.sharedWithMe({ page: 1, page_size: 50 });
      setDocuments(res.items);
      setTotal(res.total);
    } catch {
      messageApi.error('加载分享文档失败');
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    fetchShared();
  }, [fetchShared]);

  return (
    <>
      <TopBar title="分享给我的" />
      <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
        <div style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>分享给我的</h2>
          <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            他人分享给你的文档 · 共 {total} 篇
          </p>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
            加载中...
          </div>
        ) : documents.length === 0 ? (
          <Empty
            description="暂无分享文档"
            style={{ padding: 60 }}
          >
            <a onClick={() => navigate('/documents')}>前往知识库浏览文档</a>
          </Empty>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {documents.map((doc) => (
              <div key={doc.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <DocCard
                    document={doc}
                    viewMode="list"
                    onClick={(id) => navigate(`/documents/${id}`)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
