<template>
  <AppShell>
    <div class="veylo-card overflow-hidden" style="min-height: 70vh">
      <div class="row g-0 h-100">
        <!-- Conversations List -->
        <div class="col-md-4 border-end" style="border-color: var(--veylo-border) !important">
          <div class="p-3 border-bottom d-flex justify-content-between align-items-center" style="border-color: var(--veylo-border) !important">
            <h6 class="fw-bold mb-0">{{ t('messaging.messagesTitle') }}</h6>
            <span class="badge bg-primary-subtle text-primary rounded-pill"><i class="bi bi-shield-lock"></i> {{ t('messaging.e2eeReady') }}</span>
          </div>
          <div class="list-group list-group-flush">
            <button
              v-for="c in conversations"
              :key="c._id"
              type="button"
              class="list-group-item list-group-item-action border-0 text-start py-3 d-flex align-items-center gap-2"
              :style="{ background: activeConvo?._id === c._id ? 'var(--veylo-surface-2)' : 'transparent', color: 'var(--veylo-text)' }"
              @click="selectConvo(c)"
            >
              <div class="position-relative flex-shrink-0">
                <img
                  :src="convoAvatar(c)"
                  class="veylo-avatar"
                  style="width: 40px; height: 40px"
                  :alt="convoTitle(c)"
                />
                <span
                  v-if="isConvoOnline(c)"
                  class="position-absolute bottom-0 end-0 rounded-circle"
                  style="width: 11px; height: 11px; background: #10b981; border: 2px solid var(--veylo-surface)"
                  :title="t('messaging.onlineNow')"
                ></span>
              </div>

              <div class="flex-grow-1 overflow-hidden">
                <div class="d-flex justify-content-between align-items-center gap-1">
                  <div class="text-truncate" :class="c.unreadCount > 0 ? 'fw-bold' : 'fw-semibold'">
                    {{ convoTitle(c) }}
                  </div>
                  <span v-if="c.unreadCount > 0" class="badge rounded-pill bg-primary flex-shrink-0">
                    {{ c.unreadCount }}
                  </span>
                </div>
                <div v-if="typingByConvo[c._id]" class="small text-primary fw-medium text-truncate">
                  {{ t('messaging.typing') }}
                </div>
                <div v-else class="small text-truncate" :class="c.unreadCount > 0 ? 'fw-semibold' : 'veylo-text-muted'">
                  {{ c.lastMessage?.content || (c.lastMessage?.isEncrypted ? t('messaging.encryptedMsg') : t('messaging.startChatting')) }}
                </div>
              </div>
            </button>
          </div>
        </div>

        <!-- Active Chat Thread -->
        <div class="col-md-8 d-flex flex-column" style="min-height: 70vh">
          <template v-if="activeConvo">
            <div class="p-3 border-bottom d-flex justify-content-between align-items-center" style="border-color: var(--veylo-border) !important">
              <div class="d-flex align-items-center gap-2">
                <div class="position-relative flex-shrink-0">
                  <img
                    :src="convoAvatar(activeConvo)"
                    class="veylo-avatar"
                    style="width: 38px; height: 38px"
                    :alt="convoTitle(activeConvo)"
                  />
                  <span
                    v-if="isConvoOnline(activeConvo)"
                    class="position-absolute bottom-0 end-0 rounded-circle"
                    style="width: 10px; height: 10px; background: #10b981; border: 2px solid var(--veylo-surface)"
                  ></span>
                </div>
                <div>
                  <div class="fw-bold">{{ convoTitle(activeConvo) }}</div>
                  <div v-if="typingByConvo[activeConvo._id]" class="small text-primary fw-medium">
                    {{ t('messaging.typing') }}
                  </div>
                  <div v-else-if="activeConvo.type === 'direct' && isConvoOnline(activeConvo)" class="small text-success fw-medium">
                    ● {{ t('messaging.onlineNow') }}
                  </div>
                  <div v-else-if="activeConvo.type === 'direct' && activeOtherLastSeen" class="small veylo-text-muted">
                    {{ t('messaging.lastSeen', { time: formatTime(activeOtherLastSeen) }) }}
                  </div>
                  <div v-else class="small veylo-text-muted">
                    {{ activeConvo.isEncrypted ? t('messaging.e2eeEnabled') : t('messaging.standardChat') }}
                  </div>
                </div>
              </div>
              <div class="d-flex gap-2">
                <button class="btn btn-sm veylo-btn-ghost" @click="startCall('voice')" :title="t('messaging.voiceCall')">
                  <i class="bi bi-telephone-fill"></i>
                </button>
                <button class="btn btn-sm veylo-btn-ghost" @click="startCall('video')" :title="t('messaging.videoCall')">
                  <i class="bi bi-camera-video-fill"></i>
                </button>
              </div>
            </div>

            <div ref="messagesContainer" class="p-3 flex-grow-1 overflow-auto d-flex flex-column gap-2" style="max-height: 52vh">
              <div
                v-for="m in messages"
                :key="m._id"
                class="p-2 px-3 rounded-3"
                style="max-width: 75%"
                :class="isMine(m) ? 'align-self-end text-white' : 'align-self-start'"
                :style="{ background: isMine(m) ? 'var(--veylo-primary)' : 'var(--veylo-surface-2)' }"
              >
                <div class="small fw-semibold mb-1" v-if="!isMine(m)">{{ m.sender?.fullName }}</div>
                <div>{{ m.content || t('messaging.encryptedPayload') }}</div>
                <div
                  class="d-flex align-items-center justify-content-end gap-1 mt-1"
                  style="font-size: 0.7rem; opacity: 0.8"
                >
                  <span>{{ formatTime(m.createdAt) }}</span>
                  <i
                    v-if="isMine(m) && isReadByOther(m)"
                    class="bi bi-check2-all text-info"
                    :title="t('messaging.readStatus')"
                  ></i>
                  <i
                    v-else-if="isMine(m)"
                    class="bi bi-check2"
                    :title="t('messaging.sentStatus')"
                  ></i>
                </div>
              </div>

              <!-- Live Typing Indicator Bubble -->
              <div
                v-if="typingByConvo[activeConvo._id]"
                class="align-self-start px-3 py-2 rounded-3 small veylo-text-muted d-inline-flex align-items-center gap-2"
                style="background: var(--veylo-surface-2)"
              >
                <span class="veylo-typing-dots"><span></span><span></span><span></span></span>
                <span>{{ t('messaging.typing') }}</span>
              </div>
            </div>

            <form @submit.prevent="send" class="p-3 border-top d-flex gap-2" style="border-color: var(--veylo-border) !important">
              <input
                v-model="draft"
                class="form-control"
                :placeholder="t('messaging.writeMessagePlaceholder')"
                @input="onTyping"
              />
              <button class="btn veylo-btn-primary px-4" type="submit">{{ t('common.send') }}</button>
            </form>
          </template>
          <div v-else class="d-flex align-items-center justify-content-center flex-grow-1 veylo-text-muted">
            {{ t('messaging.selectConvoEmpty') }}
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useRoute } from 'vue-router';
import api from '@/services/api';
import { getSocket } from '@/services/socket';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const route = useRoute();
const { locale, t } = useI18n();

const conversations = computed(() => store.state.messaging.conversations);
const onlineMap = computed(() => store.state.messaging.onlineMap);

const activeConvo = ref(null);
const messages = ref([]);
const draft = ref('');
const messagesContainer = ref(null);
const typingByConvo = reactive({});
const typingExpiryTimers = {};

let typingIdleTimer = null;
let lastTypingEmit = 0;

function otherParticipant(c) {
  const me = String(store.state.auth.user?.id || '');
  return (c?.participants || []).find((p) => String(p._id) !== me) || null;
}

function convoTitle(c) {
  if (c.name) return c.name;
  const other = otherParticipant(c);
  return other ? other.fullName : t('messaging.conversationFallback');
}

function convoAvatar(c) {
  if (c.avatarUrl) return c.avatarUrl;
  const other = otherParticipant(c);
  const seed = other?.username || c.name || c._id;
  return other?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${seed}`;
}

function isConvoOnline(c) {
  const other = otherParticipant(c);
  if (!other?._id) return false;
  const entry = onlineMap.value[String(other._id)];
  return entry ? Boolean(entry.isOnline) : Boolean(other.isOnline);
}

const activeOtherLastSeen = computed(() => {
  const other = otherParticipant(activeConvo.value);
  if (!other?._id) return null;
  const entry = onlineMap.value[String(other._id)];
  return entry?.lastSeenAt || other.lastSeenAt || null;
});

function isMine(m) {
  return String(m.sender?._id || m.sender) === String(store.state.auth.user?.id);
}

function isReadByOther(m) {
  const me = String(store.state.auth.user?.id || '');
  return (m.readBy || []).some((id) => String(id) !== me);
}

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' });
}

async function scrollToBottom() {
  await nextTick();
  if (messagesContainer.value) {
    messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
  }
}

async function selectConvo(c) {
  activeConvo.value = c;
  await store.dispatch('messaging/setActiveConversation', c._id);
  const { data } = await api.get(`/messaging/conversations/${c._id}/messages`);
  messages.value = data.data || [];
  await store.dispatch('messaging/markConversationRead', c._id);
  const sock = getSocket();
  if (sock) sock.emit('conversation:join', c._id);
  await scrollToBottom();
}

function onTyping() {
  if (!activeConvo.value) return;
  const sock = getSocket();
  if (!sock) return;

  const now = Date.now();
  if (now - lastTypingEmit > 1200) {
    sock.emit('typing:start', { conversationId: activeConvo.value._id });
    lastTypingEmit = now;
  }

  clearTimeout(typingIdleTimer);
  typingIdleTimer = setTimeout(() => {
    if (activeConvo.value) {
      sock.emit('typing:stop', { conversationId: activeConvo.value._id });
    }
  }, 1800);
}

async function send() {
  if (!draft.value.trim() || !activeConvo.value) return;
  const sock = getSocket();
  if (sock) {
    sock.emit('typing:stop', { conversationId: activeConvo.value._id });
  }
  clearTimeout(typingIdleTimer);

  const { data } = await api.post(`/messaging/conversations/${activeConvo.value._id}/messages`, {
    content: draft.value,
    isEncrypted: false,
  });
  if (!messages.value.some((m) => m._id === data.data._id)) {
    messages.value.push(data.data);
  }
  draft.value = '';
  await scrollToBottom();
}

function startCall(type) {
  store.dispatch('ui/notify', {
    message: t('messaging.callInitToast', { type: t(`messaging.callTypes.${type}`) }),
    variant: 'info',
  });
}

async function handleSocketMessage(msg) {
  if (!activeConvo.value || String(msg.conversation) !== String(activeConvo.value._id)) return;
  if (!messages.value.some((m) => m._id === msg._id)) {
    messages.value.push(msg);
  }
  typingByConvo[activeConvo.value._id] = false;
  await scrollToBottom();

  if (!isMine(msg)) {
    await api.post(`/messaging/conversations/${activeConvo.value._id}/read`).catch(() => {});
    await store.dispatch('messaging/markConversationRead', activeConvo.value._id);
  }
}

function handleTypingStart({ conversationId, userId }) {
  if (String(userId) === String(store.state.auth.user?.id)) return;
  typingByConvo[conversationId] = true;
  clearTimeout(typingExpiryTimers[conversationId]);
  typingExpiryTimers[conversationId] = setTimeout(() => {
    typingByConvo[conversationId] = false;
  }, 3000);
  if (activeConvo.value && String(activeConvo.value._id) === String(conversationId)) {
    scrollToBottom();
  }
}

function handleTypingStop({ conversationId }) {
  typingByConvo[conversationId] = false;
  clearTimeout(typingExpiryTimers[conversationId]);
}

function handleMessagesRead({ conversationId, readerId }) {
  if (!activeConvo.value || String(activeConvo.value._id) !== String(conversationId)) return;
  const rId = String(readerId);
  messages.value = messages.value.map((m) => {
    const readSet = new Set((m.readBy || []).map(String));
    if (readSet.has(rId)) return m;
    readSet.add(rId);
    return { ...m, readBy: [...readSet] };
  });
}

watch(
  () => route.query.conversation,
  async (convoId) => {
    if (!convoId || !conversations.value.length) return;
    const match = conversations.value.find((c) => String(c._id) === String(convoId));
    if (match && String(activeConvo.value?._id) !== String(match._id)) {
      await selectConvo(match);
    }
  }
);

onMounted(async () => {
  const list = await store.dispatch('messaging/fetchConversations');
  const queryId = route.query.conversation;
  if (list.length > 0) {
    const initial = queryId ? list.find((c) => String(c._id) === String(queryId)) || list[0] : list[0];
    await selectConvo(initial);
  }

  const sock = getSocket();
  if (sock) {
    sock.on('message:new', handleSocketMessage);
    sock.on('typing:start', handleTypingStart);
    sock.on('typing:stop', handleTypingStop);
    sock.on('messages:read', handleMessagesRead);
  }
});

onUnmounted(() => {
  store.dispatch('messaging/setActiveConversation', null);
  clearTimeout(typingIdleTimer);
  Object.values(typingExpiryTimers).forEach((id) => clearTimeout(id));
  const sock = getSocket();
  if (sock) {
    sock.off('message:new', handleSocketMessage);
    sock.off('typing:start', handleTypingStart);
    sock.off('typing:stop', handleTypingStop);
    sock.off('messages:read', handleMessagesRead);
  }
});
</script>

<style scoped>
.veylo-typing-dots {
  display: inline-flex;
  gap: 3px;
}
.veylo-typing-dots span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--veylo-primary);
  animation: veylo-bounce 1.2s infinite ease-in-out;
}
.veylo-typing-dots span:nth-child(2) {
  animation-delay: 0.15s;
}
.veylo-typing-dots span:nth-child(3) {
  animation-delay: 0.3s;
}
@keyframes veylo-bounce {
  0%, 80%, 100% {
    transform: translateY(0);
    opacity: 0.4;
  }
  40% {
    transform: translateY(-4px);
    opacity: 1;
  }
}
</style>
