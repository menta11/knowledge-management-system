import { http, HttpResponse } from 'msw';
import { mockUser, mockDocument, mockDocumentListResponse, mockDocumentVersion, mockDocumentImportResponse, mockTag, mockProviderResponse, mockGraphData, mockGraphStats, mockKnowledgeEdge, mockGraphNode, mockDocumentShare, mockComment, mockUserSearchResult } from './factories';

const BASE = '/api/v1';

// 默认测试数据
const defaultDocs = [
  mockDocument({ id: 'doc-1', title: '机器学习入门', summary: 'ML 基础', is_favorited: true, tags: [mockTag({ id: 'tag-1', name: 'AI', color: 'blue' })], updated_at: '2026-06-10T12:00:00Z' }),
  mockDocument({ id: 'doc-2', title: '深度学习笔记', summary: 'DL 进阶', is_favorited: true, updated_at: '2026-06-10T11:00:00Z' }),
  mockDocument({ id: 'doc-3', title: 'Python 数据处理', summary: 'Pandas 用法', tags: [mockTag({ id: 'tag-2', name: 'Python', color: 'green' })], updated_at: '2026-06-10T10:00:00Z' }),
];

const defaultTags = [
  mockTag({ id: 'tag-1', name: 'AI', color: 'blue', usage_count: 12 }),
  mockTag({ id: 'tag-2', name: 'Python', color: 'green', usage_count: 8 }),
  mockTag({ id: 'tag-3', name: '测试', color: 'orange', usage_count: 3 }),
];

const defaultVersions = [
  mockDocumentVersion({ id: 'ver-3', version_number: 3, change_summary: '更新内容', created_at: '2026-06-10T12:00:00Z' }),
  mockDocumentVersion({ id: 'ver-2', version_number: 2, change_summary: '修改标题', created_at: '2026-06-10T11:00:00Z' }),
  mockDocumentVersion({ id: 'ver-1', version_number: 1, change_summary: '初始版本', created_at: '2026-06-10T10:00:00Z' }),
];

export const handlers = [
  // ─── 认证 ──────────────────────────────────────

  // 登录 — 只返回 token（与实际 API 一致）
  http.post(`${BASE}/auth/login`, () =>
    HttpResponse.json({
      access_token: 'mock-access-token',
      refresh_token: 'mock-refresh-token',
      token_type: 'bearer',
    })
  ),

  // 注册 — 返回 User 对象
  http.post(`${BASE}/auth/register`, () =>
    HttpResponse.json(mockUser({ username: 'newuser', email: 'new@test.com' }), { status: 201 })
  ),

  // 获取当前用户信息
  http.get(`${BASE}/auth/me`, () =>
    HttpResponse.json(mockUser())
  ),

  // ─── 文档 ──────────────────────────────────────

  // 文档列表
  http.get(`${BASE}/documents`, ({ request }) => {
    const url = new URL(request.url);
    const search = url.searchParams.get('search');
    const tag = url.searchParams.get('tag');
    const favorited = url.searchParams.get('favorited');
    const page = Number(url.searchParams.get('page')) || 1;

    let filtered = [...defaultDocs];
    if (search) {
      filtered = filtered.filter(d => d.title.includes(search) || (d.content || '').includes(search));
    }
    if (tag === 'AI') filtered = filtered.filter(d => d.id === 'doc-1');
    if (tag === 'Python') filtered = filtered.filter(d => d.id === 'doc-3');
    if (favorited === 'true') filtered = filtered.filter(d => d.is_favorited);

    return HttpResponse.json(mockDocumentListResponse({
      total: filtered.length,
      items: filtered,
      page,
    }));
  }),

  // 文档详情
  http.get(`${BASE}/documents/:id`, ({ params }) => {
    const { id } = params;
    const doc = defaultDocs.find(d => d.id === id);
    if (doc) return HttpResponse.json(doc);
    return HttpResponse.json({ detail: '文档不存在' }, { status: 404 });
  }),

  // 更新文档
  http.put(`${BASE}/documents/:id`, async ({ params, request }) => {
    const { id } = params;
    const doc = defaultDocs.find(d => d.id === id);
    if (!doc) return HttpResponse.json({ detail: '文档不存在' }, { status: 404 });
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ...doc, ...body, updated_at: new Date().toISOString() });
  }),

  // 给文档添加标签
  http.post(`${BASE}/documents/:id/tags`, async ({ params, request }) => {
    const { id } = params;
    const doc = defaultDocs.find(d => d.id === id);
    if (!doc) return HttpResponse.json({ detail: '文档不存在' }, { status: 404 });
    const body = await request.json() as { tag_id: string };
    const tag = defaultTags.find(t => t.id === body.tag_id);
    if (!tag) return HttpResponse.json({ detail: '标签不存在' }, { status: 404 });
    // 将标签添加到文档的 tags 列表中（如果是新标签）
    const updatedTags = doc.tags.some(t => t.id === tag.id)
      ? doc.tags
      : [...doc.tags, tag];
    const updated = { ...doc, tags: updatedTags };
    // 更新 defaultDocs 中的缓存
    const idx = defaultDocs.findIndex(d => d.id === id);
    if (idx !== -1) defaultDocs[idx] = updated as typeof defaultDocs[0];
    return HttpResponse.json(updated);
  }),

  // 从文档移除标签
  http.delete(`${BASE}/documents/:id/tags/:tagId`, ({ params }) => {
    const { id, tagId } = params;
    const doc = defaultDocs.find(d => d.id === id);
    if (!doc) return HttpResponse.json({ detail: '文档不存在' }, { status: 404 });
    const updated = { ...doc, tags: doc.tags.filter(t => t.id !== tagId) };
    const idx = defaultDocs.findIndex(d => d.id === id);
    if (idx !== -1) defaultDocs[idx] = updated as typeof defaultDocs[0];
    return HttpResponse.json(updated);
  }),

  // 创建文档
  http.post(`${BASE}/documents`, async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json(mockDocument({
      id: 'doc-new',
      title: (body.title as string) || '无标题文档',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }), { status: 201 });
  }),

  // 删除文档
  http.delete(`${BASE}/documents/:id`, () =>
    new HttpResponse(null, { status: 204 })
  ),

  // 文档版本列表
  http.get(`${BASE}/documents/:id/versions`, () =>
    HttpResponse.json(defaultVersions)
  ),

  // 收藏/取消收藏
  http.post(`${BASE}/documents/:id/favorite`, () =>
    HttpResponse.json({ favorited: true })
  ),

  // 文档导入
  http.post(`${BASE}/documents/import`, () =>
    HttpResponse.json(mockDocumentImportResponse(), { status: 201 })
  ),

  // ─── 标签 ──────────────────────────────────────

  http.get(`${BASE}/tags`, () =>
    HttpResponse.json([...defaultTags])
  ),

  http.post(`${BASE}/tags`, async ({ request }) => {
    const body = await request.json() as { name: string; color?: string; description?: string };
    // 模拟重复检查
    if (defaultTags.some(t => t.name === body.name)) {
      return HttpResponse.json({ detail: 'Tag with this name already exists' }, { status: 400 });
    }
    const newTag = mockTag({
      id: `tag-${defaultTags.length + 1}`,
      name: body.name,
      color: body.color || null,
      description: body.description || null,
      usage_count: 0,
      created_at: new Date().toISOString(),
    });
    defaultTags.push(newTag);
    return HttpResponse.json(newTag, { status: 201 });
  }),

  http.put(`${BASE}/tags/:id`, async ({ params, request }) => {
    const { id } = params;
    const body = await request.json() as { name?: string; color?: string; description?: string };
    // 模拟名称冲突检查
    if (body.name && defaultTags.some(t => t.name === body.name && t.id !== id)) {
      return HttpResponse.json({ detail: 'Tag with this name already exists' }, { status: 409 });
    }
    const idx = defaultTags.findIndex(t => t.id === id);
    if (idx === -1) return HttpResponse.json({ detail: 'Tag not found' }, { status: 404 });
    defaultTags[idx] = { ...defaultTags[idx], ...body };
    return HttpResponse.json(defaultTags[idx]);
  }),

  http.delete(`${BASE}/tags/:id`, ({ params }) => {
    const { id } = params;
    const idx = defaultTags.findIndex(t => t.id === id);
    if (idx === -1) return HttpResponse.json({ detail: 'Tag not found' }, { status: 404 });
    defaultTags.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/tags/:id/documents`, ({ params }) => {
    const { id } = params;
    const tag = defaultTags.find(t => t.id === id);
    if (!tag) return HttpResponse.json({ detail: 'Tag not found' }, { status: 404 });
    // 返回模拟的文档列表（基于 tag-1 返回 AI 标签的文档）
    if (id === 'tag-1') {
      return HttpResponse.json(mockDocumentListResponse({
        total: 1,
        items: [defaultDocs[0]], // 机器学习入门 (has AI tag)
        page: 1,
        page_size: 20,
      }));
    }
    return HttpResponse.json(mockDocumentListResponse({ total: 0, items: [] }));
  }),

  // ─── 搜索 ──────────────────────────────────────

  // 全文搜索
  http.get(`${BASE}/search`, ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get('q') || '';
    const filtered = defaultDocs.filter(
      d => d.title.toLowerCase().includes(q.toLowerCase()) || (d.content || '').toLowerCase().includes(q.toLowerCase())
    );
    return HttpResponse.json({
      items: filtered,
      total: filtered.length,
      page: 1,
      page_size: 20,
    });
  }),

  // 语义搜索
  http.post(`${BASE}/search/semantic`, async ({ request }) => {
    const body = await request.json() as { query?: string };
    // 简单模拟：标题含关键词的文档排前面
    const q = (body.query || '').toLowerCase();
    const results = [...defaultDocs]
      .filter(d => d.title.toLowerCase().includes(q) || (d.content || '').toLowerCase().includes(q));
    return HttpResponse.json(results);
  }),

  // 搜索建议/自动补全
  http.get(`${BASE}/search/suggestions`, ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get('q') || '').toLowerCase();
    const titles = defaultDocs
      .map(d => d.title)
      .filter(t => t.toLowerCase().includes(q))
      .slice(0, 10);
    return HttpResponse.json(titles);
  }),

  // 最近访问
  http.get(`${BASE}/search/recent`, () =>
    HttpResponse.json([
      defaultDocs[2],
      defaultDocs[1],
    ])
  ),

  // ─── AI ────────────────────────────────────────

  http.post(`${BASE}/ai/actions/ask`, async ({ request }) => {
    const body = await request.json() as { question?: string };
    return HttpResponse.json({ answer: `AI 回答：关于「${body.question}」的内容分析...` });
  }),

  // ─── 图谱 ──────────────────────────────────────

  // 默认图谱数据
  ...(() => {
    const defaultGraph = mockGraphData({
      nodes: [
        mockGraphNode({ id: 'doc-1', title: '机器学习入门', content_type: 'note' }),
        mockGraphNode({ id: 'doc-2', title: '深度学习笔记', content_type: 'note' }),
        mockGraphNode({ id: 'doc-3', title: 'Python 数据处理', content_type: 'markdown' }),
      ],
      edges: [
        mockKnowledgeEdge({ id: 'edge-1', source_id: 'doc-1', target_id: 'doc-2', relation_type: 'related_to', weight: 0.8 }),
        mockKnowledgeEdge({ id: 'edge-2', source_id: 'doc-2', target_id: 'doc-3', relation_type: 'depends_on', weight: 0.6 }),
      ],
    });

    return [
      // 完整图谱
      http.get(`${BASE}/graph`, () =>
        HttpResponse.json(defaultGraph)
      ),

      // 节点关联网络
      http.get(`${BASE}/graph/node/:documentId`, ({ params }) => {
        const { documentId } = params;
        const node = defaultGraph.nodes.find(n => n.id === documentId);
        if (!node) return HttpResponse.json({ detail: '文档不存在或无权访问' }, { status: 403 });
        const edges = defaultGraph.edges.filter(
          e => e.source_id === documentId || e.target_id === documentId
        );
        const connectedIds = new Set<string>();
        edges.forEach(e => { connectedIds.add(e.source_id); connectedIds.add(e.target_id); });
        const nodes = defaultGraph.nodes.filter(n => connectedIds.has(n.id));
        return HttpResponse.json({ nodes, edges });
      }),

      // 创建边
      http.post(`${BASE}/graph/edges`, async ({ request }) => {
        const body = await request.json() as { source_id: string; target_id: string; relation_type: string };
        const existing = defaultGraph.edges.find(
          e => e.source_id === body.source_id && e.target_id === body.target_id && e.relation_type === body.relation_type
        );
        if (existing) {
          return HttpResponse.json({ detail: '同样关系类型的边已存在于这两个文档之间' }, { status: 400 });
        }
        const newEdge = mockKnowledgeEdge({
          id: `edge-${defaultGraph.edges.length + 1}`,
          ...body,
          created_at: new Date().toISOString(),
        });
        defaultGraph.edges.push(newEdge);
        return HttpResponse.json(newEdge, { status: 201 });
      }),

      // 更新边
      http.put(`${BASE}/graph/edges/:id`, async ({ params, request }) => {
        const { id } = params;
        const body = await request.json() as Record<string, unknown>;
        const idx = defaultGraph.edges.findIndex(e => e.id === id);
        if (idx === -1) return HttpResponse.json({ detail: '关联不存在' }, { status: 404 });
        defaultGraph.edges[idx] = { ...defaultGraph.edges[idx], ...body };
        return HttpResponse.json(defaultGraph.edges[idx]);
      }),

      // 删除边
      http.delete(`${BASE}/graph/edges/:id`, ({ params }) => {
        const { id } = params;
        const idx = defaultGraph.edges.findIndex(e => e.id === id);
        if (idx === -1) return HttpResponse.json({ detail: '关联不存在' }, { status: 404 });
        defaultGraph.edges.splice(idx, 1);
        return new HttpResponse(null, { status: 204 });
      }),

      // 图谱统计
      http.get(`${BASE}/graph/stats`, () =>
        HttpResponse.json(mockGraphStats({
          node_count: defaultGraph.nodes.length,
          edge_count: defaultGraph.edges.length,
          density: defaultGraph.edges.length / (defaultGraph.nodes.length * (defaultGraph.nodes.length - 1)),
        }))
      ),

      // AI 自动发现关联
      http.post(`${BASE}/graph/auto-relate`, () =>
        HttpResponse.json({ created: 1, skipped: 0 })
      ),
    ];
  })(),

  // ─── 设置 ──────────────────────────────────────

  // 默认 Provider 数据
  ...(() => {
    const defaultProviders = [
      mockProviderResponse({ id: 'prov-1', name: 'OpenAI', provider_type: 'openai', is_chat_enabled: true, default_model: 'gpt-5.5' }),
      mockProviderResponse({ id: 'prov-2', name: 'DeepSeek', provider_type: 'deepseek', is_chat_enabled: false, is_embedding_enabled: true, default_embedding_model: 'text-embedding-3-small' }),
    ];

    return [
      http.get(`${BASE}/settings/ai/providers`, () =>
        HttpResponse.json([...defaultProviders])
      ),

      http.post(`${BASE}/settings/ai/providers`, async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        const provider = mockProviderResponse({
          id: `prov-${defaultProviders.length + 1}`,
          name: body.name as string,
          provider_type: body.provider_type as string,
          api_key_masked: body.api_key ? `****${(body.api_key as string).slice(-4)}` : null,
          created_at: new Date().toISOString(),
        });
        defaultProviders.push(provider);
        return HttpResponse.json(provider, { status: 201 });
      }),

      http.put(`${BASE}/settings/ai/providers/:id`, async ({ params, request }) => {
        const { id } = params;
        const body = await request.json() as Record<string, unknown>;
        const idx = defaultProviders.findIndex(p => p.id === id);
        if (idx === -1) return HttpResponse.json({ detail: 'Provider not found' }, { status: 404 });
        defaultProviders[idx] = { ...defaultProviders[idx], ...body };
        return HttpResponse.json(defaultProviders[idx]);
      }),

      http.delete(`${BASE}/settings/ai/providers/:id`, ({ params }) => {
        const { id } = params;
        const idx = defaultProviders.findIndex(p => p.id === id);
        if (idx === -1) return HttpResponse.json({ detail: 'Provider not found' }, { status: 404 });
        defaultProviders.splice(idx, 1);
        return new HttpResponse(null, { status: 204 });
      }),

      http.post(`${BASE}/settings/ai/providers/:id/test`, () =>
        HttpResponse.json({ success: true, message: 'OK', latency_ms: 100.0, models_count: 3 })
      ),

      http.get(`${BASE}/settings/ai/providers/:id/models`, () =>
        HttpResponse.json([
          { model_id: 'gpt-4', display_name: 'GPT-4', model_type: 'chat' },
          { model_id: 'text-embedding-3-small', display_name: 'Embedding V3 Small', model_type: 'embedding' },
        ])
      ),

      // 用户更新（ProfilePanel / AppearancePanel 使用）
      http.put(`${BASE}/auth/me`, async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json(mockUser({ ...body } as Partial<ReturnType<typeof mockUser>>));
      }),

      // 修改密码（SecurityPanel 使用）
      http.post(`${BASE}/auth/change-password`, () =>
        HttpResponse.json({ detail: '密码修改成功' })
      ),
    ];
  })(),

  // ─── 协作 ──────────────────────────────────────

  ...(() => {
    const defaultShares = [
      mockDocumentShare({ id: 'share-1', document_id: 'doc-shared-1', shared_with: 'u-1', shared_with_username: 'target_user', permission: 'edit' }),
      mockDocumentShare({ id: 'share-2', document_id: 'doc-shared-2', shared_with: 'u-1', shared_with_username: 'another_user', permission: 'view' }),
    ];
    const defaultShareDocs = [
      mockDocument({ id: 'doc-shared-1', title: '被分享的文档1', shared_by_username: 'alice', shared_permission: 'edit' }),
      mockDocument({ id: 'doc-shared-2', title: '被分享的文档2', shared_by_username: 'bob', shared_permission: 'view' }),
    ];
    const defaultComments = [
      mockComment({
        id: 'comment-1', document_id: 'doc-1', content: '这是一条评论',
        user: { id: 'u-1', username: 'testuser', avatar_url: null },
        created_at: '2026-06-10T10:00:00Z',
      }),
      mockComment({
        id: 'comment-2', document_id: 'doc-1', parent_id: 'comment-1', content: '这是回复',
        user: { id: 'u-other', username: 'other_user', avatar_url: null },
        created_at: '2026-06-10T10:05:00Z',
      }),
    ];
    const defaultUsers = [
      mockUserSearchResult({ id: 'u-search-1', username: 'alice' }),
      mockUserSearchResult({ id: 'u-search-2', username: 'bob' }),
    ];

    return [
      // 分享给我的文档列表
      http.get(`${BASE}/collaboration/shares/shared-with-me`, () =>
        HttpResponse.json(mockDocumentListResponse({
          total: defaultShareDocs.length,
          items: defaultShareDocs,
        }))
      ),

      // 用户搜索
      http.get(`${BASE}/auth/users/search`, ({ request }) => {
        const url = new URL(request.url);
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const filtered = q
          ? defaultUsers.filter((u) => u.username.toLowerCase().includes(q))
          : defaultUsers;
        return HttpResponse.json(filtered);
      }),

      // 创建分享
      http.post(`${BASE}/collaboration/shares`, async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json(mockDocumentShare({
          id: `share-${defaultShares.length + 1}`,
          document_id: body.document_id as string,
          shared_with: body.shared_with as string,
          permission: body.permission as DocumentShare['permission'],
          expires_at: (body.expires_at as string) || null,
        }), { status: 201 });
      }),

      // 文档分享列表
      http.get(`${BASE}/collaboration/shares/document/:docId`, () =>
        HttpResponse.json([...defaultShares])
      ),

      // 修改分享
      http.put(`${BASE}/collaboration/shares/:id`, async ({ params, request }) => {
        const { id } = params;
        const body = await request.json() as Record<string, unknown>;
        const idx = defaultShares.findIndex((s) => s.id === id);
        if (idx === -1) return HttpResponse.json({ detail: 'Share not found' }, { status: 404 });
        defaultShares[idx] = { ...defaultShares[idx], ...body } as DocumentShare;
        return HttpResponse.json(defaultShares[idx]);
      }),

      // 取消分享
      http.delete(`${BASE}/collaboration/shares/:id`, ({ params }) => {
        const { id } = params;
        const idx = defaultShares.findIndex((s) => s.id === id);
        if (idx === -1) return HttpResponse.json({ detail: 'Share not found' }, { status: 404 });
        defaultShares.splice(idx, 1);
        return new HttpResponse(null, { status: 204 });
      }),

      // 文档评论列表（嵌套结构）
      http.get(`${BASE}/collaboration/comments/:docId`, () =>
        HttpResponse.json([...defaultComments])
      ),

      // 添加评论
      http.post(`${BASE}/collaboration/comments`, async ({ request }) => {
        const body = await request.json() as { document_id: string; content: string; parent_id?: string };
        return HttpResponse.json(mockComment({
          id: `comment-${defaultComments.length + 1}`,
          document_id: body.document_id,
          content: body.content,
          parent_id: body.parent_id || null,
          created_at: new Date().toISOString(),
        }), { status: 201 });
      }),

      // 编辑评论
      http.put(`${BASE}/collaboration/comments/:id`, async ({ params, request }) => {
        const { id } = params;
        const body = await request.json() as { content: string };
        const idx = defaultComments.findIndex((c) => c.id === id);
        if (idx === -1) return HttpResponse.json({ detail: 'Comment not found' }, { status: 404 });
        defaultComments[idx] = {
          ...defaultComments[idx],
          content: body.content,
          updated_at: new Date().toISOString(),
        };
        return HttpResponse.json(defaultComments[idx]);
      }),

      // 删除评论
      http.delete(`${BASE}/collaboration/comments/:id`, ({ params }) => {
        const { id } = params;
        const idx = defaultComments.findIndex((c) => c.id === id);
        if (idx === -1) return HttpResponse.json({ detail: 'Comment not found' }, { status: 404 });
        defaultComments.splice(idx, 1);
        return new HttpResponse(null, { status: 204 });
      }),
    ];
  })(),
];
