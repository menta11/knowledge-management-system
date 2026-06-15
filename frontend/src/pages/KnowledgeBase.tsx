import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, Form, Input, Pagination, App, Avatar, Segmented } from 'antd';
import { PlusOutlined, AppstoreOutlined, UnorderedListOutlined, UploadOutlined } from '@ant-design/icons';
import { useDocumentStore } from '../store/documentStore';
import { useAuthStore } from '../store/authStore';
import { tagsApi } from '../api/tags';
import { searchApi } from '../api/search';
import TopBar from '../components/TopBar';
import DocCard from '../components/DocCard';
import AIPanel from '../components/AIPanel';
import ImportDocumentsModal from '../components/ImportDocumentsModal';
import type { Document, Tag } from '../types';

export default function KnowledgeBase() {
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();
  const user = useAuthStore((s) => s.user);

  const {
    documents, total, loading, filters, page, pageSize, viewMode,
    fetchDocuments, setFilters, setPage, setViewMode, createDocument, toggleFavorite,
  } = useDocumentStore();

  const [searchValue, setSearchValue] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [creating, setCreating] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<'fulltext' | 'semantic'>('fulltext');
  const [semanticResults, setSemanticResults] = useState<Document[]>([]);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [allTags, setAllTags] = useState<Tag[]>([]);

  useEffect(() => {
    fetchDocuments();
  }, []);

  // 搜索防抖（仅全文模式）
  useEffect(() => {
    if (searchMode === 'semantic') return;
    const timer = setTimeout(() => {
      if (searchValue !== (filters.search || '')) {
        setFilters({ search: searchValue || undefined });
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchValue, searchMode]);

  // 加载标签列表供筛选
  useEffect(() => {
    tagsApi.list().then(setAllTags).catch(() => setAllTags([]));
  }, []);

  const handleCreateDocument = useCallback(async () => {
    try {
      const values = await createForm.validateFields();
      setCreating(true);
      const doc = await createDocument({ title: values.title });
      setCreateModalOpen(false);
      createForm.resetFields();
      messageApi.success('文档创建成功');
      navigate(`/documents/${doc.id}`);
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      messageApi.error('创建失败');
    } finally {
      setCreating(false);
    }
  }, [createForm, createDocument, navigate, messageApi]);

  const handleSemanticSearch = useCallback(async (query: string) => {
    if (!query.trim()) {
      setSemanticResults([]);
      return;
    }
    setSemanticLoading(true);
    try {
      const results = await searchApi.semantic({ query, top_k: 20 });
      setSemanticResults(results);
    } catch {
      messageApi.error('语义搜索失败，请确认 AI Provider 已配置');
    } finally {
      setSemanticLoading(false);
    }
  }, [messageApi]);

  const getLastViewedText = () => {
    if (documents.length === 0) return '';
    const latest = documents.reduce((a, b) =>
      (a.viewed_at || '') > (b.viewed_at || '') ? a : b
    );
    if (!latest.viewed_at) return '';
    const diff = Date.now() - new Date(latest.viewed_at).getTime();
    const hours = Math.floor(diff / 3600000);
    if (hours < 1) return '刚刚';
    if (hours < 24) return `${hours} 小时前`;
    const days = Math.floor(hours / 24);
    return `${days} 天前`;
  };

  return (
    <>
      {/* 顶部栏 */}
      <TopBar
        title="Knowledge Base"
        searchPlaceholder="搜索知识、文档、标签..."
        searchValue={searchValue}
        onSearch={setSearchValue}
        actions={
          <>
            <Button
              icon={<UploadOutlined />}
              onClick={() => setImportModalOpen(true)}
              style={{ borderRadius: 8 }}
            >
              导入文档
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setCreateModalOpen(true)}
              style={{ borderRadius: 8 }}
            >
              新建文档
            </Button>
            <Avatar
              size={32}
              style={{ background: '#e0e7ff', color: '#4f46e5', fontWeight: 600, fontSize: 13 }}
            >
              {user?.username?.[0]?.toUpperCase() || 'U'}
            </Avatar>
          </>
        }
      />

      {/* 主内容区：文档列表 + AI 面板 */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* 文档列表区 */}
        <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
          {/* 标题 */}
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>
                {searchMode === 'semantic' && semanticResults.length > 0 ? '语义搜索结果' : '知识库'}
              </h2>
            <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
              {searchMode === 'semantic'
                ? `找到 ${semanticResults.length} 条相关文档`
                : `共 ${total} 篇文档`
              }
              {searchMode === 'fulltext' && getLastViewedText() && ` · 最近阅读于 ${getLastViewedText()}`}
            </p>
          </div>

          {/* 搜索模式切换 + 标签筛选芯片 + 视图切换 */}
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
            <Segmented
              size="small"
              value={searchMode}
              onChange={(val) => {
                setSearchMode(val as 'fulltext' | 'semantic');
                setSemanticResults([]);
              }}
              options={[
                { label: '关键词', value: 'fulltext' },
                { label: '语义', value: 'semantic' },
              ]}
              style={{ marginRight: 12 }}
            />
            {searchMode === 'semantic' && (
              <Button
                size="small"
                type="primary"
                loading={semanticLoading}
                onClick={() => handleSemanticSearch(searchValue)}
                style={{ borderRadius: 6, marginRight: 12 }}
              >
                搜索
              </Button>
            )}
            {searchMode === 'fulltext' && (
            <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                onClick={() => setFilters({ tag: undefined })}
                style={{
                  padding: '5px 14px', borderRadius: 20, fontSize: 12,
                  cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                  background: !filters.tag ? 'var(--color-primary)' : 'var(--color-bg-hover)',
                  color: !filters.tag ? '#fff' : 'var(--color-text-secondary)',
                }}
              >
                全部
              </button>
              {allTags.slice(0, 10).map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => setFilters({ tag: tag.name })}
                  style={{
                    padding: '5px 14px', borderRadius: 20, fontSize: 12,
                    cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                    background: filters.tag === tag.name ? 'var(--color-primary)' : 'var(--color-bg-hover)',
                    color: filters.tag === tag.name ? '#fff' : 'var(--color-text-secondary)',
                  }}
                >
                  {tag.name}
                  <span style={{ marginLeft: 4, opacity: 0.6, fontSize: 11 }}>{tag.usage_count}</span>
                </button>
              ))}
              {allTags.length > 10 && (
                <a href="/tags" style={{ fontSize: 12, lineHeight: '20px', padding: '5px 8px' }}>
                  …查看全部
                </a>
              )}
            </div>
            <div style={{
              display: 'flex', gap: 2, background: 'var(--color-bg-hover)',
              borderRadius: 6, padding: 2, marginLeft: 'auto',
            }}>
              <button
                onClick={() => setViewMode('list')}
                style={{
                  padding: '4px 8px', borderRadius: 4, fontSize: 12, cursor: 'pointer',
                  border: 'none', background: viewMode === 'list' ? 'var(--color-bg)' : 'none',
                  color: viewMode === 'list' ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
                  boxShadow: viewMode === 'list' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                }}
              >
                <UnorderedListOutlined /> 列表
              </button>
              <button
                onClick={() => setViewMode('grid')}
                style={{
                  padding: '4px 8px', borderRadius: 4, fontSize: 12, cursor: 'pointer',
                  border: 'none', background: viewMode === 'grid' ? 'var(--color-bg)' : 'none',
                  color: viewMode === 'grid' ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
                  boxShadow: viewMode === 'grid' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                }}
              >
                <AppstoreOutlined /> 网格
              </button>
            </div>
            </>
            )}
          </div>

          {/* 文档卡片列表 / 网格 */}
          {searchMode === 'semantic' ? (
            /* ── 语义搜索结果 ── */
            semanticLoading ? (
              <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
                AI 正在分析语义...
              </div>
            ) : semanticResults.length === 0 && searchValue.trim() ? (
              <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
                <div style={{ fontSize: 48, marginBottom: 16 }}>🔍</div>
                <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 8 }}>
                  未找到相关文档
                </div>
                <div style={{ fontSize: 13 }}>尝试换个关键词，或确保已有文档包含 embedding</div>
              </div>
            ) : semanticResults.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {semanticResults.map((doc) => (
                  <DocCard
                    key={doc.id}
                    document={doc}
                    viewMode="list"
                    favorited={doc.is_favorited}
                    onClick={(id) => navigate(`/documents/${id}`)}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
                输入关键词后点击「搜索」进行语义检索
              </div>
            )
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>
              加载中...
            </div>
          ) : documents.length === 0 ? (
            <div style={{
              textAlign: 'center', padding: 60, color: 'var(--color-text-muted)',
            }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>📭</div>
              <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 8, color: 'var(--color-text-secondary)' }}>
                暂无文档
              </div>
              <div style={{ fontSize: 13, marginBottom: 20 }}>
                点击上方「导入文档」或「新建文档」开始你的知识管理之旅
              </div>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setCreateModalOpen(true)}
              >
                新建文档
              </Button>
            </div>
          ) : viewMode === 'grid' ? (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 12,
            }}>
              {documents.map((doc) => (
                <DocCard
                  key={doc.id}
                  document={doc}
                  viewMode="grid"
                  favorited={doc.is_favorited}
                  onClick={(id) => navigate(`/documents/${id}`)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {documents.map((doc) => (
                <DocCard
                  key={doc.id}
                  document={doc}
                  viewMode="list"
                  favorited={doc.is_favorited}
                  onClick={(id) => navigate(`/documents/${id}`)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          )}

          {/* 分页（仅全文模式） */}
          {searchMode === 'fulltext' && total > pageSize && (
            <div style={{
              display: 'flex', justifyContent: 'center',
              marginTop: 20, paddingTop: 16,
              borderTop: '1px solid var(--color-bg-hover)',
            }}>
              <Pagination
                current={page}
                pageSize={pageSize}
                total={total}
                onChange={(p) => setPage(p)}
                showSizeChanger={false}
                size="small"
              />
            </div>
          )}
        </div>

        {/* 右侧 AI 面板 */}
        <AIPanel />
      </div>

      {/* 新建文档 Modal */}
      <Modal
        title="新建文档"
        open={createModalOpen}
        onOk={handleCreateDocument}
        onCancel={() => { setCreateModalOpen(false); createForm.resetFields(); }}
        okText="创建"
        cancelText="取消"
        confirmLoading={creating}
        destroyOnClose
      >
        <Form form={createForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="title"
            label="文档标题"
            rules={[{ required: true, message: '请输入文档标题' }]}
          >
            <Input placeholder="给文档起个名字" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 导入文档 Modal */}
      <ImportDocumentsModal open={importModalOpen} onClose={() => setImportModalOpen(false)} />
    </>
  );
}
