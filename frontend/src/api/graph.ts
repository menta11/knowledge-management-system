import apiClient from './client';
import type { GraphData, KnowledgeEdge, EdgeCreate, EdgeUpdate, GraphStats } from '../types';

export const graphApi = {
  getFullGraph(): Promise<GraphData> {
    return apiClient.get('/graph').then((res) => res.data);
  },

  getNodeDetail(documentId: string): Promise<GraphData> {
    return apiClient.get(`/graph/node/${documentId}`).then((res) => res.data);
  },

  createEdge(data: EdgeCreate): Promise<KnowledgeEdge> {
    return apiClient.post('/graph/edges', data).then((res) => res.data);
  },

  updateEdge(id: string, data: EdgeUpdate): Promise<KnowledgeEdge> {
    return apiClient.put(`/graph/edges/${id}`, data).then((res) => res.data);
  },

  deleteEdge(id: string): Promise<void> {
    return apiClient.delete(`/graph/edges/${id}`);
  },

  stats(): Promise<GraphStats> {
    return apiClient.get('/graph/stats').then((res) => res.data);
  },

  autoRelate(): Promise<{ created: number; skipped: number }> {
    return apiClient.post('/graph/auto-relate').then((res) => res.data);
  },
};
