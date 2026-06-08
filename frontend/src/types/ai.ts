// AI 相关类型

export interface AIConversation {
  id: string;
  user_id: string;
  title: string | null;
  provider_id: string | null;
  model_name: string | null;
  created_at: string | null;
}

export interface ConversationCreate {
  title?: string;
  provider_id?: string;
  model_name?: string;
}

export interface AIMessage {
  id: string;
  conversation_id: string;
  role: 'system' | 'user' | 'assistant';
  content: string | null;
  tokens_used: number | null;
  created_at: string | null;
}

export interface AIActionRequest {
  document_id: string;
}

export interface AICompareRequest {
  document_id_a: string;
  document_id_b: string;
}

export interface AIProvider {
  id: string;
  name: string;
  provider_type: string;
  api_key_masked: string | null;
  base_url: string | null;
  is_enabled: boolean;
  default_model: string | null;
  temperature: number | null;
  max_tokens: number | null;
  created_at: string | null;
}

export interface AIProviderModel {
  id: string;
  provider_id: string;
  model_id: string;
  display_name: string;
  model_type: 'chat' | 'embedding' | 'multimodal';
  is_available: boolean;
}
