<template>
  <AppShell>
    <div class="veylo-card overflow-hidden" style="min-height: 74vh">
      <div class="row g-0 h-100">
        <!-- Conversations List -->
        <div class="col-md-4 border-end d-flex flex-column" style="border-color: var(--veylo-border) !important">
          <div class="p-3 border-bottom" style="border-color: var(--veylo-border) !important">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="fw-bold mb-0">{{ t('messaging.messagesTitle') }}</h6>
              <button
                type="button"
                class="btn btn-sm veylo-btn-primary py-1 px-2"
                @click="showNewChat = true"
              >
                <i class="bi bi-plus-lg me-1"></i> {{ t('messaging.newChatBtn') }}
              </button>
            </div>
            <input
              v-model="searchQuery"
              type="search"
              class="form-control form-control-sm"
              :placeholder="t('messaging.filterConversationsPlaceholder')"
              @input="onSearchInput"
            />
          </div>

          <!-- Search Matches (plaintext messages only; E2EE excluded) -->
          <div v-if="searchQuery.trim() && searchResults.length" class="p-2 border-bottom small" style="border-color: var(--veylo-border) !important; background: var(--veylo-surface-2)">
            <div class="fw-semibold mb-1">{{ t('messaging.searchResultsLabel') }}</div>
            <button
              v-for="rm in searchResults"
              :key="rm._id"
              type="button"
              class="btn btn-sm w-100 text-start py-1 px-2 mb-1 rounded border-0"
              style="background: var(--veylo-surface); color: var(--veylo-text)"
              @click="jumpToSearchResult(rm)"
            >
              <div class="fw-semibold small">{{ rm.sender?.fullName }}</div>
              <div class="text-truncate small veylo-text-muted">{{ rm.content }}</div>
            </button>
          </div>

          <div class="list-group list-group-flush flex-grow-1 overflow-auto">
            <button
              v-for="c in filteredConversations"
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
                  {{ lastMessagePreview(c) }}
                </div>
              </div>
            </button>
          </div>
        </div>

        <!-- Active Chat Thread -->
        <div class="col-md-8 d-flex flex-column" style="min-height: 74vh">
          <template v-if="activeConvo">
            <div class="p-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2" style="border-color: var(--veylo-border) !important">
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
                  <div class="d-flex align-items-center flex-wrap gap-2">
                    <span class="fw-bold">{{ convoTitle(activeConvo) }}</span>
                    <span
                      v-if="isDirectE2eeActive"
                      class="badge bg-success-subtle text-success rounded-pill"
                      style="font-size: 0.68rem"
                    >
                      <i class="bi bi-lock-fill"></i> {{ t('messaging.e2eeActiveBadge') }}
                    </span>
                    <span
                      v-else-if="activeConvo.isEncrypted && activeConvo.type === 'direct'"
                      class="badge bg-warning-subtle text-warning-emphasis rounded-pill"
                      style="font-size: 0.68rem"
                    >
                      <i class="bi bi-shield-exclamation"></i> {{ t('messaging.e2eeStandbyBadge') }}
                    </span>
                  </div>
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

              <div class="d-flex align-items-center gap-2">
                <select
                  :value="activeConvo.disappearingSeconds || 0"
                  class="form-select form-select-sm w-auto"
                  :title="t('messaging.disappearingLabel')"
                  @change="updateDisappearing(Number($event.target.value))"
                >
                  <option :value="0">⏱ {{ t('messaging.disappearingOff') }}</option>
                  <option :value="3600">⏱ 1h</option>
                  <option :value="86400">⏱ 24h</option>
                  <option :value="604800">⏱ 7d</option>
                </select>
                <button
                  v-if="activeConvo.type === 'direct'"
                  type="button"
                  class="btn btn-sm veylo-btn-ghost"
                  :class="{ 'text-success border-success': activeConvo.isEncrypted }"
                  :title="t('messaging.enableE2eeSwitch')"
                  @click="toggleConvoE2ee"
                >
                  <i :class="activeConvo.isEncrypted ? 'bi bi-lock-fill' : 'bi bi-unlock'"></i>
                </button>
                <button type="button" class="btn btn-sm veylo-btn-ghost" @click="initiateCall('voice')" :title="t('messaging.voiceCall')">
                  <i class="bi bi-telephone-fill"></i>
                </button>
                <button type="button" class="btn btn-sm veylo-btn-ghost" @click="initiateCall('video')" :title="t('messaging.videoCall')">
                  <i class="bi bi-camera-video-fill"></i>
                </button>
              </div>
            </div>

            <!-- Messages Thread -->
            <div ref="messagesContainer" class="p-3 flex-grow-1 overflow-auto d-flex flex-column gap-2" style="max-height: 52vh">
              <div
                v-for="m in messages"
                :key="m._id"
                class="veylo-msg-row d-flex flex-column"
                :class="isMine(m) ? 'align-items-end' : 'align-items-start'"
              >
                <div
                  class="p-2 px-3 rounded-3 position-relative"
                  style="max-width: 78%"
                  :class="isMine(m) ? 'text-white' : ''"
                  :style="{ background: isMine(m) ? 'var(--veylo-primary)' : 'var(--veylo-surface-2)' }"
                >
                  <div class="small fw-semibold mb-1" v-if="!isMine(m)">{{ m.sender?.fullName }}</div>

                  <!-- Reply quote -->
                  <div
                    v-if="m.replyTo"
                    class="small rounded px-2 py-1 mb-2"
                    :style="
                      isMine(m)
                        ? 'background: rgba(0, 0, 0, 0.18); border-inline-start: 3px solid rgba(255, 255, 255, 0.65)'
                        : 'background: var(--veylo-surface); border-inline-start: 3px solid var(--veylo-primary)'
                    "
                  >
                    <div class="fw-semibold" style="font-size: 0.72rem">{{ m.replyTo.sender?.fullName }}</div>
                    <div class="text-truncate" style="max-width: 240px">
                      {{ m.replyTo.isEncrypted ? t('messaging.encryptedMsg') : (m.replyTo.content || m.replyTo.kind) }}
                    </div>
                  </div>

                  <!-- Attachments -->
                  <img
                    v-if="m.kind === 'image' && m.mediaUrl"
                    :src="m.mediaUrl"
                    class="img-fluid rounded mb-2"
                    style="max-height: 240px; object-fit: cover"
                  />
                  <video
                    v-else-if="m.kind === 'video' && m.mediaUrl"
                    :src="m.mediaUrl"
                    controls
                    class="w-100 rounded mb-2"
                    style="max-height: 240px"
                  ></video>
                  <audio
                    v-else-if="m.kind === 'voice' && m.mediaUrl"
                    :src="m.mediaUrl"
                    controls
                    class="mb-1"
                    style="max-width: 260px; height: 34px"
                  ></audio>
                  <a
                    v-else-if="m.kind === 'file' && m.mediaUrl"
                    :href="m.mediaUrl"
                    target="_blank"
                    rel="noopener"
                    class="d-inline-flex align-items-center gap-1 small mb-1"
                    :class="isMine(m) ? 'text-white' : 'text-primary'"
                  >
                    <i class="bi bi-paperclip"></i> {{ t('messaging.downloadFile') }}
                  </a>

                  <!-- Body text / Decrypted E2EE -->
                  <div v-if="renderMessageBody(m)" style="white-space: pre-wrap">{{ renderMessageBody(m) }}</div>

                  <!-- Translated text -->
                  <div
                    v-if="translatedMap[m._id]"
                    class="small mt-1 pt-1 border-top"
                    :style="{
                      borderColor: isMine(m) ? 'rgba(255, 255, 255, 0.28)' : 'var(--veylo-border)',
                      opacity: 0.9,
                    }"
                  >
                    <i class="bi bi-translate me-1"></i>{{ translatedMap[m._id] }}
                  </div>

                  <!-- Footer: edited + timestamp + read checkmarks -->
                  <div
                    class="d-flex align-items-center justify-content-end gap-1 mt-1"
                    style="font-size: 0.7rem; opacity: 0.8"
                  >
                    <i v-if="m.isEncrypted" class="bi bi-lock-fill"></i>
                    <span v-if="m.isEdited">{{ t('common.edited') }} ·</span>
                    <span>{{ formatTime(m.createdAt) }}</span>
                    <i
                      v-if="isMine(m) && isReadByOther(m)"
                      class="bi bi-check2-all text-white"
                      :title="t('messaging.readStatus')"
                    ></i>
                    <i
                      v-else-if="isMine(m)"
                      class="bi bi-check2"
                      :title="t('messaging.sentStatus')"
                    ></i>
                  </div>
                </div>

                <!-- Reactions Pills -->
                <div v-if="groupedReactions(m).length" class="d-flex flex-wrap gap-1 mt-1">
                  <button
                    v-for="r in groupedReactions(m)"
                    :key="r.emoji"
                    type="button"
                    class="btn btn-sm py-0 px-2 rounded-pill border small"
                    style="background: var(--veylo-surface); color: var(--veylo-text); font-size: 0.72rem"
                    @click="reactToMessage(m._id, r.emoji)"
                  >
                    {{ r.emoji }} {{ r.count }}
                  </button>
                </div>

                <!-- Compact Action Bar -->
                <div class="veylo-msg-actions d-flex align-items-center gap-1 mt-1">
                  <button
                    v-for="emoji in quickEmojis"
                    :key="emoji"
                    type="button"
                    class="btn btn-sm p-0 px-1 border-0 bg-transparent"
                    style="font-size: 0.75rem"
                    :title="t('messaging.reactAction')"
                    @click="reactToMessage(m._id, emoji)"
                  >
                    {{ emoji }}
                  </button>
                  <button type="button" class="btn btn-sm veylo-btn-ghost py-0 px-1" style="font-size: 0.7rem" @click="startReply(m)">
                    <i class="bi bi-reply"></i>
                  </button>
                  <button
                    v-if="!m.isEncrypted && m.content"
                    type="button"
                    class="btn btn-sm veylo-btn-ghost py-0 px-1"
                    style="font-size: 0.7rem"
                    :title="t('messaging.translateAction')"
                    @click="translateMsg(m)"
                  >
                    <i class="bi bi-translate"></i>
                  </button>
                  <button
                    v-if="isMine(m) && m.kind === 'text'"
                    type="button"
                    class="btn btn-sm veylo-btn-ghost py-0 px-1"
                    style="font-size: 0.7rem"
                    :title="t('messaging.editAction')"
                    @click="startEdit(m)"
                  >
                    <i class="bi bi-pencil"></i>
                  </button>
                  <button
                    v-if="isMine(m)"
                    type="button"
                    class="btn btn-sm veylo-btn-ghost py-0 px-1 text-danger"
                    style="font-size: 0.7rem"
                    :title="t('common.delete')"
                    @click="deleteMsg(m._id)"
                  >
                    <i class="bi bi-trash"></i>
                  </button>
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

            <!-- Reply / Edit Context Strip -->
            <div
              v-if="replyTarget || editingTarget"
              class="px-3 py-2 border-top d-flex justify-content-between align-items-center small"
              style="background: var(--veylo-surface-2); border-color: var(--veylo-border) !important"
            >
              <span v-if="editingTarget">
                <i class="bi bi-pencil text-primary me-1"></i> {{ t('messaging.editingMessage') }}
              </span>
              <span v-else-if="replyTarget" class="text-truncate">
                <i class="bi bi-reply text-primary me-1"></i>
                {{ t('messaging.replyingTo', { name: replyTarget.sender?.fullName || '' }) }}:
                <span class="veylo-text-muted">{{ replyTarget.isEncrypted ? t('messaging.encryptedMsg') : replyTarget.content }}</span>
              </span>
              <button type="button" class="btn btn-sm p-0 border-0 bg-transparent" style="color: var(--veylo-text-muted)" :aria-label="t('common.cancel')" @click="cancelComposeMode">
                <i class="bi bi-x-lg"></i>
              </button>
            </div>

            <!-- Composer Bar -->
            <form @submit.prevent="send" class="p-3 border-top d-flex align-items-center gap-2" style="border-color: var(--veylo-border) !important">
              <input ref="fileInputRef" type="file" class="d-none" accept="image/*,video/*,audio/*,application/pdf" @change="onFileSelected" />
              <button type="button" class="btn btn-sm veylo-btn-ghost" :title="t('messaging.attachMedia')" @click="fileInputRef?.click()">
                <i class="bi bi-paperclip"></i>
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="isRecording ? 'btn-danger rounded-pill' : 'veylo-btn-ghost'"
                :title="isRecording ? t('messaging.stopAndSendVoice') : t('messaging.recordVoice')"
                @click="toggleVoiceRecording"
              >
                <i :class="isRecording ? 'bi bi-stop-fill' : 'bi bi-mic-fill'"></i>
              </button>
              <EmojiPickerButton placement="top" align="start" @select="insertMessageEmoji" />
              <input
                ref="msgInputRef"
                v-model="draft"
                class="form-control"
                :placeholder="isRecording ? t('messaging.recordingVoice') : t('messaging.writeMessagePlaceholder')"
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

    <NewConversationModal
      :show="showNewChat"
      @close="showNewChat = false"
      @created="onConversationCreated"
    />
  </AppShell>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useRoute } from 'vue-router';
import api from '@/services/api';
import { getSocket } from '@/services/socket';
import AppShell from '@/components/layout/AppShell.vue';
import NewConversationModal from '@/components/messaging/NewConversationModal.vue';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import { insertTextAtCursor } from '@/helpers/emoji';
import { useI18n } from '@/composables/useI18n';
import { useWebRTC } from '@/composables/useWebRTC';
import {
  ensureUserE2EEKeys,
  encryptDirectMessage,
  decryptDirectMessage,
} from '@/helpers/e2ee';

const store = useStore();
const route = useRoute();
const { lang, locale, t } = useI18n();
const { startCall } = useWebRTC();

const quickEmojis = ['👍', '❤️', '😂', '🔥', '🙏'];

const conversations = computed(() => store.state.messaging.conversations);
const onlineMap = computed(() => store.state.messaging.onlineMap);

const activeConvo = ref(null);
const messages = ref([]);
const draft = ref('');
const messagesContainer = ref(null);
const fileInputRef = ref(null);
const msgInputRef = ref(null);

function insertMessageEmoji(emoji) {
  const { value, cursor } = insertTextAtCursor(msgInputRef.value, draft.value, emoji);
  draft.value = value;
  setTimeout(() => {
    msgInputRef.value?.focus();
    msgInputRef.value?.setSelectionRange(cursor, cursor);
  }, 0);
}

const showNewChat = ref(false);
const searchQuery = ref('');
const searchResults = ref([]);
const replyTarget = ref(null);
const editingTarget = ref(null);
const isRecording = ref(false);

const decryptedMap = reactive({});
const translatedMap = reactive({});
const typingByConvo = reactive({});
const typingExpiryTimers = {};

let typingIdleTimer = null;
let lastTypingEmit = 0;
let searchTimer = null;
let mediaRecorder = null;
let audioChunks = [];

const filteredConversations = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return conversations.value;
  return conversations.value.filter((c) => convoTitle(c).toLowerCase().includes(q));
});

function otherParticipant(c) {
  const me = String(store.state.auth.user?.id || '');
  return (c?.participants || []).find((p) => String(p._id) !== me) || null;
}

const isDirectE2eeActive = computed(() => {
  if (!activeConvo.value?.isEncrypted || activeConvo.value?.type !== 'direct') return false;
  const peer = otherParticipant(activeConvo.value);
  return Boolean(peer?.e2eePublicKey);
});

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

function lastMessagePreview(c) {
  const lm = c.lastMessage;
  if (!lm) return t('messaging.startChatting');
  if (lm.isEncrypted) return decryptedMap[lm._id] || t('messaging.encryptedMsg');
  if (lm.content) return lm.content;
  if (lm.kind === 'voice') return `🎤 ${t('messaging.voiceNoteLabel')}`;
  if (lm.kind === 'image') return '🖼️ Image';
  if (lm.kind === 'video') return '🎬 Video';
  return t('messaging.startChatting');
}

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

function renderMessageBody(m) {
  if (m.isEncrypted) {
    return decryptedMap[m._id] || t('messaging.decryptUnavailable');
  }
  return m.content || '';
}

function groupedReactions(m) {
  const counts = {};
  for (const r of m.reactions || []) {
    if (!r?.emoji) continue;
    counts[r.emoji] = (counts[r.emoji] || 0) + 1;
  }
  return Object.entries(counts).map(([emoji, count]) => ({ emoji, count }));
}

async function decryptMessageIfNeeded(m, convo = activeConvo.value) {
  if (!m?.isEncrypted || !convo || convo.type !== 'direct') return;
  const myId = store.state.auth.user?.id;
  const peer = otherParticipant(convo);
  if (!myId || !peer?.e2eePublicKey) return;
  const plain = await decryptDirectMessage({
    conversationId: convo._id,
    myUserId: myId,
    peerPublicKeyEncoded: peer.e2eePublicKey,
    ciphertext: m.ciphertext,
    iv: m.iv,
  });
  if (plain !== null) {
    decryptedMap[m._id] = plain;
  }
}

async function scrollToBottom() {
  await nextTick();
  if (messagesContainer.value) {
    messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
  }
}

async function selectConvo(c) {
  activeConvo.value = c;
  replyTarget.value = null;
  editingTarget.value = null;
  await store.dispatch('messaging/setActiveConversation', c._id);
  const { data } = await api.get(`/messaging/conversations/${c._id}/messages`);
  messages.value = data.data || [];
  await Promise.all(messages.value.map((m) => decryptMessageIfNeeded(m, c)));
  await store.dispatch('messaging/markConversationRead', c._id);
  const sock = getSocket();
  if (sock) sock.emit('conversation:join', c._id);
  await scrollToBottom();
}

async function onConversationCreated(convo) {
  store.commit('messaging/UPSERT_CONVERSATION', convo);
  await selectConvo(convo);
}

function onSearchInput() {
  clearTimeout(searchTimer);
  const q = searchQuery.value.trim();
  if (!q) {
    searchResults.value = [];
    return;
  }
  searchTimer = setTimeout(async () => {
    try {
      const { data } = await api.get('/messaging/search', { params: { q } });
      searchResults.value = data.data?.messages || [];
    } catch {
      searchResults.value = [];
    }
  }, 250);
}

async function jumpToSearchResult(rm) {
  const match = conversations.value.find((c) => String(c._id) === String(rm.conversation));
  searchQuery.value = '';
  searchResults.value = [];
  if (match) await selectConvo(match);
}

async function toggleConvoE2ee() {
  if (!activeConvo.value) return;
  const { data } = await api.patch(`/messaging/conversations/${activeConvo.value._id}`, {
    isEncrypted: !activeConvo.value.isEncrypted,
  });
  activeConvo.value = data.data;
  store.commit('messaging/UPSERT_CONVERSATION', data.data);
}

async function updateDisappearing(seconds) {
  if (!activeConvo.value) return;
  const { data } = await api.patch(`/messaging/conversations/${activeConvo.value._id}`, {
    disappearingSeconds: seconds,
  });
  activeConvo.value = data.data;
  store.commit('messaging/UPSERT_CONVERSATION', data.data);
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

function startReply(m) {
  editingTarget.value = null;
  replyTarget.value = m;
}

function startEdit(m) {
  replyTarget.value = null;
  editingTarget.value = m;
  draft.value = m.isEncrypted ? decryptedMap[m._id] || '' : m.content;
}

function cancelComposeMode() {
  replyTarget.value = null;
  editingTarget.value = null;
  draft.value = '';
}

async function send() {
  const text = draft.value.trim();
  if (!text || !activeConvo.value) return;

  const sock = getSocket();
  if (sock) sock.emit('typing:stop', { conversationId: activeConvo.value._id });
  clearTimeout(typingIdleTimer);

  const shouldEncrypt = isDirectE2eeActive.value;
  const peer = otherParticipant(activeConvo.value);
  const myId = store.state.auth.user?.id;

  // Edit existing message
  if (editingTarget.value) {
    const targetId = editingTarget.value._id;
    let body = { content: text, isEncrypted: false };
    if (shouldEncrypt) {
      const enc = await encryptDirectMessage({
        conversationId: activeConvo.value._id,
        myUserId: myId,
        peerPublicKeyEncoded: peer.e2eePublicKey,
        plaintext: text,
      });
      body = { isEncrypted: true, ciphertext: enc.ciphertext, iv: enc.iv };
    }
    const { data } = await api.patch(`/messaging/messages/${targetId}`, body);
    const idx = messages.value.findIndex((x) => x._id === targetId);
    if (idx !== -1) messages.value.splice(idx, 1, data.data);
    if (shouldEncrypt) decryptedMap[targetId] = text;
    editingTarget.value = null;
    draft.value = '';
    return;
  }

  let payload = {
    content: text,
    kind: 'text',
    isEncrypted: false,
    replyTo: replyTarget.value?._id || null,
  };

  if (shouldEncrypt) {
    const enc = await encryptDirectMessage({
      conversationId: activeConvo.value._id,
      myUserId: myId,
      peerPublicKeyEncoded: peer.e2eePublicKey,
      plaintext: text,
    });
    payload = {
      content: '',
      kind: 'text',
      isEncrypted: true,
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      replyTo: replyTarget.value?._id || null,
    };
  }

  const { data } = await api.post(`/messaging/conversations/${activeConvo.value._id}/messages`, payload);
  if (shouldEncrypt) decryptedMap[data.data._id] = text;
  if (!messages.value.some((m) => m._id === data.data._id)) {
    messages.value.push(data.data);
  }
  replyTarget.value = null;
  draft.value = '';
  await scrollToBottom();
}

async function onFileSelected(e) {
  const file = e.target.files?.[0];
  if (!file || !activeConvo.value) return;
  const formData = new FormData();
  formData.append('file', file);
  const uploadRes = await api.post('/messaging/upload', formData);
  const { url, kind } = uploadRes.data.data;

  const { data } = await api.post(`/messaging/conversations/${activeConvo.value._id}/messages`, {
    kind,
    mediaUrl: url,
    content: '',
    isEncrypted: false,
    replyTo: replyTarget.value?._id || null,
  });
  if (!messages.value.some((m) => m._id === data.data._id)) {
    messages.value.push(data.data);
  }
  replyTarget.value = null;
  if (fileInputRef.value) fileInputRef.value.value = '';
  await scrollToBottom();
}

async function toggleVoiceRecording() {
  if (!activeConvo.value) return;
  if (isRecording.value && mediaRecorder) {
    mediaRecorder.stop();
    isRecording.value = false;
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) audioChunks.push(ev.data);
    };
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
      const fd = new FormData();
      fd.append('file', file);
      fd.append('isVoice', 'true');
      const uploadRes = await api.post('/messaging/upload', fd);
      const { data } = await api.post(`/messaging/conversations/${activeConvo.value._id}/messages`, {
        kind: 'voice',
        mediaUrl: uploadRes.data.data.url,
        content: '',
        isEncrypted: false,
      });
      if (!messages.value.some((m) => m._id === data.data._id)) {
        messages.value.push(data.data);
      }
      await scrollToBottom();
    };
    mediaRecorder.start();
    isRecording.value = true;
  } catch {
    store.dispatch('ui/notify', { message: t('messaging.micUnavailable'), variant: 'warning' });
  }
}

async function reactToMessage(messageId, emoji) {
  const { data } = await api.post(`/messaging/messages/${messageId}/react`, { emoji });
  const idx = messages.value.findIndex((m) => m._id === messageId);
  if (idx !== -1) messages.value.splice(idx, 1, data.data);
}

async function translateMsg(m) {
  const targetLang = lang.value === 'ar' ? 'ar' : 'en';
  const { data } = await api.post(`/messaging/messages/${m._id}/translate`, { targetLang });
  translatedMap[m._id] = data.data.translatedText;
}

async function deleteMsg(messageId) {
  await api.delete(`/messaging/messages/${messageId}`);
  messages.value = messages.value.filter((m) => m._id !== messageId);
  store.dispatch('ui/notify', { message: t('messaging.messageDeleted'), variant: 'secondary' });
}

async function initiateCall(callType) {
  const peer = otherParticipant(activeConvo.value);
  if (!peer) return;
  try {
    await startCall({
      peerUser: peer,
      conversationId: activeConvo.value._id,
      callType,
    });
  } catch {
    store.dispatch('ui/notify', { message: t('messaging.micUnavailable'), variant: 'warning' });
  }
}

async function handleSocketMessage(msg) {
  if (!activeConvo.value || String(msg.conversation) !== String(activeConvo.value._id)) return;
  await decryptMessageIfNeeded(msg, activeConvo.value);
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

async function handleMessageUpdated(msg) {
  await decryptMessageIfNeeded(msg, activeConvo.value);
  const idx = messages.value.findIndex((m) => m._id === msg._id);
  if (idx !== -1) messages.value.splice(idx, 1, msg);
}

function handleMessageDeleted({ messageId }) {
  messages.value = messages.value.filter((m) => m._id !== messageId);
}

function handleConversationNew(convo) {
  store.commit('messaging/UPSERT_CONVERSATION', convo);
}

function handleConversationUpdated(convo) {
  store.commit('messaging/UPSERT_CONVERSATION', convo);
  if (activeConvo.value && String(activeConvo.value._id) === String(convo._id)) {
    activeConvo.value = { ...activeConvo.value, ...convo };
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
  // Ensure client-side WebCrypto ECDH P-256 keys exist & publish public key if needed
  const me = store.state.auth.user;
  if (me?.id && globalThis.crypto?.subtle) {
    try {
      await ensureUserE2EEKeys(me.id, me.e2eePublicKey || '', async (pubKey) => {
        await api.patch('/users/me/profile', { e2eePublicKey: pubKey });
      });
    } catch {
      // Non-blocking fallback
    }
  }

  const list = await store.dispatch('messaging/fetchConversations');
  const queryId = route.query.conversation;
  if (list.length > 0) {
    const initial = queryId ? list.find((c) => String(c._id) === String(queryId)) || list[0] : list[0];
    await selectConvo(initial);
  }

  const sock = getSocket();
  if (sock) {
    sock.on('message:new', handleSocketMessage);
    sock.on('message:updated', handleMessageUpdated);
    sock.on('message:deleted', handleMessageDeleted);
    sock.on('conversation:new', handleConversationNew);
    sock.on('conversation:updated', handleConversationUpdated);
    sock.on('typing:start', handleTypingStart);
    sock.on('typing:stop', handleTypingStop);
    sock.on('messages:read', handleMessagesRead);
  }
});

onUnmounted(() => {
  store.dispatch('messaging/setActiveConversation', null);
  clearTimeout(typingIdleTimer);
  clearTimeout(searchTimer);
  Object.values(typingExpiryTimers).forEach((id) => clearTimeout(id));
  const sock = getSocket();
  if (sock) {
    sock.off('message:new', handleSocketMessage);
    sock.off('message:updated', handleMessageUpdated);
    sock.off('message:deleted', handleMessageDeleted);
    sock.off('conversation:new', handleConversationNew);
    sock.off('conversation:updated', handleConversationUpdated);
    sock.off('typing:start', handleTypingStart);
    sock.off('typing:stop', handleTypingStop);
    sock.off('messages:read', handleMessagesRead);
  }
});
</script>

<style scoped>
.veylo-msg-actions {
  opacity: 0.45;
  transition: opacity 0.15s ease;
}
.veylo-msg-row:hover .veylo-msg-actions {
  opacity: 1;
}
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
