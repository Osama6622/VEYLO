<template>
  <AppShell>
    <div v-if="profile" class="veylo-card overflow-hidden mb-4">
      <div
        class="w-100 overflow-hidden"
        style="aspect-ratio: 3 / 1; min-height: 140px; max-height: 240px; background: var(--veylo-gradient)"
      >
        <img
          v-if="profile.coverUrl"
          :src="profile.coverUrl"
          class="w-100 h-100"
          style="object-fit: cover; object-position: center"
          :alt="profile.fullName"
        />
      </div>
      <div class="p-4">
        <div class="d-flex flex-wrap justify-content-between align-items-end gap-3" style="margin-top: -64px">
          <img
            :src="profile.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${profile.username}`"
            class="rounded-circle border border-4"
            style="width: 108px; height: 108px; object-fit: cover; background: var(--veylo-surface-2); border-color: var(--veylo-surface) !important"
            :alt="profile.fullName"
          />
          <div class="d-flex flex-wrap gap-2">
            <router-link v-if="isOwnProfile" to="/profile/edit" class="btn btn-sm veylo-btn-primary">{{ t('profile.editProfile') }}</router-link>
            <template v-else>
              <button class="btn btn-sm veylo-btn-primary" @click="toggleFollow">
                {{ isFollowing ? t('common.following') : followPending ? t('common.requested') : t('common.follow') }}
              </button>
              <button
                v-if="profile.accountType === 'creator' || profile.role === 'creator'"
                type="button"
                class="btn btn-sm btn-outline-primary rounded-pill px-3"
                @click="subscribeToCreator"
              >
                <i class="bi bi-star-fill me-1"></i>{{ t('commerce.subscribeCreatorBtn') }}
              </button>
              <button
                type="button"
                class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1"
                @click="showTipModal = true"
              >
                <i class="bi bi-cash-coin text-success"></i>{{ t('commerce.tipBtn') }}
              </button>
              <button class="btn btn-sm veylo-btn-ghost" @click="startMessage">{{ t('profile.message') }}</button>
              <button class="btn btn-sm veylo-btn-ghost text-danger" @click="blockUser">{{ t('common.block') }}</button>
            </template>
            <button
              type="button"
              class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1"
              :aria-label="t('share.shareProfile')"
              :title="t('share.shareProfile')"
              @click="shareProfile"
            >
              <i class="bi bi-share"></i>
            </button>
          </div>
        </div>

        <div class="mt-3">
          <div class="d-flex align-items-center flex-wrap gap-2">
            <h4 class="fw-bold mb-0">{{ profile.fullName }}</h4>
            <HumanIdBadge :verified="profile.isVerifiedHuman" />
            <ReputationBadge :reputation="profile.reputation" />
            <span class="badge bg-secondary-subtle text-secondary rounded-pill">{{ t(`profile.accountTypes.${profile.accountType || 'personal'}`) }}</span>
          </div>
          <div class="small veylo-text-muted mb-2">@{{ profile.username }} <span v-if="profile.location">· {{ profile.location }}</span></div>
          <p class="mb-2">{{ profile.bio }}</p>
          <div class="d-flex flex-wrap gap-4 small">
            <router-link :to="`/profile/${profile.username}/followers`" class="text-decoration-none" style="color: var(--veylo-text)">
              <strong>{{ profile.stats?.followersCount || 0 }}</strong> <span class="veylo-text-muted">{{ t('profile.listModes.followers') }}</span>
            </router-link>
            <router-link :to="`/profile/${profile.username}/following`" class="text-decoration-none" style="color: var(--veylo-text)">
              <strong>{{ profile.stats?.followingCount || 0 }}</strong> <span class="veylo-text-muted">{{ t('profile.listModes.following') }}</span>
            </router-link>
            <span v-if="profile.reputation?.enabled">
              <strong>{{ profile.reputation?.score || 0 }}</strong> <span class="veylo-text-muted">{{ t('profile.reputation') }}</span>
            </span>
            <span v-if="(profile.invitesCount || 0) > 0">
              <strong>{{ profile.invitesCount }}</strong> <span class="veylo-text-muted">{{ t('invite.invitedCount', { count: profile.invitesCount }) }}</span>
            </span>
          </div>

          <div
            v-if="profile.reputation?.enabled && profile.reputation?.score > 0"
            class="d-flex flex-wrap gap-3 small mt-3 pt-2 border-top veylo-text-muted"
            style="border-color: var(--veylo-border) !important"
          >
            <span><i class="bi bi-lightbulb text-primary me-1"></i>{{ t('reputation.impactAnswers', { count: profile.reputation.helpfulAnswers || 0 }) }}</span>
            <span><i class="bi bi-journal-check text-primary me-1"></i>{{ t('reputation.impactSources', { count: profile.reputation.citedSources || 0 }) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Private Account Notice -->
    <div v-if="restricted" class="veylo-card p-5 text-center veylo-text-muted">
      <i class="bi bi-lock-fill fs-1 d-block mb-2"></i>
      <h5>{{ t('profile.privateAccountTitle') }}</h5>
      <p class="small mb-0">{{ t('profile.privateAccountDesc', { username: profile?.username }) }}</p>
    </div>

    <!-- Followers / Following / Friends List Mode or Posts Tabs -->
    <div v-else-if="listMode" class="veylo-card p-3">
      <h5 class="fw-bold mb-3">{{ t(`profile.listModes.${listMode}`) }}</h5>
      <div v-for="u in userList" :key="u._id" class="d-flex align-items-center justify-content-between py-2 border-bottom">
        <router-link :to="`/profile/${u.username}`" class="d-flex align-items-center gap-2 text-decoration-none">
          <img :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`" class="veylo-avatar" :alt="u.fullName" />
          <div>
            <div class="fw-semibold" style="color: var(--veylo-text)">{{ u.fullName }}</div>
            <div class="small veylo-text-muted">@{{ u.username }}</div>
          </div>
        </router-link>
      </div>
      <div v-if="!userList.length" class="small veylo-text-muted py-3">{{ t('profile.noUsersInList') }}</div>
    </div>

    <div v-else>
      <div class="veylo-pill-nav mb-3">
        <button class="veylo-pill" :class="{ active: activeTab === 'posts' }" @click="loadTab('posts')">{{ t('profile.tabs.posts') }}</button>
        <button class="veylo-pill" :class="{ active: activeTab === 'media' }" @click="loadTab('media')">{{ t('profile.tabs.media') }}</button>
        <button class="veylo-pill" :class="{ active: activeTab === 'likes' }" @click="loadTab('likes')">{{ t('profile.tabs.likes') }}</button>
      </div>
      <PostCard v-for="p in posts" :key="p._id" :post="p" />
    </div>

    <TipCreatorModal
      :show="showTipModal"
      :creator="profile"
      @close="showTipModal = false"
    />
  </AppShell>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostCard from '@/components/posts/PostCard.vue';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import ReputationBadge from '@/components/common/ReputationBadge.vue';
import TipCreatorModal from '@/components/commerce/TipCreatorModal.vue';
import { useI18n } from '@/composables/useI18n';
import { useShare } from '@/composables/useShare';

const route = useRoute();
const router = useRouter();
const store = useStore();
const { t } = useI18n();
const { shareItem } = useShare();

const profile = ref(null);
const restricted = ref(false);
const isFollowing = ref(false);
const followPending = ref(false);
const posts = ref([]);
const activeTab = ref('posts');
const userList = ref([]);
const showTipModal = ref(false);

const listMode = computed(() => route.meta.listMode || null);
const isOwnProfile = computed(() => store.state.auth.user?.username === profile.value?.username);

async function loadProfile() {
  const username = route.params.username || store.state.auth.user?.username;
  if (!username) return;
  const { data } = await api.get(`/users/${username}`);
  profile.value = data.data.profile;
  restricted.value = data.data.restricted;
  isFollowing.value = data.data.isFollowing;
  followPending.value = data.data.followPending;
  posts.value = data.data.posts || [];

  if (listMode.value === 'followers') {
    const res = await api.get(`/users/${username}/followers`);
    userList.value = res.data.data;
  } else if (listMode.value === 'following') {
    const res = await api.get(`/users/${username}/following`);
    userList.value = res.data.data;
  } else if (listMode.value === 'friends') {
    const res = await api.get('/users/me/friends');
    userList.value = res.data.data.friends || [];
  }
}

async function loadTab(tab) {
  activeTab.value = tab;
  const { data } = await api.get(`/users/${profile.value.username}/posts`, { params: { tab } });
  posts.value = data.data;
}

async function toggleFollow() {
  const { data } = await api.post(`/users/${profile.value._id}/follow`);
  isFollowing.value = data.data.following;
  followPending.value = data.data.status === 'pending';
}

async function startMessage() {
  await api.post('/messaging/conversations', { participantIds: [profile.value._id], type: 'direct' });
  router.push('/messages');
}

async function blockUser() {
  await api.post(`/users/${profile.value._id}/block`);
  store.dispatch('ui/notify', { message: t('profile.blockToggledToast'), variant: 'warning' });
  router.push('/feed');
}

function shareProfile() {
  if (!profile.value?.username) return;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  shareItem({
    title: `${profile.value.fullName} (@${profile.value.username}) on VEYLO`,
    text: profile.value.bio || t('tagline'),
    url: `${origin}/share/profile/${profile.value.username}`,
  });
}

async function subscribeToCreator() {
  if (!profile.value?._id) return;
  try {
    const { data } = await api.post('/commerce/subscriptions/subscribe', {
      creatorId: profile.value._id,
    });
    const checkoutUrl = data?.data?.checkout?.checkoutUrl;
    if (checkoutUrl && typeof window !== 'undefined') {
      window.location.href = checkoutUrl;
      return;
    }
    store.dispatch('ui/notify', {
      message: t('commerce.creatorSubscribedToast', { name: profile.value.fullName }),
      variant: 'success',
    });
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || t('commerce.tipFailedToast'),
      variant: 'danger',
    });
  }
}

watch(() => [route.params.username, route.meta.listMode], loadProfile);
onMounted(loadProfile);
</script>
