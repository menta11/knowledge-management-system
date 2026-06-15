import { useState } from 'react';
import { Modal, Select, InputNumber, Input, Button, App } from 'antd';
import { EditOutlined, DeleteOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { graphApi } from '../../api/graph';
import type { KnowledgeEdge, GraphNode } from '../../types';

const RELATION_OPTIONS = [
  { value: 'related_to', label: '相关' },
  { value: 'depends_on', label: '依赖' },
  { value: 'derived_from', label: '衍生自' },
  { value: 'contradicts', label: '矛盾' },
  { value: 'supports', label: '支持' },
];

interface ManageEdgesModalProps {
  open: boolean;
  onClose: () => void;
  nodeId: string;
  edges: KnowledgeEdge[];
  nodes: GraphNode[];
  onSuccess: () => void;
}

export default function ManageEdgesModal({
  open, onClose, nodeId, edges, nodes, onSuccess,
}: ManageEdgesModalProps) {
  const { message: messageApi } = App.useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    relation_type: string;
    weight: number | null;
    description: string | null;
  }>({ relation_type: 'related_to', weight: 1.0, description: null });

  const getNodeTitle = (id: string) => nodes.find((n) => n.id === id)?.title || id.slice(0, 8);

  const startEdit = (edge: KnowledgeEdge) => {
    setEditingId(edge.id);
    setEditForm({
      relation_type: edge.relation_type,
      weight: edge.weight,
      description: edge.description,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSave = async (edgeId: string) => {
    try {
      await graphApi.updateEdge(edgeId, editForm);
      messageApi.success('关联已更新');
      setEditingId(null);
      onSuccess();
    } catch (err: any) {
      messageApi.error(err?.response?.data?.detail || '更新失败');
    }
  };

  const handleDelete = async (edgeId: string) => {
    try {
      await graphApi.deleteEdge(edgeId);
      messageApi.success('关联已删除');
      onSuccess();
    } catch (err: any) {
      messageApi.error(err?.response?.data?.detail || '删除失败');
    }
  };

  return (
    <Modal
      title={`编辑关联 — ${getNodeTitle(nodeId)}`}
      open={open}
      onCancel={onClose}
      footer={null}
      width={560}
      destroyOnHidden
    >
      {edges.length === 0 ? (
        <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: 24 }}>
          暂无关联
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
          {edges.map((edge) => {
            const isSource = edge.source_id === nodeId;
            const otherId = isSource ? edge.target_id : edge.source_id;
            const isEditing = editingId === edge.id;

            return (
              <div
                key={edge.id}
                style={{
                  padding: 12,
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  background: '#fafafa',
                }}
              >
                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <Select
                      value={editForm.relation_type}
                      onChange={(v) => setEditForm((f) => ({ ...f, relation_type: v }))}
                      options={RELATION_OPTIONS}
                      style={{ width: '100%' }}
                    />
                    <InputNumber
                      value={editForm.weight}
                      onChange={(v) => setEditForm((f) => ({ ...f, weight: v ?? null }))}
                      min={0}
                      max={10}
                      step={0.1}
                      placeholder="权重"
                      style={{ width: '100%' }}
                    />
                    <Input.TextArea
                      value={editForm.description || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value || null }))}
                      rows={2}
                      placeholder="描述"
                    />
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <Button size="small" onClick={cancelEdit} icon={<CloseOutlined />}>
                        取消
                      </Button>
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => handleSave(edge.id)}
                        icon={<CheckOutlined />}
                      >
                        保存
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontSize: 13 }}>
                        <strong>{getNodeTitle(edge.source_id)}</strong>
                        <span style={{ margin: '0 8px', color: 'var(--color-text-muted)' }}>
                          → {RELATION_OPTIONS.find((o) => o.value === edge.relation_type)?.label || edge.relation_type} →
                        </span>
                        <strong>{getNodeTitle(edge.target_id)}</strong>
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0, marginLeft: 8 }}>
                        <Button
                          size="small"
                          type="text"
                          icon={<EditOutlined />}
                          onClick={() => startEdit(edge)}
                          title="编辑"
                        />
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => {
                            Modal.confirm({
                              title: '确认删除关联',
                              content: `确定要删除这条关联吗？删除后不可恢复。`,
                              okText: '删除',
                              okType: 'danger',
                              cancelText: '取消',
                              onOk: () => handleDelete(edge.id),
                            });
                          }}
                          title="删除"
                        />
                      </div>
                    </div>
                    {edge.description && (
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>
                        {edge.description}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
