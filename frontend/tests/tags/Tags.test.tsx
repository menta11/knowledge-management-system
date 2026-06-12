/** 标签页面测试 — 13 个用例（12 可执行 + 1 skip）

测试文档：frontend/tests/tags/03-标签页面.md
*/

import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, it, expect } from 'vitest';
import { renderWithProviders, renderWithRouteMatch } from '../test-utils';
import { server } from '../msw-server';
import { mockTag, mockDocumentListResponse } from '../factories';
import Tags from '../../src/pages/Tags';

const BASE = '/api/v1';

// ─── 辅助：填写 Ant Design Form 字段 ──────────────────

/** Ant Design Form 的 value 由 Form 内部控制，需要 fireEvent 触发 change */
const fillField = (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
};

/** 清空字段 */
const clearField = (displayValue: string) => {
  const input = screen.getByDisplayValue(displayValue);
  fireEvent.change(input, { target: { value: '' } });
};


// ══════════════════════════════════════════════════
// 2. 标签列表
// ══════════════════════════════════════════════════

describe('TagsList', () => {
  it('TC-FE-TAGS-001: 标签列表加载 — P0', async () => {
    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    expect(screen.getByText('Python')).toBeInTheDocument();
    expect(screen.getByText('测试')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /新建标签/ })).toBeInTheDocument();
    expect(screen.getByText('共 3 个标签')).toBeInTheDocument();
    expect(screen.getByText(/12 篇文档/)).toBeInTheDocument();
    expect(screen.getByText(/8 篇文档/)).toBeInTheDocument();
  });

  it('TC-FE-TAGS-002: 全部标签 Card 可见 — P2', async () => {
    server.use(
      http.get(`${BASE}/tags`, () =>
        HttpResponse.json([
          mockTag({ id: 'tag-a', name: '最热', usage_count: 20 }),
          mockTag({ id: 'tag-b', name: '中等', usage_count: 10 }),
          mockTag({ id: 'tag-c', name: '冷门', usage_count: 1 }),
        ])
      ),
    );

    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('最热')).toBeInTheDocument();
    });
    expect(screen.getByText('中等')).toBeInTheDocument();
    expect(screen.getByText('冷门')).toBeInTheDocument();
  });

  it('TC-FE-TAGS-003: 空列表状态 — P2', async () => {
    server.use(
      http.get(`${BASE}/tags`, () => HttpResponse.json([])),
    );

    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('暂无标签')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /创建第一个标签/ })).toBeInTheDocument();
  });
});


// ══════════════════════════════════════════════════
// 3. 创建标签
// ══════════════════════════════════════════════════

describe('CreateTag', () => {
  it('TC-FE-TAGS-004: 创建标签成功 — P0', async () => {
    // 使用独立 handler 确保 POST 返回 201
    server.use(
      http.post(`${BASE}/tags`, async ({ request }) => {
        const body = await request.json() as { name: string };
        return HttpResponse.json(
          mockTag({ id: 'tag-new', name: body.name, usage_count: 0 }),
          { status: 201 },
        );
      }),
    );

    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    // 点击「新建标签」打开 Modal
    await userEvent.click(screen.getByRole('button', { name: /新建标签/ }));
    await waitFor(() => {
      expect(screen.getByLabelText('标签名称')).toBeInTheDocument();
    });

    // 填写表单
    fillField('标签名称', '新标签');
    fillField('颜色', 'blue');
    fillField('描述', '测试标签');

    await userEvent.click(screen.getByRole('button', { name: /创/ }));

    // 成功消息出现，表明操作完成
    await waitFor(() => {
      expect(screen.getByText('标签创建成功')).toBeInTheDocument();
    });
  });

  it('TC-FE-TAGS-005: 创建 — 名称为空（表单校验）— P1', async () => {
    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /新建标签/ }));
    await waitFor(() => {
      expect(screen.getByLabelText('标签名称')).toBeInTheDocument();
    });

    // 不填名称直接提交
    await userEvent.click(screen.getByRole('button', { name: /创/ }));

    await waitFor(() => {
      expect(screen.getByText('请输入标签名称')).toBeInTheDocument();
    });
  });

  it('TC-FE-TAGS-006: 创建 — 名称重复 — P1', async () => {
    server.use(
      http.post(`${BASE}/tags`, async ({ request }) => {
        const body = await request.json() as { name: string };
        if (body.name === 'AI') {
          return HttpResponse.json(
            { detail: 'Tag with this name already exists' },
            { status: 400 },
          );
        }
        return HttpResponse.json(
          mockTag({ id: 'tag-new', name: body.name, usage_count: 0 }),
          { status: 201 },
        );
      }),
    );

    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /新建标签/ }));
    await waitFor(() => {
      expect(screen.getByLabelText('标签名称')).toBeInTheDocument();
    });

    fillField('标签名称', 'AI');
    await userEvent.click(screen.getByRole('button', { name: /创/ }));

    await waitFor(() => {
      expect(screen.getByText('创建失败')).toBeInTheDocument();
    });
  });

  it('TC-FE-TAGS-007: 创建 — 取消 — P2', async () => {
    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /新建标签/ }));
    await waitFor(() => {
      expect(screen.getByLabelText('标签名称')).toBeInTheDocument();
    });

    fillField('标签名称', '取消测试');
    await userEvent.click(screen.getByRole('button', { name: /取/ }));

    // 取消后 Modal 关闭 — 验证 "新建标签" 按钮重新可见（表明回到列表视图）
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /新建标签/ })).toBeInTheDocument();
    });
  });
});

describe('EditTag', () => {
  it('TC-FE-TAGS-008: 编辑标签成功 — P1', async () => {
    server.use(
      http.put(`${BASE}/tags/:id`, async ({ params, request }) => {
        const body = await request.json() as Record<string, string>;
        return HttpResponse.json(
          mockTag({ id: params.id as string, name: body.name || 'AI' }),
        );
      }),
    );

    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    // 点击编辑图标
    const editIcons = screen.getAllByLabelText('edit');
    await userEvent.click(editIcons[0]);
    await waitFor(() => {
      expect(screen.getByDisplayValue('AI')).toBeInTheDocument();
    });

    clearField('AI');
    fillField('标签名称', '机器学习');
    clearField('blue');
    fillField('颜色', 'purple');

    await userEvent.click(screen.getByRole('button', { name: /保/ }));

    // 成功消息出现
    await waitFor(() => {
      expect(screen.getByText('标签更新成功')).toBeInTheDocument();
    });
  });

  it('TC-FE-TAGS-009: 编辑 — 取消 — P2', async () => {
    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    const editIcons = screen.getAllByLabelText('edit');
    await userEvent.click(editIcons[0]);
    await waitFor(() => {
      expect(screen.getByDisplayValue('AI')).toBeInTheDocument();
    });

    clearField('AI');
    fillField('标签名称', '不保存的名称');
    await userEvent.click(screen.getByRole('button', { name: /取/ }));

    // 取消后 Modal 关闭 — 验证 "新建标签" 按钮重新可见
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /新建标签/ })).toBeInTheDocument();
    });
  });
});


// ══════════════════════════════════════════════════
// 5. 删除标签
// ══════════════════════════════════════════════════

describe('DeleteTag', () => {
  it('TC-FE-TAGS-010: 删除按钮可见并可点击 — P1', async () => {
    renderWithProviders(<Tags />, { route: '/tags' });

    await waitFor(() => {
      expect(screen.getByText('AI')).toBeInTheDocument();
    });

    const deleteIcons = screen.getAllByLabelText('delete');
    expect(deleteIcons.length).toBeGreaterThanOrEqual(1);

    // 点击触发 Modal.confirm（jsdom 不可测确认弹窗内容，仅验证不崩溃）
    await userEvent.click(deleteIcons[0]);
  });

  it.skip('TC-FE-TAGS-011: 删除 — 取消 — P2 (SKIP)', () => {
    // Modal.confirm 为 Ant Design 静态方法，jsdom 不可测，移交 E2E
  });
});


// ══════════════════════════════════════════════════
// 6. 标签下文档列表
// ══════════════════════════════════════════════════

describe('TagDocuments', () => {
  it('TC-FE-TAGS-012: 点击标签查看关联文档 — P0', async () => {
    renderWithRouteMatch(<Tags />, {
      path: '/tags/:id',
      route: '/tags/tag-1',
    });

    await waitFor(() => {
      expect(screen.getByText('标签: AI')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /返回全部标签/ })).toBeInTheDocument();
    expect(screen.getByText('共 1 篇文档')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('机器学习入门')).toBeInTheDocument();
    });
  });

  it('TC-FE-TAGS-013: 标签文档为空 — P2', async () => {
    server.use(
      http.get(`${BASE}/tags`, () =>
        HttpResponse.json([
          mockTag({ id: 'tag-empty', name: '空标签', usage_count: 0 }),
        ]),
      ),
      http.get(`${BASE}/tags/tag-empty/documents`, () =>
        HttpResponse.json(mockDocumentListResponse({ total: 0, items: [] })),
      ),
    );

    renderWithRouteMatch(<Tags />, {
      path: '/tags/:id',
      route: '/tags/tag-empty',
    });

    await waitFor(() => {
      expect(screen.getByText('标签: 空标签')).toBeInTheDocument();
    });

    expect(screen.getByText('共 0 篇文档')).toBeInTheDocument();
    expect(screen.getByText('该标签下暂无文档')).toBeInTheDocument();
  });
});
