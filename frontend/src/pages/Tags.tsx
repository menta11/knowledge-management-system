import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Modal, Form, Input, App, Empty, Card } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { tagsApi } from '../api/tags';
import TopBar from '../components/TopBar';
import DocCard from '../components/DocCard';
import TagPill from '../components/TagPill';
import type { Tag, Document } from '../types';

export default function Tags() {
  const navigate = useNavigate();
  const { id: selectedTagId } = useParams();
  const { message: messageApi } = App.useApp();

  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTag, setSelectedTag] = useState<Tag | null>(null);
  const [tagDocuments, setTagDocuments] = useState<Document[]>([]);
  const [tagDocsTotal, setTagDocsTotal] = useState(0);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();

  const fetchTags = useCallback(async () => {
    try {
      const data = await tagsApi.list();
      setTags(data);
    } catch {
      messageApi.error('加载标签失败');
    }
  }, [messageApi]);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  // 选中标签后加载其文档
  useEffect(() => {
    if (selectedTagId) {
      const tag = tags.find((t) => t.id === selectedTagId) || null;
      if (tag) {
        setSelectedTag(tag);
        tagsApi.getDocumentsByTag(tag.id).then((res) => {
          setTagDocuments(res.items);
          setTagDocsTotal(res.total);
        }).catch(() => {
          messageApi.error('加载标签文档失败');
        });
      }
    }
  }, [selectedTagId, tags, messageApi]);

  const handleCreate = useCallback(async () => {
    try {
      const values = await createForm.validateFields();
      await tagsApi.create(values);
      setCreateModalOpen(false);
      createForm.resetFields();
      messageApi.success('标签创建成功');
      fetchTags();
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      messageApi.error('创建失败');
    }
  }, [createForm, fetchTags, messageApi]);

  const handleEdit = useCallback(async () => {
    if (!editingTag) return;
    try {
      const values = await editForm.validateFields();
      await tagsApi.update(editingTag.id, values);
      setEditModalOpen(false);
      setEditingTag(null);
      editForm.resetFields();
      messageApi.success('标签更新成功');
      fetchTags();
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      messageApi.error('更新失败');
    }
  }, [editingTag, editForm, fetchTags, messageApi]);

  const handleDelete = useCallback(async (tag: Tag) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除标签「${tag.name}」吗？`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        await tagsApi.delete(tag.id);
        messageApi.success('已删除');
        if (selectedTag?.id === tag.id) {
          setSelectedTag(null);
          setTagDocuments([]);
        }
        fetchTags();
      },
    });
  }, [selectedTag, fetchTags, messageApi]);

  // 如果选中了标签，显示标签下的文档列表
  if (selectedTagId && selectedTag) {
    return (
      <>
        <TopBar
          title={`标签: ${selectedTag.name}`}
          actions={
            <Button onClick={() => navigate('/tags')}>← 返回全部标签</Button>
          }
        />
        <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
          <p style={{ fontSize: 13, color: 'var(--color-text-muted)', marginBottom: 16 }}>
            共 {tagDocsTotal} 篇文档
          </p>
          {tagDocuments.length === 0 ? (
            <Empty description="该标签下暂无文档" />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tagDocuments.map((doc) => (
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

  // 标签列表视图
  return (
    <>
      <TopBar
        title="标签管理"
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalOpen(true)}>
            新建标签
          </Button>
        }
      />
      <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
        <div style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>标签</h2>
          <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            共 {tags.length} 个标签
          </p>
        </div>

        {tags.length === 0 ? (
          <Empty description="暂无标签">
            <Button type="primary" onClick={() => setCreateModalOpen(true)}>
              创建第一个标签
            </Button>
          </Empty>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 12,
          }}>
            {tags.map((tag) => (
              <Card
                key={tag.id}
                hoverable
                style={{ borderRadius: 'var(--radius-card)' }}
                styles={{ body: { padding: 16 } }}
                actions={[
                  <EditOutlined
                    key="edit"
                    onClick={(e) => {
                      (e as React.MouseEvent).stopPropagation();
                      setEditingTag(tag);
                      editForm.setFieldsValue({ name: tag.name, color: tag.color, description: tag.description });
                      setEditModalOpen(true);
                    }}
                  />,
                  <DeleteOutlined
                    key="delete"
                    onClick={(e) => {
                      (e as React.MouseEvent).stopPropagation();
                      handleDelete(tag);
                    }}
                  />,
                ]}
                onClick={() => navigate(`/tags/${tag.id}`)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <TagPill name={tag.name} color={tag.color} style={{ fontSize: 14, padding: '4px 14px' }} />
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    {tag.usage_count} 篇文档
                  </span>
                </div>
                {tag.description && (
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                    {tag.description}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* 创建标签 Modal */}
      <Modal
        title="新建标签"
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={() => { setCreateModalOpen(false); createForm.resetFields(); }}
        okText="创建"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={createForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="标签名称" rules={[{ required: true, message: '请输入标签名称' }]}>
            <Input placeholder="例如：技术、AI、产品" />
          </Form.Item>
          <Form.Item name="color" label="颜色">
            <Input placeholder="blue / green / orange / purple / red / gray" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} placeholder="标签的简要描述" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 编辑标签 Modal */}
      <Modal
        title="编辑标签"
        open={editModalOpen}
        onOk={handleEdit}
        onCancel={() => { setEditModalOpen(false); setEditingTag(null); editForm.resetFields(); }}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="标签名称" rules={[{ required: true, message: '请输入标签名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="color" label="颜色">
            <Input placeholder="blue / green / orange / purple / red / gray" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
