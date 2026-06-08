import { create } from 'zustand';
import { documentsApi, type DocumentListParams } from '../api/documents';
import type { Document, DocumentCreate, DocumentListResponse } from '../types';

interface DocumentFilters {
  content_type?: string;
  tag?: string;
  search?: string;
}

interface DocumentState {
  documents: Document[];
  total: number;
  loading: boolean;
  filters: DocumentFilters;
  page: number;
  pageSize: number;
  viewMode: 'list' | 'grid';

  fetchDocuments: () => Promise<void>;
  setFilters: (filters: Partial<DocumentFilters>) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setViewMode: (mode: 'list' | 'grid') => void;
  createDocument: (data: DocumentCreate) => Promise<Document>;
  deleteDocument: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documents: [],
  total: 0,
  loading: false,
  filters: {},
  page: 1,
  pageSize: 20,
  viewMode: 'list',

  fetchDocuments: async () => {
    set({ loading: true });
    try {
      const { filters, page, pageSize } = get();
      const params: DocumentListParams = {
        page,
        page_size: pageSize,
        sort_by: 'updated_at',
        order: 'desc',
      };
      if (filters.content_type) params.content_type = filters.content_type;
      if (filters.tag) params.tag = filters.tag;
      if (filters.search) {
        // 搜索使用 search API，这里暂用 title 模糊匹配
        // 后续可切换到 searchApi.fulltext
      }

      const res: DocumentListResponse = await documentsApi.list(params);
      set({ documents: res.items, total: res.total, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  setFilters: (filters) => {
    set((state) => ({
      filters: { ...state.filters, ...filters },
      page: 1, // 筛选变化时重置到第一页
    }));
    // 异步刷新数据
    setTimeout(() => get().fetchDocuments(), 0);
  },

  setPage: (page) => {
    set({ page });
    setTimeout(() => get().fetchDocuments(), 0);
  },

  setPageSize: (pageSize) => {
    set({ pageSize, page: 1 });
    setTimeout(() => get().fetchDocuments(), 0);
  },

  setViewMode: (viewMode) => set({ viewMode }),

  createDocument: async (data) => {
    const doc = await documentsApi.create(data);
    // 刷新列表
    await get().fetchDocuments();
    return doc;
  },

  deleteDocument: async (id) => {
    await documentsApi.delete(id);
    await get().fetchDocuments();
  },

  toggleFavorite: async (id) => {
    await documentsApi.toggleFavorite(id);
    // 不重新拉取整个列表，仅标记本地状态
    set((state) => ({
      documents: state.documents.map((d) =>
        d.id === id ? { ...d, _favorited: !(d as Document & { _favorited?: boolean })._favorited } : d
      ),
    }));
  },
}));
