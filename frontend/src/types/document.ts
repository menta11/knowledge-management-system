// 文档相关类型

import type { Tag } from './tag';

export interface Document {
  id: string;
  owner_id: string;
  title: string;
  content: string | null;
  content_type: 'note' | 'ai_chat' | 'markdown' | 'rich_text';
  summary: string | null;
  parent_id: string | null;
  is_public: boolean;
  version: number;
  is_favorited: boolean;
  viewed_at: string | null;
  shared_by_username: string | null;
  shared_permission: 'view' | 'comment' | 'edit' | 'admin' | null;
  created_at: string | null;
  updated_at: string | null;
  tags: Tag[];
}

export interface DocumentCreate {
  title: string;
  content?: string;
  content_type?: 'note' | 'ai_chat' | 'markdown' | 'rich_text';
  parent_id?: string;
  is_public?: boolean;
}

export interface DocumentUpdate {
  title?: string;
  content?: string;
  summary?: string;
  is_public?: boolean;
}

export interface DocumentListResponse {
  total: number;
  items: Document[];
  page: number;
  page_size: number;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version_number: number;
  title: string | null;
  content: string | null;
  change_summary: string | null;
  created_by: string | null;
  created_by_username: string | null;
  created_at: string | null;
}

export interface DocumentImportResponse {
  document: Document;
  tags: string[];
  tag_status: 'generated' | 'skipped';
  message: string | null;
}
