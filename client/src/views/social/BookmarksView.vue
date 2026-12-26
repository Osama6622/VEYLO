<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">Bookmarks & Collections</h3>
        <p class="small veylo-text-muted mb-0">Organize saved posts into private or public curated collections.</p>
      </div>
      <div class="d-flex gap-2">
        <input v-model="newColName" class="form-control form-control-sm" placeholder="New collection name..." />
        <button class="btn btn-sm veylo-btn-primary text-nowrap" @click="createCollection">+ Collection</button>
      </div>
    </div>

    <div v-if="collections.length" class="d-flex flex-wrap gap-2 mb-4">
      <div v-for="c in collections" :key="c._id" class="veylo-card px-3 py-2 small fw-semibold">
        <i class="bi bi-folder2-open text-primary me-1"></i> {{ c.name }}
      </div>
    </div>

    <PostCard v-for="b in bookmarks" :key="b._id" :post="b.post" />
    <div v-if="!bookmarks.length" class="veylo-card p-5 text-center veylo-text-muted">
      No bookmarked posts yet. Tap the bookmark icon on any post to save it here.
    </div>
  </AppShell>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostCard from '@/components/posts/PostCard.vue';

const bookmarks = ref([]);
const collections = ref([]);
const newColName = ref('');

async function load() {
  const [bRes, cRes] = await Promise.all([api.get('/posts/bookmarks/list'), api.get('/posts/collections/list')]);
  bookmarks.value = bRes.data.data || [];
  collections.value = cRes.data.data || [];
}

async function createCollection() {
  if (!newColName.value.trim()) return;
  const { data } = await api.post('/posts/collections', { name: newColName.value });
  collections.value.unshift(data.data);
  newColName.value = '';
}

onMounted(load);
</script>
