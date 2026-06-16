import apiClient from './client';
import type {
  DocumentShare,
  ShareCreate,
  ShareUpdate,
  Comment,
  CommentCreate,
  CommentUpdate,
  UserSearchResult,
  DocumentListResponse,
} from '../types';

export const collaborationApi = {
  // 分享
  share(data: ShareCreate): Promise<DocumentShare> {
    return apiClient.post('/collaboration/shares', data).then((res) => res.data);
  },

  listShares(documentId: string): Promise<DocumentShare[]> {
    return apiClient.get(`/collaboration/shares/document/${documentId}`).then((res) => res.data);
  },

  updateShare(shareId: string, data: ShareUpdate): Promise<DocumentShare> {
    return apiClient.put(`/collaboration/shares/${shareId}`, data).then((res) => res.data);
  },

  removeShare(shareId: string): Promise<void> {
    return apiClient.delete(`/collaboration/shares/${shareId}`);
  },

  sharedWithMe(params?: { page?: number; page_size?: number }): Promise<DocumentListResponse> {
    return apiClient.get('/collaboration/shares/shared-with-me', { params }).then((res) => res.data);
  },

  // 用户搜索
  searchUsers(q: string, limit?: number): Promise<UserSearchResult[]> {
    return apiClient.get('/auth/users/search', { params: { q, limit: limit || 10 } }).then((res) => res.data);
  },

  // 评论
  comments(documentId: string): Promise<Comment[]> {
    return apiClient.get(`/collaboration/comments/${documentId}`).then((res) => res.data);
  },

  addComment(data: CommentCreate): Promise<Comment> {
    return apiClient.post('/collaboration/comments', data).then((res) => res.data);
  },

  updateComment(commentId: string, data: CommentUpdate): Promise<Comment> {
    return apiClient.put(`/collaboration/comments/${commentId}`, data).then((res) => res.data);
  },

  deleteComment(commentId: string): Promise<void> {
    return apiClient.delete(`/collaboration/comments/${commentId}`);
  },
};
