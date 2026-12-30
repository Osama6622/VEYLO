<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="veylo-onboard-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      role="dialog"
      aria-modal="true"
    >
      <div class="veylo-card p-4 p-md-5 shadow-lg" style="max-width: 580px; width: 100%; max-height: 92vh; overflow-y: auto">
        <!-- Header & Step Progress -->
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div>
            <span class="badge bg-primary-subtle text-primary rounded-pill mb-1">
              {{ t('onboarding.stepCounter', { current: step, total: 3 }) }}
            </span>
            <h4 class="fw-bold mb-0">{{ t('onboarding.welcomeTitle') }}</h4>
          </div>
          <button type="button" class="btn btn-sm veylo-btn-ghost" @click="$emit('close')">
            {{ t('onboarding.skip') }}
          </button>
        </div>

        <div class="progress mb-4" style="height: 6px">
          <div class="progress-bar" :style="{ width: `${(step / 3) * 100}%`, background: 'var(--veylo-gradient)' }"></div>
        </div>

        <!-- Step 1: Interests -->
        <div v-if="step === 1">
          <h6 class="fw-bold mb-1">{{ t('onboarding.interestsTitle') }}</h6>
          <p class="small veylo-text-muted mb-3">{{ t('onboarding.interestsSubtitle') }}</p>
          <div class="d-flex flex-wrap gap-2">
            <button
              v-for="topic in TOPIC_IDS"
              :key="topic"
              type="button"
              class="btn btn-sm rounded-pill px-3"
              :class="selectedInterests.includes(topic) ? 'veylo-btn-primary' : 'veylo-btn-ghost'"
              :data-topic="topic"
              @click="toggleInterest(topic)"
            >
              #{{ t(`onboarding.topics.${topic}`) }}
            </button>
          </div>
        </div>

        <!-- Step 2: Verified People & Knowledge Rooms -->
        <div v-else-if="step === 2">
          <h6 class="fw-bold mb-1">{{ t('onboarding.peopleTitle') }}</h6>
          <p class="small veylo-text-muted mb-3">{{ t('onboarding.peopleSubtitle') }}</p>
          <div class="d-flex flex-column gap-2 mb-3">
            <button
              v-for="u in suggestedUsers"
              :key="u._id"
              type="button"
              class="btn p-2 px-3 rounded-3 d-flex align-items-center justify-content-between text-start border"
              :style="{
                background: selectedFollowIds.includes(u._id) ? 'rgba(79,70,229,0.1)' : 'var(--veylo-surface-2)',
                borderColor: selectedFollowIds.includes(u._id) ? 'var(--veylo-primary)' : 'var(--veylo-border)',
                color: 'var(--veylo-text)',
              }"
              @click="toggleFollow(u._id)"
            >
              <span class="d-flex align-items-center gap-2">
                <img
                  :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`"
                  class="veylo-avatar"
                  style="width: 34px; height: 34px"
                  alt=""
                />
                <span>
                  <span class="d-block small fw-bold">{{ u.fullName }}</span>
                  <span class="d-block small veylo-text-muted">@{{ u.username }}</span>
                </span>
              </span>
              <i :class="selectedFollowIds.includes(u._id) ? 'bi bi-check-circle-fill text-primary fs-5' : 'bi bi-plus-circle veylo-text-muted fs-5'"></i>
            </button>
          </div>
        </div>

        <!-- Step 3: Default My Feed, My Rules -->
        <div v-else>
          <h6 class="fw-bold mb-1">{{ t('onboarding.feedTitle') }}</h6>
          <p class="small veylo-text-muted mb-3">{{ t('onboarding.feedSubtitle') }}</p>
          <div class="row g-2 mb-3">
            <div v-for="mode in FEED_OPTIONS" :key="mode" class="col-6">
              <button
                type="button"
                class="btn w-100 py-2 rounded-3"
                :class="defaultFeed === mode ? 'veylo-btn-primary' : 'veylo-btn-ghost'"
                @click="defaultFeed = mode"
              >
                {{ t(`feedModes.${mode}`) }}
              </button>
            </div>
          </div>
          <div class="form-check form-switch">
            <input id="onboardChrono" v-model="chronologicalOnly" type="checkbox" class="form-check-input" />
            <label for="onboardChrono" class="form-check-label small">{{ t('feed.chronologicalToggle') }}</label>
          </div>
        </div>

        <!-- Footer Controls -->
        <div class="d-flex justify-content-between align-items-center mt-4 pt-3 border-top" style="border-color: var(--veylo-border) !important">
          <button
            v-if="step > 1"
            type="button"
            class="btn btn-sm veylo-btn-ghost px-3"
            @click="step -= 1"
          >
            {{ t('onboarding.back') }}
          </button>
          <span v-else></span>

          <button
            v-if="step < 3"
            type="button"
            class="btn btn-sm veylo-btn-primary px-4"
            @click="step += 1"
          >
            {{ t('onboarding.next') }}
          </button>
          <button
            v-else
            type="button"
            class="btn btn-sm veylo-btn-primary px-4"
            :disabled="saving"
            @click="finish"
          >
            {{ saving ? t('common.saving') : t('onboarding.finish') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, watch } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import { useI18n } from '@/composables/useI18n';

const TOPIC_IDS = [
  'technology',
  'design',
  'ai',
  'science',
  'startups',
  'wellbeing',
  'photography',
  'travel',
  'books',
  'coffee',
  'architecture',
  'privacy',
];

const FEED_OPTIONS = ['for_you', 'latest', 'following', 'interests'];

const props = defineProps({
  show: { type: Boolean, default: false },
});
const emit = defineEmits(['close', 'completed']);

const store = useStore();
const { t } = useI18n();

const step = ref(1);
const selectedInterests = ref([]);
const suggestedUsers = ref([]);
const selectedFollowIds = ref([]);
const defaultFeed = ref('for_you');
const chronologicalOnly = ref(false);
const saving = ref(false);

async function loadSuggested() {
  try {
    const { data } = await api.get('/users/suggested');
    suggestedUsers.value = (data?.data || []).slice(0, 6);
  } catch {
    suggestedUsers.value = [];
  }
}

watch(
  () => props.show,
  (visible) => {
    if (visible) {
      step.value = 1;
      const existing = store.state.auth.user?.interests || [];
      selectedInterests.value = [...existing];
      loadSuggested();
    }
  },
  { immediate: true }
);

function toggleInterest(topic) {
  const idx = selectedInterests.value.indexOf(topic);
  if (idx >= 0) selectedInterests.value.splice(idx, 1);
  else selectedInterests.value.push(topic);
}

function toggleFollow(userId) {
  const idx = selectedFollowIds.value.indexOf(userId);
  if (idx >= 0) selectedFollowIds.value.splice(idx, 1);
  else selectedFollowIds.value.push(userId);
}

async function finish() {
  saving.value = true;
  try {
    await api.post('/users/me/onboarding', {
      interests: selectedInterests.value,
      followUserIds: selectedFollowIds.value,
      defaultFeed: defaultFeed.value,
      chronologicalOnly: chronologicalOnly.value,
    });
    await store.dispatch('auth/fetchMe');
    await store.dispatch('feed/loadFeed', { type: defaultFeed.value, append: false });
    store.dispatch('ui/notify', { message: t('onboarding.completedToast'), variant: 'success' });
    emit('completed');
    emit('close');
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.veylo-onboard-backdrop {
  background: rgba(9, 13, 22, 0.7);
  backdrop-filter: blur(6px);
  z-index: 1140;
}
</style>
