<template>
  <Teleport to="body">
    <div
      v-if="show && activeStory"
      class="veylo-story-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-sm-3"
      role="dialog"
      aria-modal="true"
      @click.self="close"
    >
      <!-- Desktop Prev Arrow -->
      <button
        v-if="stories.length > 1"
        type="button"
        class="btn btn-dark bg-opacity-50 text-white rounded-circle d-none d-sm-flex align-items-center justify-content-center veylo-story-arrow me-2"
        aria-label="Previous story"
        @click.stop="prevStory"
      >
        <i :class="lang === 'ar' ? 'bi bi-chevron-right' : 'bi bi-chevron-left'"></i>
      </button>

      <!-- Story Frame -->
      <div
        class="veylo-story-frame position-relative rounded-4 overflow-hidden d-flex flex-column shadow-lg"
        :style="{ background: activeStory.mediaUrl ? '#000' : activeStory.backgroundColor || '#4F46E5' }"
        @mousedown="onPressStart"
        @mouseup="onPressEnd"
        @mouseleave="onPressEnd"
        @touchstart.passive="onPressStart"
        @touchend="onPressEnd"
      >
        <!-- Segmented Auto-Advancing Progress Bars -->
        <div class="veylo-story-progress-row d-flex gap-1 p-2 pb-1 position-absolute top-0 start-0 end-0" style="z-index: 6">
          <div v-for="(s, i) in stories" :key="s._id" class="veylo-story-seg flex-grow-1 rounded-pill overflow-hidden">
            <div
              class="veylo-story-seg-fill h-100"
              :style="{
                width: i < currentIndex ? '100%' : i === currentIndex ? `${progress}%` : '0%',
              }"
            ></div>
          </div>
        </div>

        <!-- Top Author Bar -->
        <div class="veylo-story-header d-flex align-items-center justify-content-between px-3 pt-4 pb-2 position-absolute top-0 start-0 end-0 text-white" style="z-index: 6">
          <router-link
            :to="`/profile/${activeStory.author?.username}`"
            class="d-flex align-items-center gap-2 text-white text-decoration-none"
            @click="close"
          >
            <img
              :src="activeStory.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${activeStory.author?.username}`"
              class="veylo-avatar"
              style="width: 34px; height: 34px"
              alt=""
            />
            <div>
              <div class="small fw-bold lh-sm">{{ activeStory.author?.fullName }}</div>
              <div class="small opacity-75" style="font-size: 0.72rem">
                @{{ activeStory.author?.username }}
                <span v-if="isPaused" class="ms-1">· {{ t('stories.paused') }}</span>
              </div>
            </div>
          </router-link>

          <button
            type="button"
            class="btn btn-sm btn-dark bg-opacity-50 text-white rounded-circle"
            style="width: 32px; height: 32px"
            :aria-label="t('stories.closeViewer')"
            @click.stop="close"
          >
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <!-- Tap Zones (RTL-aware) -->
        <div class="veylo-story-tap-zone start" @click.stop="onTapEdge('start')"></div>
        <div class="veylo-story-tap-zone end" @click.stop="onTapEdge('end')"></div>

        <!-- Story Media Content -->
        <div class="flex-grow-1 d-flex align-items-center justify-content-center p-3 text-center text-white">
          <video
            v-if="activeStory.mediaKind === 'video' && activeStory.mediaUrl"
            ref="videoRef"
            :src="activeStory.mediaUrl"
            autoplay
            playsinline
            class="w-100 h-100"
            style="object-fit: contain; max-height: 75vh"
            @timeupdate="onVideoTimeUpdate"
            @ended="nextStory"
          ></video>
          <img
            v-else-if="activeStory.mediaUrl"
            :src="activeStory.mediaUrl"
            class="img-fluid rounded-3"
            style="max-height: 72vh; object-fit: contain"
            :alt="activeStory.caption"
          />
          <h4 v-else class="fw-bold px-3 mb-0">{{ activeStory.caption }}</h4>
        </div>

        <!-- Bottom Overlay: Caption, Reactions, Reply via DM or Author Viewers -->
        <div class="veylo-story-footer p-3 text-white position-relative" style="z-index: 6" @mousedown.stop @touchstart.stop>
          <div v-if="activeStory.mediaUrl && activeStory.caption" class="small mb-2 text-center">
            {{ activeStory.caption }}
          </div>

          <!-- Author Mode: Viewers Button -->
          <div v-if="isOwnStory" class="d-flex justify-content-center">
            <button
              type="button"
              class="btn btn-sm btn-light bg-opacity-25 text-white border-0 rounded-pill px-3"
              @click.stop="openViewersDrawer"
            >
              <i class="bi bi-eye me-1"></i>
              {{ activeStory.viewsCount || 0 }} · {{ t('stories.viewersTitle') }}
            </button>
          </div>

          <!-- Viewer Mode: Quick Reactions + Reply via DM -->
          <template v-else>
            <div class="d-flex justify-content-center gap-2 mb-2">
              <button
                v-for="emoji in STORY_REACTIONS"
                :key="emoji"
                type="button"
                class="btn btn-sm rounded-circle veylo-story-react-btn"
                :data-story-reaction="emoji"
                @click.stop="sendReaction(emoji)"
              >
                {{ emoji }}
              </button>
            </div>
            <form @submit.prevent="sendReply" class="d-flex align-items-center gap-2">
              <EmojiPickerButton
                placement="top"
                align="start"
                button-class="btn btn-sm btn-dark bg-opacity-50 text-white border-0 rounded-circle"
                @select="(e) => (replyText += e)"
              />
              <input
                v-model="replyText"
                type="text"
                class="form-control form-control-sm rounded-pill veylo-story-reply-input"
                :placeholder="t('stories.replyPlaceholder')"
                @focus="isTyping = true"
                @blur="isTyping = false"
              />
              <button type="submit" class="btn btn-sm veylo-btn-primary rounded-pill px-3 text-nowrap">
                {{ t('common.send') }}
              </button>
            </form>
          </template>
        </div>

        <!-- Author Viewers Drawer -->
        <div
          v-if="showViewers"
          class="veylo-story-viewers position-absolute bottom-0 start-0 end-0 p-3 rounded-top-4 shadow-lg"
          style="background: var(--veylo-surface); color: var(--veylo-text); max-height: 55%; overflow-y: auto; z-index: 10"
          @click.stop
        >
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="fw-bold mb-0">{{ t('stories.viewersTitle') }} ({{ viewers.length }})</h6>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="closeViewersDrawer">
              <i class="bi bi-x-lg"></i>
            </button>
          </div>
          <div v-if="viewers.length === 0" class="small veylo-text-muted text-center py-3">
            {{ t('stories.noViewersYet') }}
          </div>
          <div v-for="v in viewers" :key="v._id" class="d-flex align-items-center justify-content-between py-2 border-bottom" style="border-color: var(--veylo-border) !important">
            <div class="d-flex align-items-center gap-2">
              <img
                :src="v.viewer?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${v.viewer?.username}`"
                class="veylo-avatar"
                style="width: 30px; height: 30px"
                alt=""
              />
              <div>
                <div class="small fw-semibold">{{ v.viewer?.fullName }}</div>
                <div class="small veylo-text-muted">@{{ v.viewer?.username }}</div>
              </div>
            </div>
            <span v-if="v.reaction" class="fs-5">{{ v.reaction }}</span>
          </div>
        </div>
      </div>

      <!-- Desktop Next Arrow -->
      <button
        v-if="stories.length > 1"
        type="button"
        class="btn btn-dark bg-opacity-50 text-white rounded-circle d-none d-sm-flex align-items-center justify-content-center veylo-story-arrow ms-2"
        aria-label="Next story"
        @click.stop="nextStory"
      >
        <i :class="lang === 'ar' ? 'bi bi-chevron-left' : 'bi bi-chevron-right'"></i>
      </button>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import { useI18n } from '@/composables/useI18n';

const STORY_REACTIONS = ['❤️', '🔥', '😂', '👏', '😮', '🙏'];
const STORY_DURATION_MS = 5000;

const props = defineProps({
  show: { type: Boolean, default: false },
  stories: { type: Array, default: () => [] },
  startIndex: { type: Number, default: 0 },
});
const emit = defineEmits(['close', 'reacted']);

const store = useStore();
const { lang, t } = useI18n();

const currentIndex = ref(props.startIndex || 0);
const progress = ref(0);
const isHolding = ref(false);
const isTyping = ref(false);
const showViewers = ref(false);
const viewers = ref([]);
const replyText = ref('');
const videoRef = ref(null);
let tickTimer = null;

const isPaused = computed(() => isHolding.value || isTyping.value || showViewers.value);
const activeStory = computed(() => props.stories[currentIndex.value] || null);
const currentUserId = computed(() => String(store.state.auth.user?.id || ''));
const isOwnStory = computed(
  () => activeStory.value && String(activeStory.value.author?._id || activeStory.value.author) === currentUserId.value
);

function startTimer() {
  stopTimer();
  progress.value = 0;
  if (!props.show || !activeStory.value || activeStory.value.mediaKind === 'video') return;
  const stepMs = 100;
  const increment = (stepMs / STORY_DURATION_MS) * 100;
  tickTimer = setInterval(() => {
    if (isPaused.value) return;
    progress.value = Math.min(100, progress.value + increment);
    if (progress.value >= 100) {
      nextStory();
    }
  }, stepMs);
}

function stopTimer() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

async function markViewed(story) {
  if (!story?._id) return;
  try {
    await api.post(`/stories/${story._id}/view`);
  } catch {
    // ignore
  }
}

function onVideoTimeUpdate(e) {
  const el = e?.target;
  if (!el || !el.duration) return;
  progress.value = Math.min(100, (el.currentTime / el.duration) * 100);
}

function onPressStart() {
  isHolding.value = true;
  videoRef.value?.pause?.();
}

function onPressEnd() {
  isHolding.value = false;
  if (!isPaused.value) videoRef.value?.play?.().catch(() => {});
}

function onTapEdge(edge) {
  const goPrev = lang.value === 'ar' ? edge === 'end' : edge === 'start';
  if (goPrev) prevStory();
  else nextStory();
}

function nextStory() {
  showViewers.value = false;
  replyText.value = '';
  if (currentIndex.value < props.stories.length - 1) {
    currentIndex.value += 1;
  } else {
    close();
  }
}

function prevStory() {
  showViewers.value = false;
  replyText.value = '';
  if (currentIndex.value > 0) {
    currentIndex.value -= 1;
  } else {
    progress.value = 0;
  }
}

function close() {
  stopTimer();
  showViewers.value = false;
  replyText.value = '';
  isTyping.value = false;
  isHolding.value = false;
  emit('close');
}

async function sendReaction(emoji) {
  if (!activeStory.value) return;
  await api.post(`/stories/${activeStory.value._id}/view`, { reaction: emoji });
  emit('reacted', { storyId: activeStory.value._id, reaction: emoji });
  store.dispatch('ui/notify', {
    message: t('stories.reactionSentToast', { emoji }),
    variant: 'success',
  });
}

async function sendReply() {
  if (!activeStory.value || !replyText.value.trim()) return;
  const content = replyText.value.trim();
  await api.post(`/stories/${activeStory.value._id}/reply`, { content });
  replyText.value = '';
  isTyping.value = false;
  store.dispatch('ui/notify', { message: t('stories.replySentToast'), variant: 'success' });
}

async function openViewersDrawer() {
  if (!activeStory.value) return;
  showViewers.value = true;
  viewers.value = [];
  const { data } = await api.get(`/stories/${activeStory.value._id}/viewers`);
  viewers.value = data.data || [];
}

function closeViewersDrawer() {
  showViewers.value = false;
}

function onKeydown(e) {
  if (!props.show) return;
  if (e.key === 'Escape') close();
  else if (e.key === 'ArrowRight') lang.value === 'ar' ? prevStory() : nextStory();
  else if (e.key === 'ArrowLeft') lang.value === 'ar' ? nextStory() : prevStory();
}

watch(
  () => [props.show, props.startIndex],
  ([visible, idx]) => {
    if (visible) {
      currentIndex.value = Math.min(Math.max(idx || 0, 0), Math.max(props.stories.length - 1, 0));
      markViewed(activeStory.value);
      startTimer();
    } else {
      stopTimer();
    }
  }
);

watch(currentIndex, () => {
  if (!props.show) return;
  markViewed(activeStory.value);
  startTimer();
});

onMounted(() => window.addEventListener('keydown', onKeydown));
onUnmounted(() => {
  stopTimer();
  window.removeEventListener('keydown', onKeydown);
});
</script>

<style scoped>
.veylo-story-backdrop {
  background: rgba(8, 11, 19, 0.92);
  backdrop-filter: blur(8px);
  z-index: 1130;
}
.veylo-story-frame {
  width: min(410px, 95vw);
  height: min(720px, 92vh);
}
.veylo-story-seg {
  height: 3px;
  background: rgba(255, 255, 255, 0.3);
}
.veylo-story-seg-fill {
  background: #ffffff;
  transition: width 0.1s linear;
}
.veylo-story-header {
  background: linear-gradient(rgba(0, 0, 0, 0.65), transparent);
}
.veylo-story-footer {
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.78));
}
.veylo-story-tap-zone {
  position: absolute;
  top: 72px;
  bottom: 120px;
  width: 38%;
  z-index: 4;
  cursor: pointer;
}
.veylo-story-tap-zone.start {
  inset-inline-start: 0;
}
.veylo-story-tap-zone.end {
  inset-inline-end: 0;
}
.veylo-story-react-btn {
  width: 36px;
  height: 36px;
  font-size: 1.15rem;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.25);
  transition: transform 0.14s ease;
}
.veylo-story-react-btn:hover {
  transform: scale(1.22);
  background: rgba(255, 255, 255, 0.28);
}
.veylo-story-arrow {
  width: 44px;
  height: 44px;
}
.veylo-story-reply-input {
  background-color: rgba(15, 23, 42, 0.58) !important;
  color: #ffffff !important;
  border-color: rgba(255, 255, 255, 0.28) !important;
}
.veylo-story-reply-input::placeholder {
  color: rgba(255, 255, 255, 0.72) !important;
}
</style>
