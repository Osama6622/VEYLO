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
              class="list-group-item list-group-item-action border-0 text-start py-3"
              :style="{ background: activeConvo?._id === c._id ? 'var(--veylo-surface-2)' : 'transparent', color: 'var(--veylo-text)' }"
              @click="selectConvo(c)"
            >
              <div class="fw-semibold">{{ convoTitle(c) }}</div>
              <div class="small veylo-text-muted text-truncate">
                {{ c.lastMessage?.content || (c.lastMessage?.isEncrypted ? t('messaging.encryptedMsg') : t('messaging.startChatting')) }}
              </div>
            </button>
          </div>
        </div>

        <!-- Active Chat Thread -->
        <div class="col-md-8 d-flex flex-column" style="min-height: 70vh">
          <template v-if="activeConvo">
            <div class="p-3 border-bottom d-flex justify-content-between align-items-center" style="border-color: var(--veylo-border) !important">
              <div>
                <div class="fw-bold">{{ convoTitle(activeConvo) }}</div>
                <div class="small veylo-text-muted">
                  {{ activeConvo.isEncrypted ? t('messaging.e2eeEnabled') : t('messaging.standardChat') }}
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

            <div class="p-3 flex-grow-1 overflow-auto d-flex flex-column gap-2" style="max-height: 52vh">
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
              </div>
            </div>

            <form @submit.prevent="send" class="p-3 border-top d-flex gap-2" style="border-color: var(--veylo-border) !important">
              <input v-model="draft" class="form-control" :placeholder="t('messaging.writeMessagePlaceholder')" />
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
import { ref, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import { getSocket } from '@/services/socket';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();
const conversations = ref([]);
const activeConvo = ref(null);
const messages = ref([]);
const draft = ref('');

function convoTitle(c) {
  if (c.name) return c.name;
  const me = store.state.auth.user?.id;
  const other = (c.participants || []).find((p) => String(p._id) !== String(me));
  return other ? other.fullName : t('messaging.conversationFallback');
}

function isMine(m) {
  return String(m.sender?._id || m.sender) === String(store.state.auth.user?.id);
}

async function selectConvo(c) {
  activeConvo.value = c;
  const { data } = await api.get(`/messaging/conversations/${c._id}/messages`);
  messages.value = data.data || [];
  const sock = getSocket();
  if (sock) sock.emit('conversation:join', c._id);
}

async function send() {
  if (!draft.value.trim() || !activeConvo.value) return;
  const { data } = await api.post(`/messaging/conversations/${activeConvo.value._id}/messages`, {
    content: draft.value,
    isEncrypted: false,
  });
  if (!messages.value.some((m) => m._id === data.data._id)) {
    messages.value.push(data.data);
  }
  draft.value = '';
}

function startCall(type) {
  store.dispatch('ui/notify', {
    message: t('messaging.callInitToast', { type: t(`messaging.callTypes.${type}`) }),
    variant: 'info',
  });
}

onMounted(async () => {
  const { data } = await api.get('/messaging/conversations');
  conversations.value = data.data || [];
  if (conversations.value.length > 0) {
    await selectConvo(conversations.value[0]);
  }
  const sock = getSocket();
  if (sock) {
    sock.on('message:new', (msg) => {
      if (activeConvo.value && String(msg.conversation) === String(activeConvo.value._id)) {
        if (!messages.value.some((m) => m._id === msg._id)) messages.value.push(msg);
      }
    });
  }
});
</script>
