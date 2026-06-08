import apiClient from './client';
import type { SearchResult, SemanticSearchRequest, Document } from '../types';

export const searchApi = {
  fulltext(query: string, params?: { page?: number; page_size?: number; content_type?: string }): Promise<SearchResult> {
    return apiClient.get('/search', { params: { q: query, ...params } }).then((res) => res.data);
  },

  semantic(data: SemanticSearchRequest): Promise<SearchResult> {
    return apiClient.post('/search/semantic', data).then((res) => res.data);
  },

  suggestions(query: string): Promise<string[]> {
    return apiClient.get('/search/suggestions', { params: { q: query } }).then((res) => res.data);
  },

  recent(params?: { page?: number; page_size?: number }): Promise<Document[]> {
    return apiClient.get('/search/recent', { params }).then((res) => res.data);
  },
};
