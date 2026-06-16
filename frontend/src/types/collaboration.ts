// 协作相关类型

export interface DocumentShare {
  id: string;
  document_id: string;
  shared_by: string;
  shared_with: string;
  permission: 'view' | 'comment' | 'edit' | 'admin';
  document_title: string;
  shared_by_username: string;
  shared_with_username: string;
  expires_at: string | null;
  created_at: string | null;
}

export interface ShareCreate {
  document_id: string;
  shared_with: string;
  permission: 'view' | 'comment' | 'edit' | 'admin';
  expires_at?: string;
}

export interface ShareUpdate {
  permission?: 'view' | 'comment' | 'edit' | 'admin';
  expires_at?: string;
}

export interface CommentUser {
  id: string;
  username: string;
  avatar_url: string | null;
}

export interface Comment {
  id: string;
  document_id: string;
  user_id: string;
  parent_id: string | null;
  content: string | null;
  user: CommentUser | null;
  created_at: string | null;
  updated_at: string | null;
  replies: Comment[];
}

export interface CommentCreate {
  document_id: string;
  content: string;
  parent_id?: string;
}

export interface CommentUpdate {
  content: string;
}

export interface UserSearchResult {
  id: string;
  username: string;
  avatar_url: string | null;
}
