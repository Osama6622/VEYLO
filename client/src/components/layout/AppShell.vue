<template>
  <div class="veylo-shell min-vh-100 d-flex flex-column" :class="{ 'veylo-has-mobile-nav': showSidebar && isAuth }">
    <!-- Top Header -->
    <header class="sticky-top border-bottom" style="background: var(--veylo-surface); border-color: var(--veylo-border) !important; z-index: 1030">
      <div class="container-xl d-flex align-items-center justify-content-between py-2 gap-1 gap-sm-3 px-2 px-sm-3">
        <router-link :to="isAuth ? '/feed' : '/'" class="text-decoration-none flex-shrink-0">
          <VeyloLogo :size="30" />
        </router-link>

        <!-- Instant Live Header Search -->
        <div
          v-if="isAuth"
          ref="searchBoxRef"
          class="d-none d-md-flex flex-grow-1 position-relative"
          style="max-width: 440px"
        >
          <form @submit.prevent="goSearch" class="w-100">
            <div class="input-group input-group-sm">
              <span class="input-group-text border-0" style="background: var(--veylo-surface-2); color: var(--veylo-text-muted)">
                <i class="bi bi-search"></i>
              </span>
              <input
                v-model="quickSearch"
                type="search"
                class="form-control border-0"
                :placeholder="t('nav.searchPlaceholder')"
                :aria-label="t('nav.globalSearchAria')"
                @input="onSearchInput"
                @focus="quickSearch.trim().length >= 2 && (showInstantResults = true)"
                @keydown.esc="closeInstantSearch"
              />
            </div>
          </form>

          <!-- Floating Instant Results Dropdown -->
          <div
            v-if="showInstantResults && quickSearch.trim().length >= 2"
            class="veylo-card shadow border p-2 position-absolute top-100 start-0 end-0 mt-2"
            style="z-index: 1060; max-height: 420px; overflow-y: auto"
          >
            <div v-if="searchingInstant" class="small veylo-text-muted text-center py-2">
              <span class="spinner-border spinner-border-sm me-2"></span>{{ t('common.loading') }}
            </div>

            <template v-else-if="hasInstantResults">
              <!-- People -->
              <div v-if="instantResults.people.length" class="mb-2">
                <div class="small fw-semibold px-2 py-1 veylo-text-muted">{{ t('nav.instantSearchPeople') }}</div>
                <router-link
                  v-for="u in instantResults.people"
                  :key="u._id"
                  :to="`/profile/${u.username}`"
                  class="veylo-instant-item d-flex align-items-center gap-2 px-2 py-1 rounded text-decoration-none"
                  @click="closeInstantSearch"
                >
                  <img
                    :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`"
                    class="veylo-avatar"
                    style="width: 28px; height: 28px"
                    alt=""
                  />
                  <div class="small">
                    <div class="fw-semibold" style="color: var(--veylo-text)">{{ u.fullName }}</div>
                    <div class="veylo-text-muted">@{{ u.username }}</div>
                  </div>
                </router-link>
              </div>

              <!-- Hashtags -->
              <div v-if="instantResults.hashtags.length" class="mb-2">
                <div class="small fw-semibold px-2 py-1 veylo-text-muted">{{ t('nav.instantSearchTags') }}</div>
                <div class="d-flex flex-wrap gap-1 px-2">
                  <router-link
                    v-for="tag in instantResults.hashtags"
                    :key="tag._id || tag.tag"
                    :to="{ path: '/search', query: { q: `#${tag.tag}`, type: 'posts' } }"
                    class="badge rounded-pill text-decoration-none px-2 py-1"
                    style="background: var(--veylo-surface-2); color: var(--veylo-text)"
                    @click="closeInstantSearch"
                  >
                    #{{ tag.tag }}
                  </router-link>
                </div>
              </div>

              <!-- Knowledge Rooms -->
              <div v-if="instantResults.knowledge.length" class="mb-2">
                <div class="small fw-semibold px-2 py-1 veylo-text-muted">{{ t('nav.instantSearchRooms') }}</div>
                <router-link
                  v-for="room in instantResults.knowledge"
                  :key="room._id"
                  to="/knowledge"
                  class="veylo-instant-item d-flex align-items-center gap-2 px-2 py-1 rounded text-decoration-none small"
                  @click="closeInstantSearch"
                >
                  <i class="bi bi-mortarboard text-primary"></i>
                  <span style="color: var(--veylo-text)">{{ room.title }}</span>
                </router-link>
              </div>

              <!-- Groups -->
              <div v-if="instantResults.groups.length" class="mb-2">
                <div class="small fw-semibold px-2 py-1 veylo-text-muted">{{ t('nav.instantSearchGroups') }}</div>
                <router-link
                  v-for="g in instantResults.groups"
                  :key="g._id"
                  :to="`/groups/${g._id}`"
                  class="veylo-instant-item d-flex align-items-center gap-2 px-2 py-1 rounded text-decoration-none small"
                  @click="closeInstantSearch"
                >
                  <i class="bi bi-people text-primary"></i>
                  <span style="color: var(--veylo-text)">{{ g.name }}</span>
                </router-link>
              </div>
            </template>

            <div v-else class="small veylo-text-muted text-center py-2">
              {{ t('nav.noInstantMatches') }}
            </div>

            <div class="border-top pt-2 mt-1 text-center" style="border-color: var(--veylo-border) !important">
              <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" @click="goSearch">
                {{ t('nav.viewAllResults', { q: quickSearch.trim() }) }}
              </button>
            </div>
          </div>
        </div>

        <div class="d-flex align-items-center gap-1 gap-sm-2 flex-shrink-0">
          <button
            class="btn btn-sm veylo-btn-ghost px-2"
            type="button"
            @click="toggleLanguage"
            :title="lang === 'en' ? t('nav.switchToAr') : t('nav.switchToEn')"
          >
            {{ lang === 'en' ? 'العربية' : 'EN' }}
          </button>

          <button
            class="btn btn-sm veylo-btn-ghost px-2"
            type="button"
            @click="toggleTheme"
            :aria-label="t('nav.toggleTheme')"
          >
            <i :class="theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill'"></i>
          </button>

          <template v-if="isAuth">
            <router-link
              to="/messages"
              class="btn btn-sm veylo-btn-ghost position-relative px-2 d-none d-lg-inline-flex"
              :aria-label="t('messaging.unreadMessagesAria')"
              :title="t('nav.messages')"
            >
              <i class="bi bi-chat-dots-fill"></i>
              <span
                v-if="unreadMessagesCount > 0"
                class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
                style="font-size: 0.65rem"
              >
                {{ unreadMessagesCount }}
              </span>
            </router-link>

            <router-link to="/notifications" class="btn btn-sm veylo-btn-ghost position-relative px-2" :aria-label="t('nav.notifications')">
              <i class="bi bi-bell-fill"></i>
              <span
                v-if="unreadCount > 0"
                class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
                style="font-size: 0.65rem"
              >
                {{ unreadCount }}
              </span>
            </router-link>

            <router-link
              v-if="!user?.isVerifiedHuman"
              to="/verify-identity"
              class="btn btn-sm btn-warning rounded-pill fw-semibold d-none d-sm-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-shield-exclamation"></i> {{ t('nav.verifyId') }}
            </router-link>

            <router-link :to="`/profile/${user?.username}`" class="d-flex align-items-center gap-2 text-decoration-none">
              <img
                :src="user?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${user?.username}`"
                class="veylo-avatar"
                :class="{ 'veylo-avatar-verified': user?.isVerifiedHuman }"
                style="width: 34px; height: 34px"
                :alt="user?.fullName"
              />
            </router-link>

            <button
              class="btn btn-sm veylo-btn-ghost px-2"
              type="button"
              :aria-label="t('nav.logout')"
              :title="t('nav.logout')"
              @click="handleLogout"
            >
              <i class="bi bi-box-arrow-right"></i>
            </button>
          </template>

          <template v-else>
            <router-link to="/login" class="btn btn-sm veylo-btn-ghost px-3">{{ t('nav.login') }}</router-link>
            <router-link to="/register" class="btn btn-sm veylo-btn-primary px-3">{{ t('nav.register') }}</router-link>
          </template>
        </div>
      </div>
    </header>

    <!-- Main 3-Column Social Workspace or Full Content -->
    <div v-if="showSidebar && isAuth" class="container-xl py-4 flex-grow-1">
      <div class="row g-4">
        <!-- Left Navigation Rail -->
        <aside class="col-lg-3 d-none d-lg-block">
          <div class="veylo-card p-3 position-sticky" style="top: 76px">
            <nav class="d-flex flex-column gap-1" :aria-label="t('nav.primaryNavAria')">
              <router-link v-for="item in navItems" :key="item.to" :to="item.to" class="nav-link-veylo justify-content-between">
                <span class="d-flex align-items-center" style="gap: 0.7rem">
                  <i :class="item.icon"></i>
                  <span>{{ item.label }}</span>
                </span>
                <span
                  v-if="item.badge > 0"
                  class="badge rounded-pill bg-danger"
                  style="font-size: 0.68rem"
                >
                  {{ item.badge }}
                </span>
              </router-link>

              <hr class="my-2" style="border-color: var(--veylo-border)" />

              <router-link to="/wellbeing" class="nav-link-veylo">
                <i class="bi bi-heart-pulse"></i>
                <span>{{ t('nav.wellbeing') }}</span>
              </router-link>
              <router-link to="/creator" class="nav-link-veylo">
                <i class="bi bi-bar-chart-line"></i>
                <span>{{ t('nav.creator') }}</span>
              </router-link>
              <router-link to="/settings/account" class="nav-link-veylo">
                <i class="bi bi-gear"></i>
                <span>{{ t('nav.settings') }}</span>
              </router-link>
              <router-link v-if="isAdminOrMod" to="/admin" class="nav-link-veylo text-primary fw-semibold">
                <i class="bi bi-shield-lock-fill"></i>
                <span>{{ t('nav.admin') }}</span>
              </router-link>
            </nav>
          </div>
        </aside>

        <!-- Primary Center Column -->
        <main class="col-12 col-lg-9">
          <!-- Calm Digital Wellbeing Nudge -->
          <div
            v-if="wellbeingNudge"
            class="veylo-card p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2 border-primary-subtle"
          >
            <div class="d-flex align-items-center gap-2 small">
              <i class="bi bi-heart-pulse text-primary fs-5"></i>
              <div>
                <div class="fw-bold">
                  {{ wellbeingNudge.type === 'limit' ? t('wellbeing.limitNudgeTitle') : t('wellbeing.breakNudgeTitle') }}
                </div>
                <div class="veylo-text-muted">
                  {{
                    wellbeingNudge.type === 'limit'
                      ? t('wellbeing.limitNudgeBody', { count: wellbeingNudge.minutes })
                      : t('wellbeing.breakNudgeBody', { count: wellbeingNudge.minutes })
                  }}
                </div>
              </div>
            </div>
            <div class="d-flex gap-2">
              <router-link to="/wellbeing" class="btn btn-sm veylo-btn-ghost">{{ t('wellbeing.adjustLimitsBtn') }}</router-link>
              <button type="button" class="btn btn-sm veylo-btn-primary" @click="dismissNudge">
                {{ t('wellbeing.takeBreakBtn') }}
              </button>
            </div>
          </div>

          <slot />
        </main>
      </div>
    </div>

    <main v-else-if="showSidebar" class="container-xl py-4 flex-grow-1">
      <slot />
    </main>

    <main v-else class="flex-grow-1">
      <slot />
    </main>

    <!-- Sticky Mobile Bottom Navigation Bar -->
    <nav
      v-if="showSidebar && isAuth"
      class="veylo-mobile-nav d-lg-none fixed-bottom border-top d-flex align-items-center justify-content-around"
      :aria-label="t('nav.mobileNavAria')"
    >
      <router-link to="/feed" class="veylo-mobile-tab">
        <i class="bi bi-house-door-fill"></i>
        <span class="veylo-mobile-label">{{ t('nav.feed') }}</span>
      </router-link>
      <router-link to="/explore" class="veylo-mobile-tab">
        <i class="bi bi-compass-fill"></i>
        <span class="veylo-mobile-label">{{ t('nav.explore') }}</span>
      </router-link>
      <router-link to="/reels" class="veylo-mobile-tab">
        <i class="bi bi-film"></i>
        <span class="veylo-mobile-label">{{ t('nav.reels') }}</span>
      </router-link>
      <router-link to="/messages" class="veylo-mobile-tab">
        <span class="position-relative d-inline-flex">
          <i class="bi bi-chat-dots-fill"></i>
          <span v-if="unreadMessagesCount > 0" class="veylo-mobile-badge badge rounded-pill bg-danger">
            {{ unreadMessagesCount }}
          </span>
        </span>
        <span class="veylo-mobile-label">{{ t('nav.messages') }}</span>
      </router-link>
      <router-link :to="`/profile/${user?.username}`" class="veylo-mobile-tab">
        <i class="bi bi-person-circle"></i>
        <span class="veylo-mobile-label">{{ t('nav.profile') }}</span>
      </router-link>
    </nav>

    <!-- Global WebRTC Call Modal -->
    <CallModal v-if="isAuth" />

    <!-- Installable Mobile PWA Banner -->
    <InstallPwaBanner />

    <!-- Global Toast -->
    <div
      v-if="toast"
      class="position-fixed end-0 p-3 veylo-toast-pos"
      style="z-index: 1090"
    >
      <div class="alert shadow mb-0 py-2 px-3 rounded-pill" :class="`alert-${toast.variant || 'primary'}`">
        {{ toast.message }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import api from '@/services/api';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import CallModal from '@/components/messaging/CallModal.vue';
import InstallPwaBanner from '@/components/common/InstallPwaBanner.vue';
import { useI18n } from '@/composables/useI18n';
import { useWellbeingTracker } from '@/composables/useWellbeingTracker';

defineProps({
  showSidebar: { type: Boolean, default: true },
});

const store = useStore();
const router = useRouter();
const { lang, t, toggleLanguage } = useI18n();

const quickSearch = ref('');
const searchBoxRef = ref(null);
const showInstantResults = ref(false);
const searchingInstant = ref(false);
const instantResults = reactive({
  people: [],
  hashtags: [],
  groups: [],
  knowledge: [],
});
let instantTimer = null;

const hasInstantResults = computed(
  () =>
    instantResults.people.length > 0 ||
    instantResults.hashtags.length > 0 ||
    instantResults.groups.length > 0 ||
    instantResults.knowledge.length > 0
);

const isAuth = computed(() => store.getters['auth/isAuthenticated']);
const { wellbeingNudge, dismissNudge } = useWellbeingTracker(isAuth);
const isAdminOrMod = computed(() => store.getters['auth/isAdminOrMod']);
const user = computed(() => store.state.auth.user);
const theme = computed(() => store.state.ui.theme);
const toast = computed(() => store.state.ui.toast);
const unreadCount = computed(() => store.state.notifications.unreadCount);
const unreadMessagesCount = computed(() => store.state.messaging.unreadTotal);

const navItems = computed(() => [
  { to: '/feed', label: t('nav.feed'), icon: 'bi bi-house-door-fill' },
  { to: '/explore', label: t('nav.explore'), icon: 'bi bi-compass-fill' },
  { to: '/stories', label: t('nav.stories'), icon: 'bi bi-play-circle-fill' },
  { to: '/reels', label: t('nav.reels'), icon: 'bi bi-film' },
  { to: '/messages', label: t('nav.messages'), icon: 'bi bi-chat-dots-fill', badge: unreadMessagesCount.value },
  { to: '/circles', label: t('nav.circles'), icon: 'bi bi-record-circle-fill' },
  { to: '/groups', label: t('nav.groups'), icon: 'bi bi-people-fill' },
  { to: '/knowledge', label: t('nav.knowledge'), icon: 'bi bi-mortarboard-fill' },
  { to: '/events', label: t('nav.events'), icon: 'bi bi-calendar-event-fill' },
  { to: '/businesses', label: t('nav.business'), icon: 'bi bi-building' },
  { to: '/marketplace', label: t('nav.marketplace'), icon: 'bi bi-bag-fill' },
  { to: '/bookmarks', label: t('nav.bookmarks'), icon: 'bi bi-bookmark-fill' },
]);

function toggleTheme() {
  store.dispatch('ui/toggleTheme');
}

function closeInstantSearch() {
  showInstantResults.value = false;
}

function onSearchInput() {
  const q = quickSearch.value.trim();
  clearTimeout(instantTimer);
  if (q.length < 2) {
    showInstantResults.value = false;
    return;
  }
  showInstantResults.value = true;
  searchingInstant.value = true;
  instantTimer = setTimeout(async () => {
    try {
      const { data } = await api.get('/explore/search', { params: { q, type: 'all' } });
      instantResults.people = (data?.data?.people || []).slice(0, 3);
      instantResults.hashtags = (data?.data?.hashtags || []).slice(0, 5);
      instantResults.groups = (data?.data?.groups || []).slice(0, 3);
      instantResults.knowledge = (data?.data?.knowledge || []).slice(0, 3);
    } catch {
      instantResults.people = [];
      instantResults.hashtags = [];
      instantResults.groups = [];
      instantResults.knowledge = [];
    } finally {
      searchingInstant.value = false;
    }
  }, 220);
}

function handleDocumentClick(e) {
  if (searchBoxRef.value && !searchBoxRef.value.contains(e.target)) {
    closeInstantSearch();
  }
}

function goSearch() {
  if (!quickSearch.value.trim()) return;
  closeInstantSearch();
  router.push({ path: '/search', query: { q: quickSearch.value.trim() } });
}

async function handleLogout() {
  await store.dispatch('auth/logout');
  router.push('/');
}

onMounted(() => document.addEventListener('click', handleDocumentClick));
onUnmounted(() => {
  clearTimeout(instantTimer);
  document.removeEventListener('click', handleDocumentClick);
});
</script>

<style scoped>
.nav-link-veylo {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.55rem 0.85rem;
  border-radius: 12px;
  color: var(--veylo-text);
  text-decoration: none;
  font-weight: 500;
  font-size: 0.93rem;
  transition: background 0.15s ease, color 0.15s ease;
}
.nav-link-veylo:hover,
.nav-link-veylo.router-link-active {
  background: rgba(79, 70, 229, 0.12);
  color: var(--veylo-primary);
  font-weight: 600;
}
[data-theme='dark'] .nav-link-veylo:hover,
[data-theme='dark'] .nav-link-veylo.router-link-active {
  background: rgba(99, 102, 241, 0.22);
  color: #a5b4fc;
}
.veylo-instant-item:hover {
  background: var(--veylo-surface-2);
}
.veylo-mobile-nav {
  width: 100%;
  padding: 6px 4px calc(6px + env(safe-area-inset-bottom, 0px));
  background: var(--veylo-surface);
  border-color: var(--veylo-border) !important;
  z-index: 1040;
}
.veylo-mobile-tab {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 0.68rem;
  line-height: 1.15;
  text-decoration: none;
  color: var(--veylo-text-muted);
  padding: 2px 4px;
  gap: 3px;
}
.veylo-mobile-label {
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.veylo-mobile-tab i {
  font-size: 1.15rem;
  line-height: 1;
}
.veylo-mobile-badge {
  position: absolute;
  top: -5px;
  inset-inline-end: -10px;
  font-size: 0.58rem;
  padding: 2px 5px;
  line-height: 1;
}
.veylo-mobile-tab.router-link-active {
  color: var(--veylo-primary);
  font-weight: 600;
}
[data-theme='dark'] .veylo-mobile-tab.router-link-active {
  color: #a5b4fc;
}
.veylo-toast-pos {
  bottom: 0;
}
@media (max-width: 991.98px) {
  .veylo-has-mobile-nav {
    padding-bottom: 68px;
  }
  .veylo-toast-pos {
    bottom: 64px;
  }
}
</style>
