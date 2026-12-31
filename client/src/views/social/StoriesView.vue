<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('stories.storiesTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('stories.storiesSubtitle') }}</p>
      </div>
    </div>

    <div class="veylo-card p-3 mb-4">
      <h6 class="fw-bold mb-3">{{ t('stories.createStoryTitle') }}</h6>
      <div class="row g-3">
        <div class="col-md-5">
          <MediaDropzone
            v-model="storyFile"
            accept="image/*,video/*"
            compact
            enable-crop
            allow-ratio-switch
            :aspect-ratio="9 / 16"
            :max-output-width="1080"
            :min-recommended-width="480"
          />
        </div>
        <div class="col-md-7 d-flex flex-column gap-2 justify-content-between">
          <div class="d-flex gap-2 align-items-center">
            <input v-model="caption" class="form-control form-control-sm" :placeholder="t('stories.storyCaptionPlaceholder')" />
            <EmojiPickerButton placement="bottom" align="end" @select="(e) => (caption += e)" />
          </div>
          <input v-model="mediaUrl" class="form-control form-control-sm" :placeholder="t('stories.orPasteUrl')" />
          <div class="d-flex gap-2">
            <select v-model="privacy" class="form-select form-select-sm w-auto">
              <option value="public">{{ t('common.public') }}</option>
              <option value="followers">{{ t('common.followers') }}</option>
              <option value="close_friends">{{ t('common.closeFriends') }}</option>
            </select>
            <button class="btn btn-sm veylo-btn-primary px-4 ms-auto" @click="createStory">{{ t('stories.shareStory') }}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div v-for="(s, idx) in stories" :key="s._id" class="col-sm-6 col-md-4 col-xl-3">
        <div
          class="veylo-card overflow-hidden h-100 d-flex flex-column"
          style="cursor: pointer"
          @click="openViewer(idx)"
        >
          <div
            class="d-flex align-items-center justify-content-center text-white p-3 text-center flex-grow-1"
            :style="{ minHeight: '220px', background: s.mediaUrl ? '#000' : s.backgroundColor || '#4F46E5' }"
          >
            <video
              v-if="s.mediaKind === 'video' && s.mediaUrl"
              :src="s.mediaUrl"
              controls
              muted
              playsinline
              class="w-100 rounded"
              style="max-height: 210px"
            ></video>
            <img v-else-if="s.mediaUrl" :src="s.mediaUrl" class="img-fluid rounded" style="max-height: 210px; object-fit: cover" :alt="s.caption || s.author?.fullName || ''" />
            <div v-else class="fw-bold">{{ s.caption }}</div>
          </div>
          <div class="p-2 d-flex justify-content-between align-items-center small">
            <span class="fw-semibold">{{ s.author?.fullName }}</span>
            <span class="veylo-text-muted"><i class="bi bi-eye"></i> {{ s.viewsCount }}</span>
          </div>
        </div>
      </div>
    </div>

    <StoryViewerModal
      :show="viewerOpen"
      :stories="stories"
      :start-index="viewerStartIndex"
      @close="viewerOpen = false"
    />
  </AppShell>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import MediaDropzone from '@/components/common/MediaDropzone.vue';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import StoryViewerModal from '@/components/stories/StoryViewerModal.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();
const stories = ref([]);
const caption = ref('');
const mediaUrl = ref('');
const storyFile = ref(null);
const privacy = ref('public');
const viewerOpen = ref(false);
const viewerStartIndex = ref(0);

function openViewer(idx) {
  viewerStartIndex.value = idx;
  viewerOpen.value = true;
}

async function load() {
  const { data } = await api.get('/stories');
  stories.value = data.data || [];
}

async function createStory() {
  if (!caption.value.trim() && !mediaUrl.value.trim() && !storyFile.value) return;
  let payload;
  if (storyFile.value) {
    payload = new FormData();
    payload.append('file', storyFile.value);
    payload.append('caption', caption.value);
    payload.append('privacy', privacy.value);
  } else {
    payload = {
      caption: caption.value,
      mediaUrl: mediaUrl.value,
      mediaKind: mediaUrl.value ? 'image' : 'text',
      privacy: privacy.value,
    };
  }
  const { data } = await api.post('/stories', payload);
  stories.value.unshift(data.data);
  caption.value = '';
  mediaUrl.value = '';
  storyFile.value = null;
  store.dispatch('ui/notify', { message: t('stories.storyPublishedToast'), variant: 'success' });
}

onMounted(load);
</script>
