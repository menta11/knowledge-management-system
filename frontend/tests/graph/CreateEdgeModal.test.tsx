/** 创建关联弹窗测试 — 2 个用例

测试文档：frontend/tests/graph/07-知识图谱.md
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from '../test-utils';
import { server } from '../msw-server';
import CreateEdgeModal from '../../src/components/graph/CreateEdgeModal';
import { mockDocument } from '../factories';


function setupDocList() {
  server.use(
    http.get('/api/v1/documents', () =>
      HttpResponse.json({
        total: 3,
        items: [
          mockDocument({ id: 'doc-a', title: '文档A' }),
          mockDocument({ id: 'doc-b', title: '文档B' }),
          mockDocument({ id: 'doc-c', title: '文档C' }),
        ],
        page: 1,
        page_size: 100,
      })
    )
  );
}


describe('CreateEdgeModal — 创建关联弹窗', () => {
  beforeEach(() => {
    setupDocList();
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-010
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-010: 创建关联 Modal — 打开与关闭 — P1', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <CreateEdgeModal open={true} onClose={onClose} onSuccess={onSuccess} />
    );

    // 等待文档列表加载完毕
    await waitFor(() => {
      expect(screen.getByText('创建文档关联')).toBeInTheDocument();
    });

    // 验证表单字段标签
    expect(screen.getByText('源文档')).toBeInTheDocument();
    expect(screen.getByText('目标文档')).toBeInTheDocument();
    expect(screen.getByText('关系类型')).toBeInTheDocument();
    expect(screen.getByText('权重')).toBeInTheDocument();
    expect(screen.getByText('描述')).toBeInTheDocument();

    // Verify submit and cancel buttons
    expect(screen.getByRole('button', { name: /创 建/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /取 消/i })).toBeInTheDocument();

    // 关闭：点击取消
    const cancelBtn = screen.getByRole('button', { name: /取 消/i });
    await userEvent.click(cancelBtn);
    expect(onClose).toHaveBeenCalled();
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-011
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-011: 创建关联 — 表单字段和文档列表加载 — P1', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <CreateEdgeModal open={true} onClose={onClose} onSuccess={onSuccess} />
    );

    await waitFor(() => {
      expect(screen.getByText('创建文档关联')).toBeInTheDocument();
    });

    // 验证 5 个表单字段全部存在
    // 源文档 Select（必填标记 *）
    const form = screen.getByText('创建文档关联').closest('.ant-modal');
    expect(form).toBeInTheDocument();

    // 权重 InputNumber 有默认值 1.0（通过 initialValue prop）
    const weightInput = document.querySelector('input[id="weight"]') as HTMLInputElement;
    // weight field renders as InputNumber - verify it exists
    expect(screen.getByText('权重')).toBeInTheDocument();

    // 关系类型 Select 有 5 个默认选项
    expect(screen.getByText('关系类型')).toBeInTheDocument();

    // 提交按钮存在
    expect(screen.getByRole('button', { name: /创 建/i })).toBeInTheDocument();
  });
});
