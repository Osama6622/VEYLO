<template>
  <AppShell>
    <div class="veylo-card p-3 mb-4">
      <h4 class="fw-bold mb-3">Search VEYLO</h4>
      <div class="d-flex gap-2 mb-3">
        <input v-model="query" class="form-control" placeholder="Search people, posts, hashtags, groups, knowledge rooms, marketplace..." @input="debouncedSearch" />
        <button class="btn veylo-btn-primary px-4" @click="runSearch">Search</button>
      </div>
      <div class="veylo-pill-nav">
        <button v-for="t in tabs" :key="t.id" class="veylo-pill" :class="{ active: activeType === t.id }" @click="activeType = t.id; runSearch()">
          {{ t.label }}
        </button>
      </div>
    </div>

    <div v-if="results.people.length" class="veylo-card p-3 mb-3">
      <h6 class="fw-bold mb-3">People</h6>
      <div class="row g-2">
        <div v-for="u in results.people" :key="u._id" class="col-md-6">
          <router-link :to="`/profile/${u.username}`" class="d-flex align-items-center gap-2 p-2 rounded text-decoration-none" style="background: var(--veylo-surface-2)">
            <img :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`" class="veylo-avatar" />
            <div>
              <div class="fw-semibold" style="color: var(--veylo-text)">{{ u.fullName }} <HumanIdBadge :verified="u.isVerifiedHuman" compact /></div>
              <div class="small veylo-text-muted">@{{ u.username }}</div>
            </div>
          </router-link>
        </div>
      </div>
    </div>

    <div v-if="results.posts.length" class="mb-3">
      <h6 class="fw-bold mb-2">Posts</h6>
      <PostCard v-for="p in results.posts" :key="p._id" :post="p" />
    </div>

    <div v-if="results.groups.length" class="veylo-card p-3 mb-3">
      <h6 class="fw-bold mb-2">Communities & Groups</h6>
      <div v-for="g in results.groups" :key="g._id" class="mb-2">
        <router-link :to="`/groups/${g.slug}`" class="fw-semibold text-decoration-none">{{ g.name }}</router-link>
        <div class="small veylo-text-muted">{{ g.description }}</div>
      </div>
    </div>

    <div v-if="results.marketplace.length" class="veylo-card p-3 mb-3">
      <h6 class="fw-bold mb-2">Marketplace</h6>
      <div v-for="item in results.marketplace" :key="item._id" class="d-flex justify-content-between py-2 border-bottom">
        <div><strong>{{ item.title }}</strong> <span class="small veylo-text-muted">· {{ item.category }}</span></div>
        <span class="fw-bold text-primary">{{ item.currency }} {{ item.price }}</span>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostCard from '@/components/posts/PostCard.vue';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';

const route = useRoute();
const query = ref(String(route.query.q || ''));
const activeType = ref('all');
const tabs = [
  { id: 'all', label: 'All' },
  { id: 'people', label: 'People' },
  { id: 'posts', label: 'Posts' },
  { id: 'groups', label: 'Groups' },
  { id: 'knowledge', label: 'Knowledge Rooms' },
  { id: 'business', label: 'Businesses' },
  { id: 'marketplace', label: 'Marketplace' },
];
const results = reactive({ people: [], posts: [], reels: [], hashtags: [], groups: [], knowledge: [], business: [], marketplace: [] });

let timer = null;
function debouncedSearch() {
  clearTimeout(timer);
  timer = setTimeout(runSearch, 300);
}

async function runSearch() {
  if (!query.value.trim()) return;
  const { data } = await api.get('/explore/search', { params: { q: query.value, type: activeType.value } });
  Object.assign(results, data.data);
}

onMounted(() => {
  if (query.value) runSearch();
});
</script>
