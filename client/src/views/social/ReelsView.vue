<template>
  <AppShell>
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h3 class="fw-bold mb-1">{{ t('reels.reelsTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('reels.reelsSubtitle') }}</p>
      </div>
      <div class="d-flex align-items-center gap-2">
        <div class="btn-group btn-group-sm" role="group">
          <button
            type="button"
            class="btn"
            :class="viewMode === 'vertical' ? 'veylo-btn-primary' : 'veylo-btn-ghost'"
            @click="viewMode = 'vertical'"
          >
            <i class="bi bi-phone me-1"></i> {{ t('reels.verticalView') }}
          </button>
          <button
            type="button"
            class="btn"
            :class="viewMode === 'grid' ? 'veylo-btn-primary' : 'veylo-btn-ghost'"
            @click="viewMode = 'grid'"
          >
            <i class="bi bi-grid me-1"></i> {{ t('reels.gridView') }}
          </button>
        </div>
        <button class="btn btn-sm veylo-btn-primary" @click="showUpload = !showUpload">
          <i class="bi bi-camera-reels me-1"></i> {{ t('reels.uploadReel') }}
        </button>
      </div>
    </div>

    <!-- Upload Drawer -->
    <div v-if="showUpload" class="veylo-card p-3 mb-4">
      <div class="row g-3">
        <div class="col-md-5">
          <MediaDropzone v-model="reelFile" accept="video/*" compact />
        </div>
        <div class="col-md-7 d-flex flex-column gap-2 justify-content-between">
          <input v-model="form.videoUrl" class="form-control form-control-sm" :placeholder="t('reels.orPasteVideoUrl')" />
          <input v-model="form.caption" class="form-control form-control-sm" :placeholder="t('reels.captionHashtagsPlaceholder')" />
          <div class="d-flex gap-2">
            <input v-model="form.audioTitle" class="form-control form-control-sm" :placeholder="t('reels.audioTrackPlaceholder')" />
            <button class="btn btn-sm veylo-btn-primary px-4 text-nowrap" @click="createReel">{{ t('feed.publish') }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Full-Screen Vertical Snap-Scroll Player -->
    <div
      v-if="viewMode === 'vertical'"
      ref="snapContainer"
      class="veylo-reels-snap rounded-4"
      tabindex="0"
      @keydown="handleSnapKeydown"
    >
      <div
        v-for="(r, idx) in reels"
        :key="r._id"
        :data-reel-index="idx"
        class="veylo-reel-slide position-relative bg-black rounded-4 overflow-hidden"
      >
        <video
          :ref="(el) => setVideoRef(el, idx)"
          :src="r.videoUrl"
          :poster="r.coverUrl"
          :muted="isMuted"
          loop
          playsinline
          class="w-100 h-100"
          style="object-fit: cover"
          @click="togglePlay(idx)"
        ></video>

        <!-- Bottom Gradient Info Overlay -->
        <div class="veylo-reel-overlay position-absolute bottom-0 start-0 end-0 p-3 text-white">
          <div class="d-flex align-items-center gap-2 mb-2">
            <router-link :to="`/profile/${r.author?.username}`" class="d-flex align-items-center gap-2 text-white text-decoration-none">
              <img
                :src="r.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${r.author?.username}`"
                class="veylo-avatar"
                style="width: 34px; height: 34px"
                alt=""
              />
              <span class="fw-bold">@{{ r.author?.username }}</span>
            </router-link>
            <HumanIdBadge :verified="r.author?.isVerifiedHuman" compact />
          </div>
          <p class="small mb-2 text-white" style="max-width: 82%">
            <RichText :text="r.caption" />
          </p>
          <div class="small text-white-50">
            <i class="bi bi-music-note-beamed me-1"></i> {{ r.audioTitle }}
          </div>
        </div>

        <!-- Floating Action Rail -->
        <div class="veylo-reel-actions position-absolute end-0 bottom-0 p-3 d-flex flex-column align-items-center gap-3">
          <button type="button" class="btn veylo-reel-action-btn" :class="{ active: r.viewerLiked }" @click="likeReel(r)">
            <i class="bi" :class="r.viewerLiked ? 'bi-heart-fill text-danger' : 'bi-heart-fill'"></i>
            <span>{{ r.stats?.likesCount || 0 }}</span>
          </button>

          <button type="button" class="btn veylo-reel-action-btn" @click="openComments(r)">
            <i class="bi bi-chat-dots-fill"></i>
            <span>{{ r.stats?.commentsCount || 0 }}</span>
          </button>

          <button type="button" class="btn veylo-reel-action-btn" :class="{ active: r.viewerSaved }" :title="t('reels.save')" @click="saveReel(r)">
            <i class="bi" :class="r.viewerSaved ? 'bi-bookmark-fill text-warning' : 'bi-bookmark'"></i>
            <span>{{ r.stats?.savesCount || 0 }}</span>
          </button>

          <button type="button" class="btn veylo-reel-action-btn" :title="t('reels.share')" @click="shareReel(r)">
            <i class="bi bi-share-fill"></i>
            <span>{{ r.stats?.sharesCount || 0 }}</span>
          </button>

          <button type="button" class="btn veylo-reel-action-btn" :title="isMuted ? t('reels.unmute') : t('reels.mute')" @click="isMuted = !isMuted">
            <i class="bi" :class="isMuted ? 'bi-volume-mute-fill' : 'bi-volume-up-fill'"></i>
          </button>

          <button type="button" class="btn veylo-reel-action-btn" :title="t('post.report')" @click="reportReel(r)">
            <i class="bi bi-flag"></i>
          </button>
        </div>
      </div>
    </div>

    <!-- Grid View -->
    <div v-else class="row g-4">
      <div v-for="r in reels" :key="r._id" class="col-md-6 col-xl-4">
        <div class="veylo-card overflow-hidden">
          <video :src="r.videoUrl" :poster="r.coverUrl" controls loop playsinline class="w-100 bg-black" style="height: 440px; object-fit: cover"></video>
          <div class="p-3">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <strong>@{{ r.author?.username }}</strong>
              <div class="d-flex gap-1">
                <button class="btn btn-sm veylo-btn-ghost" @click="likeReel(r)">
                  <i class="bi bi-heart-fill text-danger me-1"></i> {{ r.stats?.likesCount || 0 }}
                </button>
                <button class="btn btn-sm veylo-btn-ghost" @click="openComments(r)">
                  <i class="bi bi-chat-dots me-1"></i> {{ r.stats?.commentsCount || 0 }}
                </button>
              </div>
            </div>
            <p class="small mb-1"><RichText :text="r.caption" /></p>
            <div class="small veylo-text-muted"><i class="bi bi-music-note-beamed me-1"></i> {{ r.audioTitle }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Slide-out Reel Comments Drawer -->
    <Teleport to="body">
      <div
        v-if="activeReelForComments"
        class="position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-end"
        style="background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(3px); z-index: 1100"
        role="dialog"
        aria-modal="true"
        @click.self="closeComments"
      >
        <div class="veylo-card rounded-0 h-100 d-flex flex-column p-3" style="width: min(400px, 100vw)">
          <div class="d-flex justify-content-between align-items-center pb-2 border-bottom mb-3" style="border-color: var(--veylo-border) !important">
            <h6 class="fw-bold mb-0">{{ t('reels.commentsTitle') }}</h6>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="closeComments">
              <i class="bi bi-x-lg"></i>
            </button>
          </div>

          <div class="flex-grow-1 overflow-auto d-flex flex-column gap-2 mb-3">
            <div v-if="reelComments.length === 0" class="small veylo-text-muted text-center py-4">
              {{ t('reels.noCommentsYet') }}
            </div>
            <div v-for="c in reelComments" :key="c._id" class="p-2 rounded-3" style="background: var(--veylo-surface-2)">
              <div class="d-flex align-items-center gap-2 mb-1">
                <img
                  :src="c.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${c.author?.username}`"
                  class="veylo-avatar"
                  style="width: 24px; height: 24px"
                  alt=""
                />
                <span class="small fw-semibold">@{{ c.author?.username }}</span>
              </div>
              <div class="small"><RichText :text="c.content" /></div>
            </div>
          </div>

          <form @submit.prevent="submitReelComment" class="d-flex gap-2">
            <input
              v-model="newReelComment"
              type="text"
              class="form-control form-control-sm"
              :placeholder="t('reels.addCommentPlaceholder')"
            />
            <button type="submit" class="btn btn-sm veylo-btn-primary px-3">{{ t('feed.publish') }}</button>
          </form>
        </div>
      </div>
    </Teleport>
  </AppShell>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, nextTick } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import MediaDropzone from '@/components/common/MediaDropzone.vue';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import RichText from '@/components/common/RichText.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();
const reels = ref([]);
const viewMode = ref('vertical');
const showUpload = ref(false);
const reelFile = ref(null);
const isMuted = ref(true);
const snapContainer = ref(null);
const videoRefs = new Map();
let observer = null;

const activeReelForComments = ref(null);
const reelComments = ref([]);
const newReelComment = ref('');

const form = reactive({ videoUrl: '', caption: '', audioTitle: 'Original Audio' });

function setVideoRef(el, idx) {
  if (el) videoRefs.set(idx, el);
  else videoRefs.delete(idx);
}

function togglePlay(idx) {
  const vid = videoRefs.get(idx);
  if (!vid) return;
  if (vid.paused) vid.play?.().catch(() => {});
  else vid.pause?.();
}

function setupObserver() {
  observer?.disconnect();
  if (typeof IntersectionObserver === 'undefined' || !snapContainer.value) return;
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const idx = Number(entry.target.getAttribute('data-reel-index'));
        const vid = videoRefs.get(idx);
        if (!vid) continue;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          vid.play?.().catch(() => {});
        } else {
          vid.pause?.();
        }
      }
    },
    { root: snapContainer.value, threshold: 0.6 }
  );
  snapContainer.value.querySelectorAll('.veylo-reel-slide').forEach((el) => observer.observe(el));
}

function handleSnapKeydown(e) {
  if (!snapContainer.value) return;
  const slideHeight = snapContainer.value.clientHeight || 500;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    snapContainer.value.scrollBy?.({ top: slideHeight, behavior: 'smooth' });
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    snapContainer.value.scrollBy?.({ top: -slideHeight, behavior: 'smooth' });
  }
}

async function load() {
  const { data } = await api.get('/reels');
  reels.value = data.data || [];
  await nextTick();
  setupObserver();
}

async function createReel() {
  if (!form.videoUrl.trim() && !reelFile.value) return;
  let payload;
  if (reelFile.value) {
    payload = new FormData();
    payload.append('video', reelFile.value);
    payload.append('caption', form.caption);
    payload.append('audioTitle', form.audioTitle);
  } else {
    payload = { ...form };
  }
  const { data } = await api.post('/reels', payload);
  reels.value.unshift(data.data);
  form.videoUrl = '';
  form.caption = '';
  reelFile.value = null;
  showUpload.value = false;
  store.dispatch('ui/notify', { message: t('reels.reelQueuedToast'), variant: 'success' });
  await nextTick();
  setupObserver();
}

async function likeReel(r) {
  const { data } = await api.post(`/reels/${r._id}/like`);
  r.viewerLiked = Boolean(data.data.liked);
  r.stats = { ...(r.stats || {}), likesCount: data.data.likesCount ?? Math.max(0, (r.stats?.likesCount || 0) + (r.viewerLiked ? 1 : -1)) };
}

async function saveReel(r) {
  const { data } = await api.post(`/reels/${r._id}/save`);
  r.viewerSaved = Boolean(data.data.saved);
  r.stats = { ...(r.stats || {}), savesCount: data.data.savesCount ?? 0 };
  store.dispatch('ui/notify', {
    message: r.viewerSaved ? t('reels.savedToast') : t('reels.unsavedToast'),
    variant: 'info',
  });
}

async function shareReel(r) {
  const { data } = await api.post(`/reels/${r._id}/share`);
  r.stats = { ...(r.stats || {}), sharesCount: data.data.sharesCount ?? (r.stats?.sharesCount || 0) + 1 };
  const url = `${window.location.origin}/reels?id=${r._id}`;
  navigator.clipboard?.writeText(url).catch(() => {});
  store.dispatch('ui/notify', { message: t('reels.sharedToast'), variant: 'success' });
}

async function reportReel(r) {
  await api.post('/privacy/reports', {
    targetType: 'reel',
    targetId: r._id,
    reason: 'other',
    details: 'Reported from Reels player',
  });
  store.dispatch('ui/notify', { message: t('reels.reportedToast'), variant: 'warning' });
}

async function openComments(r) {
  activeReelForComments.value = r;
  reelComments.value = [];
  const { data } = await api.get(`/reels/${r._id}/comments`);
  reelComments.value = data.data || [];
}

function closeComments() {
  activeReelForComments.value = null;
  reelComments.value = [];
  newReelComment.value = '';
}

async function submitReelComment() {
  if (!activeReelForComments.value || !newReelComment.value.trim()) return;
  const target = activeReelForComments.value;
  const { data } = await api.post(`/reels/${target._id}/comments`, {
    content: newReelComment.value.trim(),
  });
  reelComments.value.push(data.data);
  target.stats = { ...(target.stats || {}), commentsCount: (target.stats?.commentsCount || 0) + 1 };
  newReelComment.value = '';
}

onMounted(load);
onUnmounted(() => {
  observer?.disconnect();
});
</script>

<style scoped>
.veylo-reels-snap {
  scroll-snap-type: y mandatory;
  overflow-y: auto;
  height: calc(100vh - 190px);
  min-height: 520px;
  max-width: 460px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  outline: none;
}
.veylo-reel-slide {
  scroll-snap-align: start;
  flex: 0 0 100%;
  height: 100%;
}
.veylo-reel-overlay {
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.8));
}
.veylo-reel-overlay :deep(.veylo-rich-link) {
  color: #c4b5fd;
}
.veylo-reel-action-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  color: #ffffff;
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 16px;
  min-width: 48px;
  padding: 0.45rem 0.5rem;
  font-size: 0.72rem;
  backdrop-filter: blur(6px);
}
.veylo-reel-action-btn i {
  font-size: 1.15rem;
}
.veylo-reel-action-btn:hover {
  background: rgba(79, 70, 229, 0.65);
  color: #ffffff;
}
</style>
