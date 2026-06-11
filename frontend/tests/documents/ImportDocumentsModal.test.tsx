import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../msw-server';
import { renderWithProviders } from '../test-utils';
import { mockDocumentImportResponse } from '../factories';
import ImportDocumentsModal from '../../src/components/ImportDocumentsModal';

// ─── Mocks ────────────────────────────────────────

const mockFetchDocuments = vi.fn().mockResolvedValue(undefined);
vi.mock('../../src/store/documentStore', () => ({
  useDocumentStore: (selector: (s: Record<string, unknown>) => unknown) => {
    const store = { fetchDocuments: mockFetchDocuments };
    return selector(store);
  },
}));

// ─── Tests ────────────────────────────────────────

describe('导入文档 Modal (ImportDocumentsModal)', () => {
  beforeEach(() => {
    mockFetchDocuments.mockClear();
  });

  // ─── TC-FE-IMPORT-001 Modal 打开时渲染上传区域 ────

  it('TC-FE-IMPORT-001: 打开时应渲染上传区域和按钮', () => {
    renderWithProviders(
      <ImportDocumentsModal open={true} onClose={vi.fn()} />,
      { route: '/documents' }
    );

    expect(screen.getByText('导入文档')).toBeInTheDocument();
    expect(screen.getByText(/点击或拖拽文件到此处/)).toBeInTheDocument();
    expect(screen.getByText(/支持 .md .txt/)).toBeInTheDocument();
    expect(screen.getByText('开始导入')).toBeInTheDocument();
    expect(screen.getByText('取消')).toBeInTheDocument();
  });

  // ─── TC-FE-IMPORT-002 Modal 关闭时不渲染 ──────────

  it('TC-FE-IMPORT-002: 关闭时不应渲染', () => {
    renderWithProviders(
      <ImportDocumentsModal open={false} onClose={vi.fn()} />,
      { route: '/documents' }
    );

    expect(screen.queryByText('导入文档')).not.toBeInTheDocument();
    expect(screen.queryByText(/点击或拖拽文件/)).not.toBeInTheDocument();
  });

  // ─── TC-FE-IMPORT-003 取消按钮调用 onClose ──────────

  it('TC-FE-IMPORT-003: 点击取消应调用 onClose', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    renderWithProviders(
      <ImportDocumentsModal open={true} onClose={onClose} />,
      { route: '/documents' }
    );

    await user.click(screen.getByText('取消'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // ─── TC-FE-IMPORT-004 单文件导入成功 ──────────────

  it('TC-FE-IMPORT-004: 导入成功应刷新列表并显示汇总', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    server.use(
      http.post('/api/v1/documents/import', () =>
        HttpResponse.json(mockDocumentImportResponse(), { status: 201 })
      )
    );

    renderWithProviders(
      <ImportDocumentsModal open={true} onClose={onClose} />,
      { route: '/documents' }
    );

    // 找到 file input（Ant Design Dragger 内部渲染的）
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();

    // 创建并上传测试文件
    const file = new File(['# Test content'], 'test.md', { type: 'text/markdown' });
    await user.upload(fileInput, file);

    // 点击"开始导入"
    await user.click(screen.getByText('开始导入'));

    // 验证：fetchDocuments 被调用 + 汇总 toast + onClose
    await waitFor(() => {
      expect(mockFetchDocuments).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText(/成功导入 1 篇/)).toBeInTheDocument();
    });

    // 全部成功 → Modal 自动关闭
    expect(onClose).toHaveBeenCalled();
  });

  // ─── TC-FE-IMPORT-005 单文件导入失败 ──────────────
  // 注：用 .md 扩展名（在 accept 列表中），服务器返回 422

  it('TC-FE-IMPORT-005: 导入失败应显示错误原因且不关闭 Modal', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    server.use(
      http.post('/api/v1/documents/import', () =>
        HttpResponse.json(
          { detail: '解析失败: 文件内容为空' },
          { status: 422 }
        )
      )
    );

    renderWithProviders(
      <ImportDocumentsModal open={true} onClose={onClose} />,
      { route: '/documents' }
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([''], 'test.md', { type: 'text/markdown' });
    await user.upload(fileInput, file);

    await user.click(screen.getByText('开始导入'));

    // 汇总 toast 含"失败"
    await waitFor(() => {
      expect(screen.getByText(/1 篇失败/)).toBeInTheDocument();
    }, { timeout: 5000 });

    // 有失败 → Modal 不关闭
    expect(onClose).not.toHaveBeenCalled();
  });

  // ─── TC-FE-IMPORT-006 tag_status=skipped 显示具体原因 ──

  it('TC-FE-IMPORT-006: tag_status=skipped 应显示后端的具体原因', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    server.use(
      http.post('/api/v1/documents/import', () =>
        HttpResponse.json(
          mockDocumentImportResponse({
            tag_status: 'skipped',
            tags: [],
            message: '未配置 AI Provider，跳过自动打标签',
          }),
          { status: 201 }
        )
      )
    );

    renderWithProviders(
      <ImportDocumentsModal open={true} onClose={onClose} />,
      { route: '/documents' }
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['content'], 'test.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await user.click(screen.getByText('开始导入'));

    // 文件列表旁 + toast 各显示一次
    await waitFor(() => {
      expect(screen.getAllByText(/未配置 AI Provider，跳过自动打标签/).length).toBeGreaterThanOrEqual(2);
    });

    // 成功但无标签 → 仍关闭 Modal
    expect(onClose).toHaveBeenCalled();
  });

  // ─── TC-FE-IMPORT-007 AI 连接失败时特定提示 ──────────

  it('TC-FE-IMPORT-007: AI 连接失败应显示"AI 服务连接失败"', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    server.use(
      http.post('/api/v1/documents/import', () =>
        HttpResponse.json(
          mockDocumentImportResponse({
            tag_status: 'skipped',
            tags: [],
            message: 'AI 服务连接失败，文档已导入',
          }),
          { status: 201 }
        )
      )
    );

    renderWithProviders(
      <ImportDocumentsModal open={true} onClose={onClose} />,
      { route: '/documents' }
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['content'], 'report.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await user.click(screen.getByText('开始导入'));

    // 文件列表旁 + toast 各显示一次，getAllByText 避免多元素冲突
    await waitFor(() => {
      expect(screen.getAllByText(/AI 服务连接失败，文档已导入/).length).toBeGreaterThanOrEqual(2);
    });

    expect(onClose).toHaveBeenCalled();
  });
});
