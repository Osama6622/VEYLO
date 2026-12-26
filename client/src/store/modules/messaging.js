import api from '@/services/api';

function recalcUnreadTotal(conversations) {
  return conversations.reduce((sum, c) => sum + Number(c.unreadCount || 0), 0);
}

export default {
  namespaced: true,
  state: () => ({
    conversations: [],
    unreadTotal: 0,
    onlineMap: {},
    activeConversationId: null,
  }),
  mutations: {
    SET_CONVERSATIONS(state, conversations) {
      state.conversations = conversations;
      state.unreadTotal = recalcUnreadTotal(conversations);
      const nextOnline = { ...state.onlineMap };
      for (const c of conversations) {
        for (const p of c.participants || []) {
          if (p?._id) {
            nextOnline[String(p._id)] = {
              isOnline: Boolean(p.isOnline),
              lastSeenAt: p.lastSeenAt || null,
            };
          }
        }
      }
      state.onlineMap = nextOnline;
    },
    SET_UNREAD_TOTAL(state, total) {
      state.unreadTotal = Number(total || 0);
    },
    SET_ACTIVE_CONVERSATION(state, id) {
      state.activeConversationId = id ? String(id) : null;
    },
    MARK_CONVERSATION_READ(state, conversationId) {
      const target = state.conversations.find((c) => String(c._id) === String(conversationId));
      if (target) {
        target.unreadCount = 0;
      }
      state.unreadTotal = recalcUnreadTotal(state.conversations);
    },
    APPLY_INCOMING_MESSAGE(state, { msg, currentUserId }) {
      const convoId = String(msg.conversation);
      const senderId = String(msg.sender?._id || msg.sender);
      const isFromOther = Boolean(currentUserId) && senderId !== String(currentUserId);
      const isActive = state.activeConversationId === convoId;

      const idx = state.conversations.findIndex((c) => String(c._id) === convoId);
      if (idx === -1) return;

      const updated = {
        ...state.conversations[idx],
        lastMessage: msg,
        lastMessageAt: msg.createdAt || new Date().toISOString(),
      };
      if (isFromOther && !isActive) {
        updated.unreadCount = Number(updated.unreadCount || 0) + 1;
      }
      const next = [...state.conversations];
      next.splice(idx, 1);
      next.unshift(updated);
      state.conversations = next;
      state.unreadTotal = recalcUnreadTotal(state.conversations);
    },
    UPDATE_PRESENCE(state, { userId, isOnline }) {
      state.onlineMap = {
        ...state.onlineMap,
        [String(userId)]: {
          isOnline: Boolean(isOnline),
          lastSeenAt: new Date().toISOString(),
        },
      };
    },
    UPSERT_CONVERSATION(state, convo) {
      if (!convo?._id) return;
      const idx = state.conversations.findIndex((c) => String(c._id) === String(convo._id));
      if (idx === -1) {
        state.conversations = [{ ...convo, unreadCount: Number(convo.unreadCount || 0) }, ...state.conversations];
      } else {
        const next = [...state.conversations];
        next.splice(idx, 1, { ...next[idx], ...convo });
        state.conversations = next;
      }
      state.unreadTotal = recalcUnreadTotal(state.conversations);
    },
    CLEAR(state) {
      state.conversations = [];
      state.unreadTotal = 0;
      state.onlineMap = {};
      state.activeConversationId = null;
    },
  },
  actions: {
    async fetchConversations({ commit }) {
      try {
        const { data } = await api.get('/messaging/conversations');
        commit('SET_CONVERSATIONS', data.data || []);
        return data.data || [];
      } catch {
        return [];
      }
    },
    async fetchUnreadCount({ commit }) {
      try {
        const { data } = await api.get('/messaging/unread-count');
        commit('SET_UNREAD_TOTAL', data.data?.totalUnread || 0);
      } catch {
        // Ignore if unauthenticated
      }
    },
    setActiveConversation({ commit }, id) {
      commit('SET_ACTIVE_CONVERSATION', id);
    },
    markConversationRead({ commit }, conversationId) {
      commit('MARK_CONVERSATION_READ', conversationId);
    },
    async handleIncomingMessage({ state, rootState, commit, dispatch }, msg) {
      const convoId = String(msg.conversation);
      const exists = state.conversations.some((c) => String(c._id) === convoId);
      if (!exists) {
        await dispatch('fetchConversations');
        return;
      }
      commit('APPLY_INCOMING_MESSAGE', {
        msg,
        currentUserId: rootState.auth.user?.id,
      });
    },
    updatePresence({ commit }, payload) {
      commit('UPDATE_PRESENCE', payload);
    },
  },
};
