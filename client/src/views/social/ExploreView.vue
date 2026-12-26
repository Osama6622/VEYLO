<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('explore.exploreTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('explore.exploreSubtitle') }}</p>
      </div>
      <router-link to="/search" class="btn veylo-btn-primary btn-sm"><i class="bi bi-search me-1"></i> {{ t('explore.advancedSearch') }}</router-link>
    </div>

    <!-- Trending Hashtags -->
    <div class="veylo-card p-3 mb-4">
      <h6 class="fw-bold mb-2">{{ t('explore.trendingTopics') }}</h6>
      <div class="d-flex flex-wrap gap-2">
        <router-link
          v-for="tag in data.trendingTags"
          :key="tag._id"
          :to="`/search?q=${encodeURIComponent(tag.tag)}`"
          class="veylo-pill text-decoration-none"
        >
          #{{ tag.tag }} <span class="opacity-75 ms-1">({{ tag.postsCount }})</span>
        </router-link>
      </div>
    </div>

    <div class="row g-4">
      <div class="col-lg-8">
        <h5 class="fw-bold mb-3">{{ t('explore.trendingPosts') }}</h5>
        <PostCard v-for="p in data.trendingPosts" :key="p._id" :post="p" />
      </div>
      <div class="col-lg-4">
        <div class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-3">{{ t('explore.popularCommunities') }}</h6>
          <div v-for="g in data.popularGroups" :key="g._id" class="mb-2 pb-2 border-bottom" style="border-color: var(--veylo-border) !important">
            <router-link :to="`/groups/${g.slug}`" class="fw-semibold text-decoration-none d-block">{{ g.name }}</router-link>
            <div class="small veylo-text-muted">{{ t('common.members', { count: g.membersCount }) }} · {{ g.category }}</div>
          </div>
        </div>
        <div class="veylo-card p-3">
          <h6 class="fw-bold mb-3">{{ t('explore.activeKnowledgeRooms') }}</h6>
          <div v-for="k in data.knowledgeRooms" :key="k._id" class="mb-2">
            <router-link to="/knowledge" class="fw-semibold text-decoration-none d-block">{{ k.title }}</router-link>
            <div class="small veylo-text-muted">{{ k.topic }} · {{ t('explore.qaCount', { count: k.contributionsCount }) }}</div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { reactive, onMounted } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostCard from '@/components/posts/PostCard.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();

const data = reactive({
  trendingTags: [],
  suggestedUsers: [],
  popularGroups: [],
  knowledgeRooms: [],
  trendingPosts: [],
});

onMounted(async () => {
  const res = await api.get('/explore');
  Object.assign(data, res.data.data);
});
</script>
