import apiClient from '@/lib/axios';
import type { ApiResponse, User } from '@/types';

export type HomeScreen = 'overview' | 'split';
export interface UserPreferences {
  /** Which part of the app opens first after sign-in */
  homeScreen: HomeScreen;
}

export const userService = {
  async updateProfile(data: { name?: string }): Promise<User> {
    const res = await apiClient.patch<ApiResponse<User>>('/users/me', data);
    return res.data.data;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.post('/users/me/change-password', { currentPassword, newPassword });
  },

  /** `token` lets the sign-in page ask before the token is stored. */
  async getPreferences(token?: string): Promise<UserPreferences> {
    const res = await apiClient.get<ApiResponse<UserPreferences>>(
      '/users/me/preferences',
      token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    );
    return res.data.data;
  },

  async updatePreferences(prefs: UserPreferences): Promise<UserPreferences> {
    const res = await apiClient.put<ApiResponse<UserPreferences>>('/users/me/preferences', prefs);
    return res.data.data;
  },

  async changeEmail(newEmail: string, password: string): Promise<User> {
    const res = await apiClient.post<ApiResponse<User>>('/users/me/change-email', { newEmail, password });
    return res.data.data;
  },
};
