<template>
  <div class="veylo-card p-3 mb-3">
    <div class="d-flex align-items-center gap-3 overflow-auto pb-1">
      <router-link to="/stories" class="text-decoration-none text-center flex-shrink-0" style="width: 72px">
        <div
          class="rounded-circle d-flex align-items-center justify-content-center mx-auto mb-1"
          style="width: 56px; height: 56px; background: var(--veylo-gradient); color: #fff"
        >
          <i class="bi bi-plus-lg fs-4"></i>
        </div>
        <div class="small text-truncate" style="color: var(--veylo-text)">{{ t('stories.addStory') }}</div>
      </router-link>

      <button
        v-for="s in stories"
        :key="s._id"
        type="button"
        class="btn p-0 border-0 text-center flex-shrink-0"
        style="width: 72px"
        @click="openStory(s)"
      >
        <div class="p-1 rounded-circle mx-auto mb-1" style="width: 58px; height: 58px; background: var(--veylo-gradient)">
          <img
            :src="s.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${s.author?.username}`"
            class="rounded-circle w-100 h-100 object-fit-cover bg-white"
            :alt="s.author?.fullName"
          />
        </div>
        <div class="small text-truncate" style="color: var(--veylo-text)">{{ s.author?.fullName?.split(' ')[0] }}</div>
      </button>
    </div>

    <!-- Active Story Modal -->
    <div
      v-if="activeStory"
      class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(0, 0, 0, 0.8); z-index: 1080"
      @click.self="activeStory = null"
    >
      <div class="veylo-card overflow-hidden position-relative" style="max-width: 400px; width: 100%">
        <div class="p-3 d-flex justify-content-between align-items-center border-bottom">
          <div class="fw-semibold">{{ activeStory.author?.fullName }}</div>
          <button class="btn btn-sm veylo-btn-ghost" @click="activeStory = null"><i class="bi bi-x-lg"></i></button>
        </div>
        <div
          class="d-flex align-items-center justify-content-center text-white p-4 text-center"
          :style="{
            minHeight: '340px',
            background: activeStory.mediaUrl ? '#000' : activeStory.backgroundColor || '#4F46E5',
          }"
        >
          <video
            v-if="activeStory.mediaKind === 'video' && activeStory.mediaUrl"
            :src="activeStory.mediaUrl"
            controls
            autoplay
            playsinline
            class="w-100 rounded"
            style="max-height: 360px"
          ></video>
          <img v-else-if="activeStory.mediaUrl" :src="activeStory.mediaUrl" class="img-fluid rounded" style="max-height: 360px" />
          <h5 v-else class="fw-bold">{{ activeStory.caption }}</h5>
        </div>
        <div v-if="activeStory.mediaUrl && activeStory.caption" class="p-3 small">{{ activeStory.caption }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '@/services/api';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const stories = ref([]);
const activeStory = ref(null);

onMounted(async () => {
  try {
    const { data } = await api.get('/stories');
    stories.value = data.data || [];
  } catch {
    // ignore
  }
});

async function openStory(s) {
  activeStory.value = s;
  try {
    await api.post(`/stories/${s._id}/view`);
  } catch {
    // ignore
  }
}
</script>
