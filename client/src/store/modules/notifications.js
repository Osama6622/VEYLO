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
    MARK_READ(state, id) {
      const target = state.items.find((n) => String(n._id) === String(id));
      if (target && !target.isRead) {
        target.isRead = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    },
    PREPEND_NOTIFICATION(state, notif) {
      if (!notif?._id) return;
      if (state.items.some((n) => String(n._id) === String(notif._id))) return;
      state.items = [notif, ...state.items];
      if (!notif.isRead) {
        state.unreadCount += 1;
      }
    },
    CLEAR(state) {
      state.items = [];
      state.unreadCount = 0;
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
    async markRead({ commit }, id) {
      commit('MARK_READ', id);
      try {
        await api.patch(`/notifications/${id}/read`);
      } catch {
        // Ignore network error; optimistic UI already updated
      }
    },
    async markAllRead({ dispatch }) {
      await api.post('/notifications/read-all');
      await dispatch('fetch');
    },
  },
};
