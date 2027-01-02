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
        v-for="(s, idx) in stories"
        :key="s._id"
        type="button"
        class="btn p-0 border-0 text-center flex-shrink-0"
        style="width: 72px"
        @click="openStoryAt(idx)"
      >
        <div class="p-1 rounded-circle mx-auto mb-1" style="width: 58px; height: 58px; background: var(--veylo-gradient)">
          <img
            :src="s.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${s.author?.username}`"
            class="rounded-circle w-100 h-100 object-fit-cover"
            style="background: var(--veylo-surface-2)"
            :alt="s.author?.fullName"
          />
        </div>
        <div class="small text-truncate" style="color: var(--veylo-text)">{{ s.author?.fullName?.split(' ')[0] }}</div>
      </button>
    </div>

    <StoryViewerModal
      :show="viewerOpen"
      :stories="stories"
      :start-index="viewerStartIndex"
      @close="viewerOpen = false"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '@/services/api';
import StoryViewerModal from '@/components/stories/StoryViewerModal.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const stories = ref([]);
const viewerOpen = ref(false);
const viewerStartIndex = ref(0);

onMounted(async () => {
  try {
    const { data } = await api.get('/stories');
    stories.value = data.data || [];
  } catch {
    // ignore
  }
});

function openStoryAt(idx) {
  viewerStartIndex.value = idx;
  viewerOpen.value = true;
}
</script>
