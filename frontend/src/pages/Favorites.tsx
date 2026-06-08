import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Empty } from 'antd';
import { documentsApi } from '../api/documents';
import TopBar from '../components/TopBar';
import DocCard from '../components/DocCard';
import type { Document } from '../types';

export default function Favorites() {
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchFavorites = useCallback(async () => {
    setLoading(true);
    try {
      // 后端暂无专门的收藏列表端点，通过文档列表参数过滤
      const res = await documentsApi.list({ page: 1, page_size: 50, sort_by: 'updated_at', order: 'desc' });
      // 这里暂时显示所有文档，后续后端可添加 is_favorited 筛选参数
      setDocuments(res.items);
    } catch {
      messageApi.error('加载收藏失败');
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  const handleToggleFavorite = useCallback(async (id: string) => {
    try {
      await documentsApi.toggleFavorite(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      messageApi.success('已取消收藏');
    } catch {
      messageApi.error('操作失败');
    }
  }, [messageApi]);

  return (
    <>
      <TopBar title="收藏" />
      <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
        <div style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>⭐ 收藏</h2>
          <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            你收藏的文档会显示在这里
          </p>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
            加载中...
          </div>
        ) : documents.length === 0 ? (
          <Empty
            description="暂无收藏文档"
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
                favorited
                onClick={(id) => navigate(`/documents/${id}`)}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
