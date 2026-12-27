<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('reels.reelsTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('reels.reelsSubtitle') }}</p>
      </div>
      <button class="btn btn-sm veylo-btn-primary" @click="showUpload = !showUpload">
        <i class="bi bi-camera-reels me-1"></i> {{ t('reels.uploadReel') }}
      </button>
    </div>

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

    <div class="row g-4">
      <div v-for="r in reels" :key="r._id" class="col-md-6 col-xl-4">
        <div class="veylo-card overflow-hidden">
          <video :src="r.videoUrl" :poster="r.coverUrl" controls loop playsinline class="w-100 bg-black" style="height: 440px; object-fit: cover"></video>
          <div class="p-3">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <strong>@{{ r.author?.username }}</strong>
              <button class="btn btn-sm veylo-btn-ghost" @click="likeReel(r)">
                <i class="bi bi-heart-fill text-danger me-1"></i> {{ r.stats?.likesCount || 0 }}
              </button>
            </div>
            <p class="small mb-1">{{ r.caption }}</p>
            <div class="small veylo-text-muted"><i class="bi bi-music-note-beamed me-1"></i> {{ r.audioTitle }}</div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import MediaDropzone from '@/components/common/MediaDropzone.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();
const reels = ref([]);
const showUpload = ref(false);
const reelFile = ref(null);
const form = reactive({ videoUrl: '', caption: '', audioTitle: 'Original Audio' });

async function load() {
  const { data } = await api.get('/reels');
  reels.value = data.data || [];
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
}

async function likeReel(r) {
  const { data } = await api.post(`/reels/${r._id}/like`);
  r.stats.likesCount += data.data.liked ? 1 : -1;
}

onMounted(load);
</script>
