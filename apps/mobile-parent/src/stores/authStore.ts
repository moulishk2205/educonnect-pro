import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { MMKV } from 'react-native-mmkv';
import axios from 'axios';
import { API_URL } from '../constants/theme';

const storage = new MMKV({ id: 'auth-store' });

const mmkvStorage = {
  getItem: (key: string) => storage.getString(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
};

export interface AuthUser {
  id: string;
  email?: string;
  phone?: string;
  role: string;
  schoolId: string;
}

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  schoolCode: string | null;
  isAuthenticated: boolean;

  setAuth: (token: string, user: AuthUser, schoolCode: string) => void;
  clearAuth: () => void;
  refreshToken: () => Promise<boolean>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      schoolCode: null,
      isAuthenticated: false,

      setAuth: (accessToken, user, schoolCode) => {
        set({ accessToken, user, schoolCode, isAuthenticated: true });
        // Set default Authorization header for all axios requests
        axios.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
      },

      clearAuth: () => {
        set({ accessToken: null, user: null, schoolCode: null, isAuthenticated: false });
        delete axios.defaults.headers.common['Authorization'];
      },

      refreshToken: async () => {
        try {
          const { data } = await axios.post(`${API_URL}/auth/refresh`, {}, { withCredentials: true });
          const { accessToken } = data.data;
          set({ accessToken });
          axios.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
          return true;
        } catch {
          get().clearAuth();
          return false;
        }
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => mmkvStorage),
      partialize: (state) => ({ user: state.user, schoolCode: state.schoolCode, isAuthenticated: state.isAuthenticated }),
    }
  )
);
