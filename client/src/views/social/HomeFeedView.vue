<template>
  <AppShell>
    <div class="row g-4">
      <div class="col-xl-8">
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
            <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="showRules = !showRules">
              {{ showRules ? t('feed.closeRules') : t('feed.customizeRules') }}
            </button>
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

        <!-- Cursor Pagination Load More -->
        <div v-if="hasMore" class="text-center my-3">
          <button class="btn veylo-btn-ghost px-4" :disabled="loading" @click="loadMore">
            {{ loading ? t('common.loading') : t('common.loadMore') }}
          </button>
        </div>
      </div>

      <!-- Right Sidebar: Suggested People & Quick Wellbeing -->
      <div class="col-xl-4 d-none d-xl-block">
        <div class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-3">{{ t('feed.suggestedTitle') }}</h6>
          <div v-for="u in suggested" :key="u._id" class="d-flex align-items-center justify-content-between mb-2">
            <router-link :to="`/profile/${u.username}`" class="d-flex align-items-center gap-2 text-decoration-none">
              <img :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`" class="veylo-avatar" style="width: 36px; height: 36px" />
              <div>
                <div class="small fw-semibold" style="color: var(--veylo-text)">{{ u.fullName }}</div>
                <div class="small veylo-text-muted">@{{ u.username }}</div>
              </div>
            </router-link>
            <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="followUser(u._id)">{{ t('common.follow') }}</button>
          </div>
        </div>

        <div class="veylo-card p-3">
          <h6 class="fw-bold mb-2"><i class="bi bi-heart-pulse text-primary me-1"></i> {{ t('feed.wellbeingCardTitle') }}</h6>
          <p class="small veylo-text-muted mb-2">{{ t('feed.wellbeingCardDesc') }}</p>
          <router-link to="/wellbeing" class="btn btn-sm veylo-btn-ghost w-100">{{ t('feed.openWellbeing') }}</router-link>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import StoryBar from '@/components/stories/StoryBar.vue';
import PostComposer from '@/components/posts/PostComposer.vue';
import PostCard from '@/components/posts/PostCard.vue';
import { FEED_MODES } from '@/constants';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();

const items = computed(() => store.state.feed.items);
const feedType = computed(() => store.state.feed.feedType);
const loading = computed(() => store.state.feed.loading);
const hasMore = computed(() => store.state.feed.hasMore);
const chronologicalOnly = computed(() => store.state.feed.chronologicalOnly);

const showRules = ref(false);
const suggested = ref([]);
const rules = reactive({
  chronologicalOnly: false,
  disablePersonalizedRecommendations: false,
});
const hiddenTopicsInput = ref('');

onMounted(async () => {
  await store.dispatch('feed/loadFeed', { type: feedType.value, append: false });
  const fr = store.state.auth.settings?.feedRules;
  if (fr) {
    rules.chronologicalOnly = Boolean(fr.chronologicalOnly);
    rules.disablePersonalizedRecommendations = Boolean(fr.disablePersonalizedRecommendations);
    hiddenTopicsInput.value = (fr.hiddenTopics || []).join(', ');
  }
  try {
    const { data } = await api.get('/users/suggested');
    suggested.value = (data.data || []).slice(0, 5);
  } catch {
    // ignore
  }
});

function switchFeed(type) {
  store.dispatch('feed/loadFeed', { type, append: false });
}

function loadMore() {
  store.dispatch('feed/loadFeed', { type: feedType.value, append: true });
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
