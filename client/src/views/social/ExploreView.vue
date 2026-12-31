<template>
  <AppShell>
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('explore.exploreTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('explore.exploreSubtitle') }}</p>
      </div>
      <router-link to="/search" class="btn veylo-btn-primary btn-sm text-nowrap">
        <i class="bi bi-search me-1"></i> {{ t('explore.advancedSearch') }}
      </router-link>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="d-flex flex-column gap-3">
      <div class="veylo-card p-3">
        <div class="veylo-skeleton mb-2" style="height: 20px; width: 30%"></div>
        <div class="veylo-skeleton" style="height: 36px; width: 100%"></div>
      </div>
      <div class="row g-4">
        <div class="col-lg-8">
          <div class="veylo-card p-3">
            <div class="veylo-skeleton mb-2" style="height: 24px; width: 45%"></div>
            <div class="veylo-skeleton" style="height: 90px; width: 100%"></div>
          </div>
        </div>
        <div class="col-lg-4">
          <div class="veylo-card p-3">
            <div class="veylo-skeleton" style="height: 120px; width: 100%"></div>
          </div>
        </div>
      </div>
    </div>

    <template v-else>
      <!-- Trending Hashtags (BiDi-isolated for mixed EN/AR tags) -->
      <div v-if="data.trendingTags.length" class="veylo-card p-3 mb-4">
        <h6 class="fw-bold mb-2">{{ t('explore.trendingTopics') }}</h6>
        <div class="d-flex flex-wrap gap-2">
          <router-link
            v-for="tag in data.trendingTags"
            :key="tag._id"
            :to="{ path: '/search', query: { q: `#${tag.tag}`, type: 'posts' } }"
            class="veylo-pill text-decoration-none d-inline-flex align-items-center gap-1"
          >
            <bdi dir="auto">#{{ tag.tag }}</bdi>
            <span class="veylo-text-muted">({{ tag.postsCount }})</span>
          </router-link>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-lg-8">
          <h5 class="fw-bold mb-3">{{ t('explore.trendingPosts') }}</h5>
          <PostCard v-for="p in data.trendingPosts" :key="p._id" :post="p" />
        </div>

        <div class="col-lg-4">
          <!-- Verified People to Discover -->
          <div v-if="data.suggestedUsers.length" class="veylo-card p-3 mb-3">
            <h6 class="fw-bold mb-3">{{ t('feed.suggestedTitle') }}</h6>
            <div
              v-for="(u, idx) in data.suggestedUsers.slice(0, 5)"
              :key="u._id"
              class="d-flex align-items-center gap-2 py-2"
              :class="{ 'border-bottom': idx < Math.min(data.suggestedUsers.length, 5) - 1 }"
              style="border-color: var(--veylo-border) !important"
            >
              <router-link :to="`/profile/${u.username}`" class="d-flex align-items-center gap-2 text-decoration-none flex-grow-1 min-w-0">
                <img
                  :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`"
                  class="veylo-avatar flex-shrink-0"
                  :class="{ 'veylo-avatar-verified': u.isVerifiedHuman }"
                  style="width: 36px; height: 36px"
                  :alt="u.fullName"
                />
                <div class="min-w-0">
                  <div class="d-flex align-items-center gap-1">
                    <span class="small fw-semibold text-truncate" style="color: var(--veylo-text)">{{ u.fullName }}</span>
                    <HumanIdBadge :verified="u.isVerifiedHuman" compact />
                  </div>
                  <div class="small veylo-text-muted text-truncate">@{{ u.username }}</div>
                </div>
              </router-link>
            </div>
          </div>

          <!-- Popular Communities -->
          <div v-if="data.popularGroups.length" class="veylo-card p-3 mb-3">
            <h6 class="fw-bold mb-3">{{ t('explore.popularCommunities') }}</h6>
            <div
              v-for="(g, idx) in data.popularGroups"
              :key="g._id"
              class="py-2"
              :class="{ 'border-bottom': idx < data.popularGroups.length - 1 }"
              style="border-color: var(--veylo-border) !important"
            >
              <router-link :to="`/groups/${g.slug}`" class="fw-semibold text-decoration-none d-block">{{ g.name }}</router-link>
              <div class="small veylo-text-muted">{{ t('common.members', { count: g.membersCount }) }} · {{ g.category }}</div>
            </div>
          </div>

          <!-- Active Knowledge Rooms -->
          <div v-if="data.knowledgeRooms.length" class="veylo-card p-3">
            <h6 class="fw-bold mb-3">{{ t('explore.activeKnowledgeRooms') }}</h6>
            <div
              v-for="(k, idx) in data.knowledgeRooms"
              :key="k._id"
              class="py-2"
              :class="{ 'border-bottom': idx < data.knowledgeRooms.length - 1 }"
              style="border-color: var(--veylo-border) !important"
            >
              <router-link to="/knowledge" class="fw-semibold text-decoration-none d-block">{{ k.title }}</router-link>
              <div class="small veylo-text-muted">{{ k.topic }} · {{ t('explore.qaCount', { count: k.contributionsCount }) }}</div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </AppShell>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostCard from '@/components/posts/PostCard.vue';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const loading = ref(true);

const data = reactive({
  trendingTags: [],
  suggestedUsers: [],
  popularGroups: [],
  knowledgeRooms: [],
  trendingPosts: [],
});

onMounted(async () => {
  try {
    const res = await api.get('/explore');
    Object.assign(data, res.data.data);
  } finally {
    loading.value = false;
  }
});
</script>
