import type { User, Document, Tag, DocumentVersion, DocumentImportResponse, ProviderResponse } from '../src/types';
import type { DocumentShare, Comment, UserSearchResult } from '../src/types/collaboration';
import type { GraphNode, KnowledgeEdge, GraphData, GraphStats } from '../src/types/graph';

// ─── 用户 ────────────────────────────────────────

/**
 * 创建模拟用户数据
 */
export function mockUser(overrides?: Partial<User>): User {
  return {
    id: 'u-1',
    username: 'testuser',
    email: 'test@test.com',
    avatar_url: null,
    is_active: true,
    preferences: {},
    created_at: '2026-06-10T00:00:00Z',
    ...overrides,
  };
}

/**
 * 创建模拟 Token 响应
 */
export function mockTokenResponse(overrides?: {
  access_token?: string;
  refresh_token?: string;
  token_type?: string;
}) {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer' as const,
    ...overrides,
  };
}

/**
 * 创建模拟登录请求
 */
export function mockLoginRequest(overrides?: { username?: string; password?: string }) {
  return {
    username: 'testuser',
    password: 'Test@123456',
    ...overrides,
  };
}

/**
 * 创建模拟注册请求
 */
export function mockRegisterRequest(overrides?: {
  username?: string;
  email?: string;
  password?: string;
}) {
  return {
    username: 'newuser',
    email: 'new@test.com',
    password: 'Test@123456',
    ...overrides,
  };
}

// ─── 文档 ────────────────────────────────────────

/**
 * 创建模拟文档数据
 */
export function mockDocument(overrides?: Partial<Document> & { _favorited?: boolean }): Document & { _favorited?: boolean } {
  return {
    id: 'doc-1',
    owner_id: 'u-1',
    title: '测试文档',
    content: '<p>这是测试内容</p>',
    content_type: 'note',
    summary: '文档摘要',
    parent_id: null,
    is_public: false,
    version: 1,
    created_at: '2026-06-10T10:00:00Z',
    updated_at: '2026-06-10T12:00:00Z',
    tags: [],
    _favorited: false,
    ...overrides,
  };
}

/**
 * 创建模拟文档列表响应
 */
export function mockDocumentListResponse(overrides?: {
  total?: number;
  items?: Document[];
  page?: number;
  page_size?: number;
}) {
  return {
    total: 0,
    items: [],
    page: 1,
    page_size: 20,
    ...overrides,
  };
}

/**
 * 创建模拟文档版本
 */
export function mockDocumentVersion(overrides?: Partial<DocumentVersion>): DocumentVersion {
  return {
    id: 'ver-1',
    document_id: 'doc-1',
    version_number: 1,
    title: '测试文档',
    content: '<p>版本内容</p>',
    change_summary: '初始版本',
    created_by: 'u-1',
    created_at: '2026-06-10T10:00:00Z',
    ...overrides,
  };
}

/**
 * 创建模拟文档导入响应
 */
export function mockDocumentImportResponse(overrides?: Partial<DocumentImportResponse>): DocumentImportResponse {
  return {
    document: mockDocument({ title: 'imported.md', content_type: 'markdown' }),
    tags: ['Python', '测试'],
    tag_status: 'generated',
    message: null,
    ...overrides,
  };
}

// ─── 设置（AI Provider）───────────────────────────

/**
 * 创建模拟 Provider 响应
 */
export function mockProviderResponse(overrides?: Partial<ProviderResponse>): ProviderResponse {
  return {
    id: 'prov-1',
    name: 'Test Provider',
    provider_type: 'openai',
    api_key_masked: '****7890',
    base_url: 'https://api.openai.com/v1',
    is_chat_enabled: true,
    is_embedding_enabled: false,
    default_model: 'gpt-4',
    default_embedding_model: null,
    temperature: 0.7,
    max_tokens: 4096,
    created_at: '2026-06-10T10:00:00Z',
    ...overrides,
  };
}

// ─── 标签 ────────────────────────────────────────

/**
 * 创建模拟标签数据
 */
export function mockTag(overrides?: Partial<Tag>): Tag {
  return {
    id: 'tag-1',
    name: '测试标签',
    color: 'blue',
    description: null,
    usage_count: 5,
    created_at: '2026-06-10T00:00:00Z',
    ...overrides,
  };
}

// ─── 图谱 ────────────────────────────────────────

/**
 * 创建模拟图谱节点
 */
export function mockGraphNode(overrides?: Partial<GraphNode>): GraphNode {
  return {
    id: 'doc-1',
    title: '测试文档',
    content_type: 'note',
    ...overrides,
  };
}

/**
 * 创建模拟图谱边
 */
export function mockKnowledgeEdge(overrides?: Partial<KnowledgeEdge>): KnowledgeEdge {
  return {
    id: 'edge-1',
    source_id: 'doc-1',
    target_id: 'doc-2',
    relation_type: 'related_to',
    weight: 1.0,
    description: null,
    created_at: '2026-06-10T10:00:00Z',
    ...overrides,
  };
}

/**
 * 创建模拟图谱数据
 */
export function mockGraphData(overrides?: Partial<GraphData>): GraphData {
  return {
    nodes: [
      mockGraphNode({ id: 'doc-1', title: '文档A' }),
      mockGraphNode({ id: 'doc-2', title: '文档B' }),
    ],
    edges: [
      mockKnowledgeEdge({ id: 'edge-1', source_id: 'doc-1', target_id: 'doc-2', relation_type: 'related_to', weight: 0.8 }),
    ],
    ...overrides,
  };
}

/**
 * 创建模拟图谱统计
 */
export function mockGraphStats(overrides?: Partial<GraphStats>): GraphStats {
  return {
    node_count: 2,
    edge_count: 1,
    density: 0.5,
    ...overrides,
  };
}

// ─── 协作（分享 / 评论） ─────────────────────────

/**
 * 创建模拟 DocumentShare
 */
export function mockDocumentShare(overrides?: Partial<DocumentShare>): DocumentShare {
  return {
    id: 'share-1',
    document_id: 'doc-1',
    shared_by: 'u-1',
    shared_with: 'u-2',
    permission: 'view',
    document_title: '协作测试文档',
    shared_by_username: 'owner_user',
    shared_with_username: 'target_user',
    expires_at: null,
    created_at: '2026-06-10T10:00:00Z',
    ...overrides,
  };
}

/**
 * 创建模拟 Comment（含 user 嵌套对象 + 默认空 replies）
 */
export function mockComment(overrides?: Partial<Comment>): Comment {
  return {
    id: 'comment-1',
    document_id: 'doc-1',
    user_id: 'u-1',
    parent_id: null,
    content: '测试评论内容',
    user: {
      id: 'u-1',
      username: 'commenter',
      avatar_url: null,
    },
    created_at: '2026-06-10T10:00:00Z',
    updated_at: null,
    replies: [],
    ...overrides,
  };
}

/**
 * 创建模拟用户搜索结果
 */
export function mockUserSearchResult(overrides?: Partial<UserSearchResult>): UserSearchResult {
  return {
    id: 'u-search-1',
    username: 'searched_user',
    avatar_url: null,
    ...overrides,
  };
}
