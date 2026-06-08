import apiClient from './client';
import type {
  LoginRequest,
  RegisterRequest,
  TokenResponse,
  ChangePasswordRequest,
  User,
  UserUpdateRequest,
} from '../types';

export const authApi = {
  login(data: LoginRequest): Promise<TokenResponse> {
    return apiClient.post('/auth/login', data).then((res) => res.data);
  },

  register(data: RegisterRequest): Promise<User> {
    return apiClient.post('/auth/register', data).then((res) => res.data);
  },

  refreshToken(refreshToken: string): Promise<TokenResponse> {
    return apiClient.post('/auth/refresh', { refresh_token: refreshToken }).then((res) => res.data);
  },

  getMe(): Promise<User> {
    return apiClient.get('/auth/me').then((res) => res.data);
  },

  updateMe(data: UserUpdateRequest): Promise<User> {
    return apiClient.put('/auth/me', data).then((res) => res.data);
  },

  changePassword(data: ChangePasswordRequest): Promise<{ message: string }> {
    return apiClient.post('/auth/change-password', data).then((res) => res.data);
  },
};
