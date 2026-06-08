// 搜索相关类型

import type { Document } from './document';

export interface SearchResult {
  items: Document[];
  total: number;
  page: number;
  page_size: number;
}

export interface SemanticSearchRequest {
  query: string;
  top_k?: number;
}
