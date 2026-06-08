// 协作相关类型

export interface DocumentShare {
  id: string;
  document_id: string;
  shared_by: string;
  shared_with: string;
  permission: 'view' | 'comment' | 'edit' | 'admin';
  expires_at: string | null;
  created_at: string | null;
}

export interface ShareCreate {
  document_id: string;
  shared_with: string;
  permission: string;
  expires_at?: string;
}

export interface ShareUpdate {
  permission?: string;
  expires_at?: string;
}

export interface Comment {
  id: string;
  document_id: string;
  user_id: string;
  parent_id: string | null;
  content: string | null;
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
