import apiClient from './client';
import type {
  Document,
  DocumentCreate,
  DocumentUpdate,
  DocumentListResponse,
  DocumentVersion,
  DocumentImportResponse,
} from '../types';
import type { PaginationParams } from '../types';

export interface DocumentListParams extends PaginationParams {
  content_type?: string;
  tag?: string;
  search?: string;
  favorited?: boolean;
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

  addTag(docId: string, tagId: string): Promise<Document> {
    return apiClient.post(`/documents/${docId}/tags`, { tag_id: tagId }).then((res) => res.data);
  },

  removeTag(docId: string, tagId: string): Promise<Document> {
    return apiClient.delete(`/documents/${docId}/tags/${tagId}`).then((res) => res.data);
  },

  import(file: File, opts?: { title?: string; parent_id?: string }): Promise<DocumentImportResponse> {
    const form = new FormData();
    form.append('file', file);
    if (opts?.title) form.append('title', opts.title);
    if (opts?.parent_id) form.append('parent_id', opts.parent_id);
    return apiClient.post('/documents/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((res) => res.data);
  },
};
