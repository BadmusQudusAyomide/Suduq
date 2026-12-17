import { create } from 'zustand';
import { agentApi } from '../lib/api';

export const useAgentStore = create((set, get) => ({
  user: undefined, // undefined = not checked yet, null = checked and logged out
  authChecked: false,

  async checkAuth() {
    try {
      const { user } = await agentApi.get('/api/agent/auth/me');
      set({ user, authChecked: true });
    } catch {
      set({ user: null, authChecked: true });
    }
  },

  async login(email, password) {
    const { user } = await agentApi.post('/api/agent/auth/login', { email, password });
    set({ user, authChecked: true });
    return user;
  },

  async signup(payload) {
    const { user } = await agentApi.post('/api/agent/auth/signup', payload);
    set({ user, authChecked: true });
    return user;
  },

  async logout() {
    await agentApi.post('/api/agent/auth/logout');
    set({ user: null });
  },

  isLoggedIn() {
    return Boolean(get().user);
  }
}));
