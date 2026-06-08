// 认证相关类型

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface ChangePasswordRequest {
  old_password: string;
  new_password: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  avatar_url: string | null;
  is_active: boolean;
  preferences: Record<string, unknown>;
  created_at: string | null;
}

export interface UserUpdateRequest {
  username?: string;
  email?: string;
  avatar_url?: string;
  preferences?: Record<string, unknown>;
}
