import apiClient from './client';
import type {
  AIConversation,
  ConversationCreate,
  AIMessage,
  AIActionRequest,
  AICompareRequest,
} from '../types';

export const aiApi = {
  conversations(): Promise<AIConversation[]> {
    return apiClient.get('/ai/conversations').then((res) => res.data);
  },

  createConversation(data?: ConversationCreate): Promise<AIConversation> {
    return apiClient.post('/ai/conversations', data).then((res) => res.data);
  },

  deleteConversation(id: string): Promise<void> {
    return apiClient.delete(`/ai/conversations/${id}`);
  },

  messages(conversationId: string): Promise<AIMessage[]> {
    return apiClient.get(`/ai/conversations/${conversationId}/messages`).then((res) => res.data);
  },

  sendMessage(conversationId: string, content: string, documentId?: string): Promise<AIMessage> {
    return apiClient
      .post(`/ai/conversations/${conversationId}/messages`, {
        content,
        document_id: documentId || undefined,
      })
      .then((res) => res.data);
  },

  saveMessages(conversationId: string, messages: { role: string; content: string }[]): Promise<AIMessage[]> {
    return apiClient
      .post(`/ai/conversations/${conversationId}/messages/batch`, { messages })
      .then((res) => res.data);
  },

  summarize(data: AIActionRequest): Promise<{ summary: string }> {
    return apiClient.post('/ai/actions/summarize', data).then((res) => res.data);
  },

  generateTags(data: AIActionRequest): Promise<{ tags: string[] }> {
    return apiClient.post('/ai/actions/tags', data).then((res) => res.data);
  },

  compare(data: AICompareRequest): Promise<{ comparison: string }> {
    return apiClient.post('/ai/actions/compare', data).then((res) => res.data);
  },

  findRelated(data: AIActionRequest): Promise<{ related: unknown[] }> {
    return apiClient.post('/ai/actions/relate', data).then((res) => res.data);
  },

  ask(data: { document_id: string; question: string }): Promise<{ answer: string }> {
    return apiClient.post('/ai/actions/ask', data).then((res) => res.data);
  },

  models(): Promise<unknown[]> {
    return apiClient.get('/ai/models').then((res) => res.data);
  },
};
