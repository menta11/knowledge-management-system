import { create } from 'zustand';
import { authApi } from '../api/auth';
import { setTokens, clearTokens } from '../api/client';
import type { User, LoginRequest, RegisterRequest, UserUpdateRequest, ChangePasswordRequest } from '../types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;

  login: (data: LoginRequest) => Promise<void>;
  register: (data: RegisterRequest) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
  updateUser: (data: UserUpdateRequest) => Promise<void>;
  changePassword: (data: ChangePasswordRequest) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: !!localStorage.getItem('access_token'),
  loading: false,

  login: async (data) => {
    set({ loading: true });
    try {
      const tokenResponse = await authApi.login(data);
      setTokens(tokenResponse.access_token, tokenResponse.refresh_token);
      const user = await authApi.getMe();
      set({ user, isAuthenticated: true, loading: false });
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  register: async (data) => {
    set({ loading: true });
    try {
      await authApi.register(data);
      // 注册成功后自动登录
      const tokenResponse = await authApi.login({
        username: data.username,
        password: data.password,
      });
      setTokens(tokenResponse.access_token, tokenResponse.refresh_token);
      const user = await authApi.getMe();
      set({ user, isAuthenticated: true, loading: false });
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  logout: () => {
    clearTokens();
    set({ user: null, isAuthenticated: false });
  },

  loadUser: async () => {
    try {
      const user = await authApi.getMe();
      set({ user, isAuthenticated: true });
    } catch {
      clearTokens();
      set({ user: null, isAuthenticated: false });
    }
  },

  updateUser: async (data) => {
    const user = await authApi.updateMe(data);
    set({ user });
  },

  changePassword: async (data) => {
    await authApi.changePassword(data);
  },
}));
