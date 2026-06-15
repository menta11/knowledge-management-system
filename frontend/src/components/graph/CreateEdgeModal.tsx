import { useEffect, useState } from 'react';
import { Modal, Form, Select, InputNumber, Input, App } from 'antd';
import { documentsApi } from '../../api/documents';
import { graphApi } from '../../api/graph';
import type { Document } from '../../types';

const RELATION_OPTIONS = [
  { value: 'related_to', label: '相关' },
  { value: 'depends_on', label: '依赖' },
  { value: 'derived_from', label: '衍生自' },
  { value: 'contradicts', label: '矛盾' },
  { value: 'supports', label: '支持' },
];

interface CreateEdgeModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CreateEdgeModal({ open, onClose, onSuccess }: CreateEdgeModalProps) {
  const [form] = Form.useForm();
  const { message: messageApi } = App.useApp();
  const [docOptions, setDocOptions] = useState<{ label: string; value: string }[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 打开 Modal 时加载文档列表
  useEffect(() => {
    if (open) {
      setLoadingDocs(true);
      documentsApi.list({ page_size: 100 })
        .then((res) => {
          setDocOptions(res.items.map((doc: Document) => ({
            label: doc.title || doc.id.slice(0, 8),
            value: doc.id,
          })));
        })
        .catch(() => messageApi.error('加载文档列表失败'))
        .finally(() => setLoadingDocs(false));
    }
  }, [open, messageApi]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      await graphApi.createEdge(values);
      messageApi.success('关联创建成功');
      form.resetFields();
      onSuccess();
      onClose();
    } catch (err: any) {
      // 表单校验失败不提示
      if (err?.response?.data?.detail) {
        messageApi.error(err.response.data.detail);
      } else if (err?.message) {
        // 表单校验错误，忽略
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    onClose();
  };

  return (
    <Modal
      title="创建文档关联"
      open={open}
      onOk={handleSubmit}
      onCancel={handleCancel}
      confirmLoading={submitting}
      okText="创建"
      cancelText="取消"
      destroyOnHidden
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item
          name="source_id"
          label="源文档"
          rules={[{ required: true, message: '请选择源文档' }]}
        >
          <Select
            showSearch
            placeholder="搜索并选择文档"
            loading={loadingDocs}
            options={docOptions}
            filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
          />
        </Form.Item>

        <Form.Item
          name="target_id"
          label="目标文档"
          rules={[{ required: true, message: '请选择目标文档' }]}
        >
          <Select
            showSearch
            placeholder="搜索并选择文档"
            loading={loadingDocs}
            options={docOptions}
            filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
          />
        </Form.Item>

        <Form.Item
          name="relation_type"
          label="关系类型"
          rules={[{ required: true, message: '请选择关系类型' }]}
        >
          <Select placeholder="选择关系类型" options={RELATION_OPTIONS} />
        </Form.Item>

        <Form.Item name="weight" label="权重" initialValue={1.0}>
          <InputNumber min={0} max={10} step={0.1} style={{ width: '100%' }} placeholder="1.0" />
        </Form.Item>

        <Form.Item name="description" label="描述">
          <Input.TextArea rows={3} placeholder="可选：描述这两个文档之间的关系" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
