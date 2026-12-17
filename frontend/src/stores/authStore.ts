import { create } from 'zustand';
import { apiRequest, getAuthToken, setAuthToken } from '../services/api';

interface AdminUser {
  id: string;
  username: string;
}

interface AuthState {
  admin: AdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  initialized: boolean;
  initAuth: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  admin: null,
  isAuthenticated: Boolean(getAuthToken()),
  isLoading: false,
  initialized: false,

  initAuth: async () => {
    const token = getAuthToken();
    if (!token) {
      set({ isAuthenticated: false, admin: null, initialized: true });
      return;
    }
    try {
      const res = await apiRequest<{ admin: AdminUser }>('/api/auth/me');
      localStorage.setItem('tripmate_admin_user', JSON.stringify(res.admin));
      set({ admin: res.admin, isAuthenticated: true, initialized: true });
    } catch {
      // If offline with existing token, keep cached admin profile so offline mode works
      const cached = localStorage.getItem('tripmate_admin_user');
      if (!navigator.onLine && cached) {
        set({ admin: JSON.parse(cached), isAuthenticated: true, initialized: true });
      } else if (!getAuthToken()) {
        set({ admin: null, isAuthenticated: false, initialized: true });
      } else {
        set({ admin: cached ? JSON.parse(cached) : null, isAuthenticated: Boolean(getAuthToken()), initialized: true });
      }
    }
  },

  login: async (username, password) => {
    set({ isLoading: true });
    try {
      const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthToken(res.token);
      localStorage.setItem('tripmate_admin_user', JSON.stringify(res.admin));
      set({ admin: res.admin, isAuthenticated: true, isLoading: false, initialized: true });
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      if (getAuthToken() && navigator.onLine) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    localStorage.removeItem('tripmate_admin_user');
    set({ admin: null, isAuthenticated: false });
  },
}));
