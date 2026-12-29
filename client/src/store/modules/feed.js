import api from '@/services/api';

export default {
  namespaced: true,
  state: () => ({
    items: [],
    pendingNewPosts: [],
    feedType: 'for_you',
    nextCursor: null,
    hasMore: true,
    loading: false,
    chronologicalOnly: false,
  }),
  mutations: {
    SET_FEED(state, { items, nextCursor, hasMore, feedType, chronologicalOnly, append }) {
      state.items = append ? [...state.items, ...items] : items;
      state.nextCursor = nextCursor;
      state.hasMore = hasMore;
      state.feedType = feedType;
      state.chronologicalOnly = Boolean(chronologicalOnly);
    },
    PREPEND_POST(state, post) {
      if (!post || state.items.some((p) => p._id === post._id)) return;
      state.items = [post, ...state.items];
    },
    QUEUE_NEW_POST(state, post) {
      if (!post?._id) return;
      if (state.items.some((p) => p._id === post._id)) return;
      if (state.pendingNewPosts.some((p) => p._id === post._id)) return;
      state.pendingNewPosts = [post, ...state.pendingNewPosts].slice(0, 50);
    },
    FLUSH_PENDING_POSTS(state) {
      if (state.pendingNewPosts.length === 0) return;
      const existing = new Set(state.items.map((p) => p._id));
      const fresh = state.pendingNewPosts.filter((p) => !existing.has(p._id));
      state.items = [...fresh, ...state.items];
      state.pendingNewPosts = [];
    },
    REMOVE_POST(state, postId) {
      state.items = state.items.filter((p) => p._id !== postId);
    },
    UPDATE_POST(state, updated) {
      const idx = state.items.findIndex((p) => p._id === updated._id);
      if (idx !== -1) {
        state.items.splice(idx, 1, { ...state.items[idx], ...updated });
      }
    },
    SET_LOADING(state, val) {
      state.loading = val;
    },
  },
  actions: {
    async loadFeed({ commit, state }, { type = state.feedType, append = false } = {}) {
      commit('SET_LOADING', true);
      try {
        const params = { type, limit: 15 };
        if (append && state.nextCursor) params.cursor = state.nextCursor;
        const { data } = await api.get('/feed', { params });
        commit('SET_FEED', {
          items: data.data.items,
          nextCursor: data.data.nextCursor,
          hasMore: data.data.hasMore,
          feedType: type,
          chronologicalOnly: data.data.chronologicalOnly,
          append,
        });
      } finally {
        commit('SET_LOADING', false);
      }
    },
    async createPost({ commit }, payload) {
      const { data } = await api.post('/posts', payload);
      commit('PREPEND_POST', data.data);
      return data.data;
    },
    async deletePost({ commit }, postId) {
      await api.delete(`/posts/${postId}`);
      commit('REMOVE_POST', postId);
    },
    flushPendingPosts({ commit }) {
      commit('FLUSH_PENDING_POSTS');
    },
  },
};
