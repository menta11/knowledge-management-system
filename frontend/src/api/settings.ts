import apiClient from './client';
import type { ProviderCreate, ProviderUpdate, ProviderResponse, TestConnectionResult } from '../types';

export const settingsApi = {
  listProviders(): Promise<ProviderResponse[]> {
    return apiClient.get('/settings/ai/providers').then((res) => res.data);
  },

  createProvider(data: ProviderCreate): Promise<ProviderResponse> {
    return apiClient.post('/settings/ai/providers', data).then((res) => res.data);
  },

  updateProvider(id: string, data: ProviderUpdate): Promise<ProviderResponse> {
    return apiClient.put(`/settings/ai/providers/${id}`, data).then((res) => res.data);
  },

  deleteProvider(id: string): Promise<void> {
    return apiClient.delete(`/settings/ai/providers/${id}`);
  },

  testConnection(id: string): Promise<TestConnectionResult> {
    return apiClient.post(`/settings/ai/providers/${id}/test`).then((res) => res.data);
  },

  fetchModels(id: string): Promise<unknown[]> {
    return apiClient.get(`/settings/ai/providers/${id}/models`).then((res) => res.data);
  },
};
