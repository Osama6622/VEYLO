import api from '@/services/api';
import { connectSocket, disconnectSocket } from '@/services/socket';

export default {
  namespaced: true,
  state: () => ({
    user: null,
    settings: null,
    subscription: null,
    accessToken: localStorage.getItem('veylo_access_token') || '',
    loading: false,
    initialized: false,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.accessToken && state.user),
    isAdminOrMod: (state) => ['admin', 'moderator'].includes(state.user?.role),
    isVerifiedHuman: (state) => Boolean(state.user?.isVerifiedHuman),
    hideEngagementCounters: (state) => Boolean(state.settings?.wellbeing?.hideEngagementCounters),
    disableInfiniteScroll: (state) => Boolean(state.settings?.wellbeing?.disableInfiniteScroll),
  },
  mutations: {
    SET_AUTH(state, { user, accessToken, refreshToken }) {
      state.user = user;
      if (accessToken) {
        state.accessToken = accessToken;
        localStorage.setItem('veylo_access_token', accessToken);
      }
      if (refreshToken) {
        localStorage.setItem('veylo_refresh_token', refreshToken);
      }
    },
    SET_USER(state, user) {
      state.user = user;
    },
    SET_SETTINGS(state, settings) {
      state.settings = settings;
    },
    SET_SUBSCRIPTION(state, subscription) {
      state.subscription = subscription;
    },
    SET_INITIALIZED(state, val) {
      state.initialized = val;
    },
    CLEAR_AUTH(state) {
      state.user = null;
      state.settings = null;
      state.subscription = null;
      state.accessToken = '';
      localStorage.removeItem('veylo_access_token');
      localStorage.removeItem('veylo_refresh_token');
    },
  },
  actions: {
    async fetchMe({ commit, state, dispatch }) {
      if (!state.accessToken) {
        commit('SET_INITIALIZED', true);
        return null;
      }
      try {
        const { data } = await api.get('/auth/me');
        commit('SET_USER', data.data.user);
        commit('SET_SETTINGS', data.data.settings);
        commit('SET_SUBSCRIPTION', data.data.subscription);
        if (data.data.settings?.theme) {
          dispatch('ui/setTheme', data.data.settings.theme, { root: true });
        }
        const explicitLang =
          localStorage.getItem('veylo_lang_explicit') === '1'
            ? localStorage.getItem('veylo_lang')
            : null;
        if (explicitLang) {
          dispatch('ui/setLanguage', explicitLang, { root: true });
          if (data.data.settings && data.data.settings.language !== explicitLang) {
            api.patch('/users/me/settings', { language: explicitLang }).catch(() => {});
          }
        } else if (data.data.settings?.language) {
          dispatch('ui/setLanguage', data.data.settings.language, { root: true });
        }
        connectSocket(state.accessToken);
        dispatch('notifications/fetch', null, { root: true });
        dispatch('messaging/fetchConversations', null, { root: true });
        return data.data.user;
      } catch {
        commit('CLEAR_AUTH');
        return null;
      } finally {
        commit('SET_INITIALIZED', true);
      }
    },

    async register({ commit, dispatch }, payload) {
      const { data } = await api.post('/auth/register', payload);
      commit('SET_AUTH', data.data);
      connectSocket(data.data.accessToken);
      await dispatch('fetchMe');
      return data.data;
    },

    async login({ commit, dispatch }, payload) {
      const { data } = await api.post('/auth/login', payload);
      if (data.data.requiresTwoFactor) return data.data;
      commit('SET_AUTH', data.data);
      connectSocket(data.data.accessToken);
      await dispatch('fetchMe');
      return data.data;
    },

    async logout({ commit }) {
      try {
        await api.post('/auth/logout');
      } catch {
        // Ignore network errors on logout
      }
      disconnectSocket();
      commit('notifications/CLEAR', null, { root: true });
      commit('messaging/CLEAR', null, { root: true });
      commit('CLEAR_AUTH');
    },

    async updateSettings({ commit }, updates) {
      const { data } = await api.patch('/users/me/settings', updates);
      commit('SET_SETTINGS', data.data);
      return data.data;
    },
  },
};
