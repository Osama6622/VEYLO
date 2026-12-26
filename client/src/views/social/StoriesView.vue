<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">VEYLO Stories</h3>
        <p class="small veylo-text-muted mb-0">24-hour visual moments, Close Friends privacy & permanent Highlights.</p>
      </div>
    </div>

    <div class="veylo-card p-3 mb-4">
      <h6 class="fw-bold mb-2">Create a Story</h6>
      <div class="row g-2">
        <div class="col-md-5">
          <input v-model="caption" class="form-control form-control-sm" placeholder="Story caption or text..." />
        </div>
        <div class="col-md-3">
          <input v-model="mediaUrl" class="form-control form-control-sm" placeholder="Image URL (optional)" />
        </div>
        <div class="col-md-2">
          <select v-model="privacy" class="form-select form-select-sm">
            <option value="public">Public</option>
            <option value="followers">Followers</option>
            <option value="close_friends">Close Friends</option>
          </select>
        </div>
        <div class="col-md-2">
          <button class="btn btn-sm veylo-btn-primary w-100" @click="createStory">Share Story</button>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div v-for="s in stories" :key="s._id" class="col-sm-6 col-md-4 col-xl-3">
        <div class="veylo-card overflow-hidden h-100 d-flex flex-column">
          <div
            class="d-flex align-items-center justify-content-center text-white p-3 text-center flex-grow-1"
            :style="{ minHeight: '220px', background: s.mediaUrl ? '#000' : s.backgroundColor || '#4F46E5' }"
          >
            <img v-if="s.mediaUrl" :src="s.mediaUrl" class="img-fluid rounded" style="max-height: 210px; object-fit: cover" />
            <div v-else class="fw-bold">{{ s.caption }}</div>
          </div>
          <div class="p-2 d-flex justify-content-between align-items-center small">
            <span class="fw-semibold">{{ s.author?.fullName }}</span>
            <span class="veylo-text-muted"><i class="bi bi-eye"></i> {{ s.viewsCount }}</span>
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
import AppShell from '@/components/layout/AppShell.vue';

const store = useStore();
const stories = ref([]);
const caption = ref('');
const mediaUrl = ref('');
const privacy = ref('public');

async function load() {
  const { data } = await api.get('/stories');
  stories.value = data.data || [];
}

async function createStory() {
  if (!caption.value.trim() && !mediaUrl.value.trim()) return;
  const { data } = await api.post('/stories', {
    caption: caption.value,
    mediaUrl: mediaUrl.value,
    mediaKind: mediaUrl.value ? 'image' : 'text',
    privacy: privacy.value,
  });
  stories.value.unshift(data.data);
  caption.value = '';
  mediaUrl.value = '';
  store.dispatch('ui/notify', { message: 'Story published (24h TTL)', variant: 'success' });
}

onMounted(load);
</script>
