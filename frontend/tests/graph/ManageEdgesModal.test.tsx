/** 管理关联弹窗测试 — 3 个用例（2 可执行 + 1 skip）

测试文档：frontend/tests/graph/07-知识图谱.md
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from '../test-utils';
import { server } from '../msw-server';
import ManageEdgesModal from '../../src/components/graph/ManageEdgesModal';
import { mockKnowledgeEdge, mockGraphNode } from '../factories';
import type { KnowledgeEdge, GraphNode } from '../../src/types/graph';


const mockEdges: KnowledgeEdge[] = [
  mockKnowledgeEdge({ id: 'e-1', source_id: 'doc-1', target_id: 'doc-2', relation_type: 'related_to', weight: 0.8 }),
  mockKnowledgeEdge({ id: 'e-2', source_id: 'doc-3', target_id: 'doc-1', relation_type: 'supports', weight: 0.5 }),
];

const mockNodes: GraphNode[] = [
  mockGraphNode({ id: 'doc-1', title: '机器学习入门' }),
  mockGraphNode({ id: 'doc-2', title: '深度学习笔记' }),
  mockGraphNode({ id: 'doc-3', title: 'Python 数据处理' }),
];


describe('ManageEdgesModal — 管理关联弹窗', () => {
  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-012
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-012: 编辑关联 Modal — 显示关联列表 — P1', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <ManageEdgesModal
        open={true}
        onClose={onClose}
        nodeId="doc-1"
        edges={mockEdges}
        nodes={mockNodes}
        onSuccess={onSuccess}
      />
    );

    // 标题含节点名称
    await waitFor(() => {
      expect(screen.getByText('编辑关联 — 机器学习入门')).toBeInTheDocument();
    });

    // 边列表渲染：每行包含 source → relation → target
    expect(screen.getByText('深度学习笔记')).toBeInTheDocument();
    expect(screen.getByText('Python 数据处理')).toBeInTheDocument();

    // 每个边行有编辑和删除按钮
    const editBtns = screen.getAllByTitle('编辑');
    const deleteBtns = screen.getAllByTitle('删除');
    expect(editBtns.length).toBe(2);
    expect(deleteBtns.length).toBe(2);
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-013 — SKIP (Modal.confirm)
  // ────────────────────────────────────────────────

  it.skip('TC-FE-GRAPH-013: 编辑关联 — 删除确认 — P1 — SKIP (Modal.confirm jsdom 不可测)', () => {
    // Ant Design Modal.confirm 静态方法弹出确认框，jsdom 中难以可靠交互。移交 E2E。
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-014
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-014: 编辑关联 — 内联编辑 — P1', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    server.use(
      http.put('/api/v1/graph/edges/:id', async ({ params, request }) => {
        capturedBody = await request.json() as Record<string, unknown>;
        // lookup edge by id
        const edge = mockEdges.find(e => e.id === params.id);
        return HttpResponse.json({ ...edge!, ...capturedBody });
      })
    );

    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <ManageEdgesModal
        open={true}
        onClose={onClose}
        nodeId="doc-1"
        edges={mockEdges}
        nodes={mockNodes}
        onSuccess={onSuccess}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('编辑关联 — 机器学习入门')).toBeInTheDocument();
    });

    // 点击第一行的编辑按钮
    const editBtns = screen.getAllByTitle('编辑');
    expect(editBtns.length).toBeGreaterThanOrEqual(1);
    await userEvent.click(editBtns[0]);

    // 编辑模式：应出现 Cancel 按钮
    await waitFor(() => {
      const cancelBtns = screen.queryAllByText('取消');
      expect(cancelBtns.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('空关联列表 — P2', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <ManageEdgesModal
        open={true}
        onClose={onClose}
        nodeId="doc-5"
        edges={[]}
        nodes={mockNodes}
        onSuccess={onSuccess}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('暂无关联')).toBeInTheDocument();
    });
  });
});
