// 标签相关类型

export interface Tag {
  id: string;
  name: string;
  color: string | null;
  description: string | null;
  usage_count: number;
  created_at: string | null;
}

export interface TagCreate {
  name: string;
  color?: string;
  description?: string;
}

export interface TagUpdate {
  name?: string;
  color?: string;
  description?: string;
}
