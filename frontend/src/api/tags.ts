import apiClient from './client';
import type { Tag, TagCreate, TagUpdate, DocumentListResponse } from '../types';

export const tagsApi = {
  list(): Promise<Tag[]> {
    return apiClient.get('/tags').then((res) => res.data);
  },

  create(data: TagCreate): Promise<Tag> {
    return apiClient.post('/tags', data).then((res) => res.data);
  },

  update(id: string, data: TagUpdate): Promise<Tag> {
    return apiClient.put(`/tags/${id}`, data).then((res) => res.data);
  },

  delete(id: string): Promise<void> {
    return apiClient.delete(`/tags/${id}`);
  },

  getDocumentsByTag(tagId: string): Promise<DocumentListResponse> {
    return apiClient.get(`/tags/${tagId}/documents`).then((res) => res.data);
  },
};
