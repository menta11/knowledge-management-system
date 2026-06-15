// 设置相���类型

export interface ProviderCreate {
  name: string;
  provider_type: string;
  api_key?: string;
  base_url?: string;
  default_model?: string;
  default_embedding_model?: string;
  temperature?: number;
  max_tokens?: number;
}

export interface ProviderUpdate {
  name?: string;
  api_key?: string;
  base_url?: string;
  is_chat_enabled?: boolean;
  is_embedding_enabled?: boolean;
  default_model?: string;
  default_embedding_model?: string;
  temperature?: number;
  max_tokens?: number;
}

export interface ProviderResponse {
  id: string;
  name: string;
  provider_type: string;
  api_key_masked: string | null;
  base_url: string | null;
  is_chat_enabled: boolean;
  is_embedding_enabled: boolean;
  default_model: string | null;
  default_embedding_model: string | null;
  temperature: number | null;
  max_tokens: number | null;
  created_at: string | null;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  latency_ms: number | null;
  models_count: number | null;
}
