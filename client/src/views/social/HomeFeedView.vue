<template>
  <AppShell>
    <div
      class="row g-4"
      @touchstart.passive="onFeedTouchStart"
      @touchmove.passive="onFeedTouchMove"
      @touchend.passive="onFeedTouchEnd"
    >
      <div class="col-xl-8">
        <!-- Mobile Pull-to-Refresh Indicator -->
        <div
          v-if="pullDistance > 16 || refreshingFeed"
          class="text-center small veylo-text-muted py-2 mb-2 rounded-3"
          style="background: var(--veylo-surface-2)"
        >
          <span v-if="refreshingFeed">
            <span class="spinner-border spinner-border-sm me-2 text-primary"></span>{{ t('feed.refreshing') }}
          </span>
          <span v-else-if="pullDistance >= 64">
            <i class="bi bi-arrow-clockwise text-primary me-1"></i>{{ t('feed.releaseToRefresh') }}
          </span>
          <span v-else>
            <i class="bi bi-arrow-down me-1"></i>{{ t('feed.pullToRefresh') }}
          </span>
        </div>

        <!-- Stories Strip -->
        <StoryBar />

        <!-- My Feed, My Rules Control Bar -->
        <div class="veylo-card p-3 mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <div class="fw-bold small d-flex align-items-center gap-2">
              <i class="bi bi-sliders text-primary"></i>
              <span>{{ t('feed.title') }}</span>
              <span v-if="chronologicalOnly" class="badge bg-primary-subtle text-primary rounded-pill">{{ t('feed.chronologicalBadge') }}</span>
            </div>
            <div class="d-flex align-items-center gap-2">
              <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="showOnboarding = true">
                <i class="bi bi-stars me-1"></i>{{ t('onboarding.personalizeBtn') }}
              </button>
              <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="showRules = !showRules">
                {{ showRules ? t('feed.closeRules') : t('feed.customizeRules') }}
              </button>
            </div>
          </div>

          <div class="veylo-pill-nav">
            <button
              v-for="mode in FEED_MODES"
              :key="mode.id"
              type="button"
              class="veylo-pill"
              :class="{ active: feedType === mode.id }"
              @click="switchFeed(mode.id)"
            >
              <i :class="mode.icon" class="me-1"></i> {{ t(mode.labelKey) }}
            </button>
          </div>

          <!-- Transparent Feed Rules Panel -->
          <div v-if="showRules" class="mt-3 pt-3 border-top small" style="border-color: var(--veylo-border) !important">
            <div class="row g-2 align-items-center">
              <div class="col-sm-6">
                <div class="form-check form-switch">
                  <input id="chronoToggle" v-model="rules.chronologicalOnly" class="form-check-input" type="checkbox" />
                  <label class="form-check-label" for="chronoToggle">{{ t('feed.chronologicalToggle') }}</label>
                </div>
              </div>
              <div class="col-sm-6">
                <div class="form-check form-switch">
                  <input id="recToggle" v-model="rules.disablePersonalizedRecommendations" class="form-check-input" type="checkbox" />
                  <label class="form-check-label" for="recToggle">{{ t('feed.disableRecsToggle') }}</label>
                </div>
              </div>
              <div class="col-12">
                <label class="form-label mb-1">{{ t('feed.hideTopicsLabel') }}</label>
                <input v-model="hiddenTopicsInput" class="form-control form-control-sm" :placeholder="t('feed.hideTopicsPlaceholder')" />
              </div>
              <div class="col-12 d-flex gap-2 mt-2">
                <button class="btn btn-sm veylo-btn-primary" @click="saveRules">{{ t('feed.applyRules') }}</button>
                <button class="btn btn-sm veylo-btn-ghost" @click="resetRules">{{ t('feed.resetRules') }}</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Post Composer -->
        <PostComposer />

        <!-- Live Socket.IO New Posts Pill -->
        <div v-if="pendingNewPosts.length > 0" class="text-center mb-3">
          <button
            type="button"
            class="btn btn-sm veylo-btn-primary rounded-pill px-4 shadow-sm"
            @click="showNewPosts"
          >
            <i class="bi bi-arrow-up-circle me-1"></i>
            {{ t('feed.newPostsAvailable', { count: pendingNewPosts.length }) }}
          </button>
        </div>

        <!-- Loading Skeletons -->
        <div v-if="loading && items.length === 0" class="d-flex flex-column gap-3">
          <div v-for="n in 3" :key="n" class="veylo-card p-3">
            <div class="veylo-skeleton mb-2" style="height: 22px; width: 45%"></div>
            <div class="veylo-skeleton mb-2" style="height: 60px; width: 100%"></div>
          </div>
        </div>

        <!-- Feed Posts -->
        <PostCard v-for="post in items" :key="post._id" :post="post" />

        <!-- Empty State -->
        <div v-if="!loading && items.length === 0" class="veylo-card p-5 text-center veylo-text-muted">
          <i class="bi bi-inbox fs-1 d-block mb-2"></i>
          <div>{{ t('feed.emptyFeed') }}</div>
        </div>

        <!-- Infinite Scroll Sentinel (when enabled in Digital Wellbeing) -->
        <div v-if="hasMore && !disableInfiniteScroll" ref="infiniteSentinel" class="text-center py-3">
          <span v-if="loading" class="small veylo-text-muted">
            <span class="spinner-border spinner-border-sm me-2"></span>{{ t('common.loading') }}
          </span>
        </div>

        <!-- Manual Cursor Pagination Load More (when infinite scroll is disabled) -->
        <div v-else-if="hasMore && disableInfiniteScroll" class="text-center my-3">
          <div class="small veylo-text-muted mb-2">{{ t('feed.infiniteScrollDisabledNote') }}</div>
          <button class="btn veylo-btn-ghost px-4" :disabled="loading" @click="loadMore">
            {{ loading ? t('common.loading') : t('common.loadMore') }}
          </button>
        </div>
      </div>

      <!-- Right Sidebar: Discovery, Suggested People & Quick Wellbeing -->
      <div class="col-xl-4 d-none d-xl-block">
        <!-- Trending Hashtags -->
        <div v-if="trendingTags.length > 0" class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-2">
            <i class="bi bi-fire text-primary me-1"></i> {{ t('feed.trendingTagsTitle') }}
          </h6>
          <div class="d-flex flex-wrap gap-2">
            <router-link
              v-for="tag in trendingTags"
              :key="tag._id || tag.tag"
              :to="{ path: '/search', query: { q: `#${tag.tag}`, type: 'posts' } }"
              class="badge rounded-pill text-decoration-none px-3 py-2"
              style="background: var(--veylo-surface-2); color: var(--veylo-text)"
            >
              #{{ tag.tag }}
              <span class="veylo-text-muted ms-1">{{ tag.postsCount }}</span>
            </router-link>
          </div>
        </div>

        <!-- Active Knowledge Rooms -->
        <div v-if="activeRooms.length > 0" class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-2">
            <i class="bi bi-mortarboard text-primary me-1"></i> {{ t('feed.activeRoomsTitle') }}
          </h6>
          <div class="d-flex flex-column gap-2">
            <router-link
              v-for="room in activeRooms"
              :key="room._id"
              to="/knowledge"
              class="p-2 rounded-3 text-decoration-none d-flex justify-content-between align-items-center"
              style="background: var(--veylo-surface-2); color: var(--veylo-text)"
            >
              <span class="small fw-semibold text-truncate">{{ room.title }}</span>
              <span class="badge bg-primary-subtle text-primary rounded-pill ms-2">
                {{ t('explore.qaCount', { count: room.contributionsCount || 0 }) }}
              </span>
            </router-link>
          </div>
        </div>

        <!-- Suggested Verified People -->
        <div class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-3">{{ t('feed.suggestedTitle') }}</h6>
          <div v-for="u in suggested" :key="u._id" class="d-flex align-items-center justify-content-between mb-2">
            <router-link :to="`/profile/${u.username}`" class="d-flex align-items-center gap-2 text-decoration-none">
              <img :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`" class="veylo-avatar" style="width: 36px; height: 36px" :alt="u.fullName" />
              <div>
                <div class="small fw-semibold" style="color: var(--veylo-text)">{{ u.fullName }}</div>
                <div class="small veylo-text-muted">@{{ u.username }}</div>
              </div>
            </router-link>
            <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="followUser(u._id)">{{ t('common.follow') }}</button>
          </div>
        </div>

        <!-- Invite Your Circle (Growth Loop) -->
        <InviteFriendsCard />

        <div class="veylo-card p-3">
          <h6 class="fw-bold mb-2"><i class="bi bi-heart-pulse text-primary me-1"></i> {{ t('feed.wellbeingCardTitle') }}</h6>
          <p class="small veylo-text-muted mb-2">{{ t('feed.wellbeingCardDesc') }}</p>
          <router-link to="/wellbeing" class="btn btn-sm veylo-btn-ghost w-100">{{ t('feed.openWellbeing') }}</router-link>
        </div>
      </div>
    </div>

    <OnboardingModal
      :show="showOnboarding"
      @close="showOnboarding = false"
      @completed="showOnboarding = false"
    />
  </AppShell>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import StoryBar from '@/components/stories/StoryBar.vue';
import PostComposer from '@/components/posts/PostComposer.vue';
import PostCard from '@/components/posts/PostCard.vue';
import OnboardingModal from '@/components/onboarding/OnboardingModal.vue';
import InviteFriendsCard from '@/components/common/InviteFriendsCard.vue';
import { FEED_MODES } from '@/constants';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();

const items = computed(() => store.state.feed.items);
const pendingNewPosts = computed(() => store.state.feed.pendingNewPosts || []);
const feedType = computed(() => store.state.feed.feedType);
const loading = computed(() => store.state.feed.loading);
const hasMore = computed(() => store.state.feed.hasMore);
const chronologicalOnly = computed(() => store.state.feed.chronologicalOnly);
const disableInfiniteScroll = computed(() => store.getters['auth/disableInfiniteScroll']);

const showRules = ref(false);
const showOnboarding = ref(false);
const pullDistance = ref(0);
const refreshingFeed = ref(false);
let pullStartY = 0;
let pullTracking = false;

function onFeedTouchStart(e) {
  if (typeof window === 'undefined' || window.scrollY > 2 || refreshingFeed.value) {
    pullTracking = false;
    return;
  }
  pullStartY = e.touches?.[0]?.clientY || 0;
  pullTracking = true;
}

function onFeedTouchMove(e) {
  if (!pullTracking || refreshingFeed.value) return;
  const currentY = e.touches?.[0]?.clientY || 0;
  const delta = currentY - pullStartY;
  if (delta > 0 && window.scrollY <= 2) {
    pullDistance.value = Math.min(110, delta);
  } else {
    pullDistance.value = 0;
  }
}

async function onFeedTouchEnd() {
  if (!pullTracking) return;
  pullTracking = false;
  if (pullDistance.value >= 64) {
    refreshingFeed.value = true;
    try {
      await store.dispatch('feed/loadFeed', { type: feedType.value, append: false });
    } finally {
      refreshingFeed.value = false;
    }
  }
  pullDistance.value = 0;
}
const suggested = ref([]);
const trendingTags = ref([]);
const activeRooms = ref([]);
const infiniteSentinel = ref(null);
let scrollObserver = null;

const rules = reactive({
  chronologicalOnly: false,
  disablePersonalizedRecommendations: false,
});
const hiddenTopicsInput = ref('');

function setupInfiniteObserver() {
  scrollObserver?.disconnect();
  if (
    typeof IntersectionObserver === 'undefined' ||
    !infiniteSentinel.value ||
    disableInfiniteScroll.value
  ) {
    return;
  }
  scrollObserver = new IntersectionObserver(
    (entries) => {
      if (entries[0]?.isIntersecting && hasMore.value && !loading.value) {
        loadMore();
      }
    },
    { rootMargin: '250px' }
  );
  scrollObserver.observe(infiniteSentinel.value);
}

watch([hasMore, disableInfiniteScroll, () => items.value.length], async () => {
  await nextTick();
  setupInfiniteObserver();
});

onMounted(async () => {
  await store.dispatch('feed/loadFeed', { type: feedType.value, append: false });
  const fr = store.state.auth.settings?.feedRules;
  if (fr) {
    rules.chronologicalOnly = Boolean(fr.chronologicalOnly);
    rules.disablePersonalizedRecommendations = Boolean(fr.disablePersonalizedRecommendations);
    hiddenTopicsInput.value = (fr.hiddenTopics || []).join(', ');
  }
  const settings = store.state.auth.settings;
  const userInterests = store.state.auth.user?.interests || [];
  if (settings && settings.onboardingCompleted === false && userInterests.length === 0) {
    showOnboarding.value = true;
  }

  const [suggestedRes, exploreRes] = await Promise.allSettled([
    api.get('/users/suggested'),
    api.get('/explore'),
  ]);

  if (suggestedRes.status === 'fulfilled') {
    suggested.value = (suggestedRes.value.data?.data || []).slice(0, 5);
  }
  if (exploreRes.status === 'fulfilled') {
    trendingTags.value = (exploreRes.value.data?.data?.trendingTags || []).slice(0, 8);
    activeRooms.value = (exploreRes.value.data?.data?.knowledgeRooms || []).slice(0, 3);
  }

  await nextTick();
  setupInfiniteObserver();
});

onUnmounted(() => {
  scrollObserver?.disconnect();
});

function switchFeed(type) {
  store.dispatch('feed/loadFeed', { type, append: false });
}

function loadMore() {
  store.dispatch('feed/loadFeed', { type: feedType.value, append: true });
}

function showNewPosts() {
  store.dispatch('feed/flushPendingPosts');
  window.scrollTo?.({ top: 0, behavior: 'smooth' });
}

async function saveRules() {
  const hiddenTopics = hiddenTopicsInput.value
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  await store.dispatch('auth/updateSettings', {
    feedRules: {
      chronologicalOnly: rules.chronologicalOnly,
      disablePersonalizedRecommendations: rules.disablePersonalizedRecommendations,
      hiddenTopics,
    },
  });
  showRules.value = false;
  await store.dispatch('feed/loadFeed', { type: feedType.value, append: false });
  store.dispatch('ui/notify', { message: t('feed.rulesSavedToast'), variant: 'success' });
}

async function resetRules() {
  await api.post('/feed/rules/reset');
  rules.chronologicalOnly = false;
  rules.disablePersonalizedRecommendations = false;
  hiddenTopicsInput.value = '';
  await store.dispatch('feed/loadFeed', { type: 'for_you', append: false });
  store.dispatch('ui/notify', { message: t('feed.rulesResetToast'), variant: 'info' });
}

async function followUser(userId) {
  await api.post(`/users/${userId}/follow`);
  suggested.value = suggested.value.filter((u) => u._id !== userId);
  store.dispatch('ui/notify', { message: t('feed.followedToast'), variant: 'success' });
}
</script>
