import apiClient from './client';
import type {
  Document,
  DocumentCreate,
  DocumentUpdate,
  DocumentListResponse,
  DocumentVersion,
} from '../types';
import type { PaginationParams } from '../types';

export interface DocumentListParams extends PaginationParams {
  content_type?: string;
  tag?: string;
  search?: string;
}

export const documentsApi = {
  list(params?: DocumentListParams): Promise<DocumentListResponse> {
    return apiClient.get('/documents', { params }).then((res) => res.data);
  },

  create(data: DocumentCreate): Promise<Document> {
    return apiClient.post('/documents', data).then((res) => res.data);
  },

  get(id: string): Promise<Document> {
    return apiClient.get(`/documents/${id}`).then((res) => res.data);
  },

  update(id: string, data: DocumentUpdate): Promise<Document> {
    return apiClient.put(`/documents/${id}`, data).then((res) => res.data);
  },

  delete(id: string): Promise<void> {
    return apiClient.delete(`/documents/${id}`);
  },

  tree(): Promise<Document[]> {
    return apiClient.get('/documents/tree').then((res) => res.data);
  },

  versions(documentId: string): Promise<DocumentVersion[]> {
    return apiClient.get(`/documents/${documentId}/versions`).then((res) => res.data);
  },

  version(documentId: string, versionNumber: number): Promise<DocumentVersion> {
    return apiClient.get(`/documents/${documentId}/versions/${versionNumber}`).then((res) => res.data);
  },

  toggleFavorite(id: string): Promise<{ favorited: boolean }> {
    return apiClient.post(`/documents/${id}/favorite`).then((res) => res.data);
  },
};
