// 知识图谱相关类型

export interface KnowledgeEdge {
  id: string;
  source_id: string;
  target_id: string;
  relation_type: 'related_to' | 'depends_on' | 'derived_from' | 'contradicts' | 'supports';
  weight: number | null;
  description: string | null;
  created_at: string | null;
}

export interface EdgeCreate {
  source_id: string;
  target_id: string;
  relation_type: string;
  weight?: number;
  description?: string;
}

export interface EdgeUpdate {
  relation_type?: string;
  weight?: number;
  description?: string;
}

export interface GraphNode {
  id: string;
  title: string;
  content_type: string;
  [key: string]: unknown;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: KnowledgeEdge[];
}

export interface GraphStats {
  node_count: number;
  edge_count: number;
  density: number;
}
