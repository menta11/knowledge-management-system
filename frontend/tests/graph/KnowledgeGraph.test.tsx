/** 知识图谱页面测试 — 9 个用例（7 可执行 + 2 skip）

测试文档：frontend/tests/graph/07-知识图谱.md
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import React from 'react';
import { render } from '../test-utils';
import { server } from '../msw-server';
import { mockGraphData, mockKnowledgeEdge } from '../factories';

// Mock react-force-graph-2d (Canvas component — not functional in jsdom)
// forwardRef is needed because KnowledgeGraph uses fgRef to call zoom() etc.
vi.mock('react-force-graph-2d', () => ({
  default: React.forwardRef((_props: any, _ref: any) =>
    React.createElement('div', { 'data-testid': 'force-graph' })
  ),
}));

import KnowledgeGraph from '../../src/pages/KnowledgeGraph';

// Mock state setup: treat user as logged in
function setupAuth() {
  localStorage.setItem('access_token', 'mock-access-token');
}


describe('KnowledgeGraph — 图谱页面', () => {
  beforeEach(() => {
    setupAuth();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-001
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-001: 图谱页面加载（有数据） — P0', async () => {
    render(<KnowledgeGraph />);

    // 页面标题 + 工具栏按钮（header 区域必定渲染）
    await waitFor(() => {
      expect(screen.getByText('知识图谱')).toBeInTheDocument();
    });

    // 工具栏按钮
    expect(screen.getByText('全屏')).toBeInTheDocument();
    expect(screen.getByText('导出')).toBeInTheDocument();
    expect(screen.getByText('手动关联')).toBeInTheDocument();
    expect(screen.getByText('AI 发现关联')).toBeInTheDocument();

    // 不应显示空状态
    expect(screen.queryByText('暂无图谱数据')).not.toBeInTheDocument();
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-002
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-002: 空图谱 — P2', async () => {
    server.use(
      http.get('/api/v1/graph', () =>
        HttpResponse.json({ nodes: [], edges: [] })
      ),
      http.get('/api/v1/graph/stats', () =>
        HttpResponse.json({ node_count: 0, edge_count: 0, density: 0 })
      )
    );

    render(<KnowledgeGraph />);

    await waitFor(() => {
      expect(screen.getByText('暂无图谱数据，请先创建文档和关联')).toBeInTheDocument();
    });
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-003 — SKIP (Canvas 点击)
  // ────────────────────────────────────────────────

  it.skip('TC-FE-GRAPH-003: 点击节点显示详情 — P1 — SKIP (Canvas 交互)', () => {
    // react-force-graph-2d 节点点击需 Canvas API，jsdom 不可测。移交 E2E。
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-004
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-004: 关系类型筛选 — P1', async () => {
    render(<KnowledgeGraph />);

    await waitFor(() => {
      expect(screen.getByText('全屏')).toBeInTheDocument();
    });

    // 筛选 Checkbox 区域存在（5 种 relation type）
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThanOrEqual(5);

    // 取消勾选一个
    await userEvent.click(checkboxes[0]);
    expect(checkboxes[0]).not.toBeChecked();

    // 重新勾选
    await userEvent.click(checkboxes[0]);
    expect(checkboxes[0]).toBeChecked();
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-005
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-005: AI 发现关联 — P1', async () => {
    let autoRelateCalled = false;
    server.use(
      http.post('/api/v1/graph/auto-relate', () => {
        autoRelateCalled = true;
        return HttpResponse.json({ created: 2, skipped: 1 });
      })
    );

    render(<KnowledgeGraph />);

    await waitFor(() => {
      expect(screen.getByText('AI 发现关联')).toBeInTheDocument();
    });

    const btn = screen.getByText('AI 发现关联');
    await userEvent.click(btn);

    await waitFor(() => {
      expect(autoRelateCalled).toBe(true);
    });
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-006
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-006: 图谱加载失败 — P2', async () => {
    server.use(
      http.get('/api/v1/graph', () =>
        HttpResponse.json({ detail: '服务器错误' }, { status: 500 })
      ),
      http.get('/api/v1/graph/stats', () =>
        HttpResponse.json({ detail: '服务器错误' }, { status: 500 })
      )
    );

    render(<KnowledgeGraph />);

    // 加载失败后应显示错误状态
    await waitFor(() => {
      // loading 结束后不应出现工具栏
      expect(screen.queryByText('全屏')).not.toBeInTheDocument();
    });
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-007
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-007: 导出功能 — P2', async () => {
    render(<KnowledgeGraph />);

    await waitFor(() => {
      expect(screen.getByText('导出')).toBeInTheDocument();
    });

    const exportBtn = screen.getByText('导出');
    expect(exportBtn).toBeInTheDocument();

    // 点击导出按钮应出现下拉菜单
    await userEvent.click(exportBtn);
    await waitFor(() => {
      expect(screen.getByText('导出为 PNG')).toBeInTheDocument();
      expect(screen.getByText('导出为 JSON')).toBeInTheDocument();
    });
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-008
  // ────────────────────────────────────────────────

  it('TC-FE-GRAPH-008: 手动关联按钮打开 Modal — P1', async () => {
    render(<KnowledgeGraph />);

    await waitFor(() => {
      expect(screen.getByText('手动关联')).toBeInTheDocument();
    });

    // 点击手动关联按钮 → CreateEdgeModal 弹出
    await userEvent.click(screen.getByText('手动关联'));

    await waitFor(() => {
      expect(screen.getByText('创建文档关联')).toBeInTheDocument();
    });

    // 验证 Modal 包含关键表单标签（"关系类型"在 filter 区域+form 区域各出现一次）
    expect(screen.getByText('源文档')).toBeInTheDocument();
    expect(screen.getByText('目标文档')).toBeInTheDocument();
    const relationTypeElements = screen.getAllByText('关系类型');
    expect(relationTypeElements.length).toBeGreaterThanOrEqual(2);
  });

  // ────────────────────────────────────────────────
  // TC-FE-GRAPH-009 — SKIP (Canvas 交互)
  // ────────────────────────────────────────────────

  it.skip('TC-FE-GRAPH-009: 缩放/拖拽 — P2 — SKIP (Canvas 交互)', () => {
    // 缩放/拖拽需 Canvas API，jsdom 不可测。移交 E2E。
  });
});
