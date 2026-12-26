import api from '@/services/api';

export default {
  namespaced: true,
  state: () => ({
    items: [],
    unreadCount: 0,
  }),
  mutations: {
    SET_NOTIFICATIONS(state, { items, unreadCount }) {
      state.items = items;
      state.unreadCount = unreadCount;
    },
  },
  actions: {
    async fetch({ commit }, category = 'all') {
      try {
        const { data } = await api.get('/notifications', { params: { category } });
        commit('SET_NOTIFICATIONS', data.data);
      } catch {
        // Ignore if unauthenticated
      }
    },
    async markAllRead({ dispatch }) {
      await api.post('/notifications/read-all');
      await dispatch('fetch');
    },
  },
};
