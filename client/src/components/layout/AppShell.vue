<template>
  <div class="veylo-shell min-vh-100 d-flex flex-column">
    <!-- Top Header -->
    <header class="sticky-top border-bottom" style="background: var(--veylo-surface); border-color: var(--veylo-border) !important; z-index: 1030">
      <div class="container-xl d-flex align-items-center justify-content-between py-2 gap-3">
        <router-link :to="isAuth ? '/feed' : '/'" class="text-decoration-none">
          <VeyloLogo :size="32" />
        </router-link>

        <form v-if="isAuth" @submit.prevent="goSearch" class="d-none d-md-flex flex-grow-1" style="max-width: 420px">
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
            />
          </div>
        </form>

        <div class="d-flex align-items-center gap-2">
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
              class="btn btn-sm veylo-btn-ghost position-relative px-2"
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

            <button class="btn btn-sm veylo-btn-ghost px-2" type="button" @click="handleLogout" :title="t('nav.logout')">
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
          <slot />
        </main>
      </div>
    </div>

    <main v-else class="flex-grow-1">
      <slot />
    </main>

    <!-- Global WebRTC Call Modal -->
    <CallModal v-if="isAuth" />

    <!-- Global Toast -->
    <div
      v-if="toast"
      class="position-fixed bottom-0 end-0 p-3"
      style="z-index: 1090"
    >
      <div class="alert shadow mb-0 py-2 px-3 rounded-pill" :class="`alert-${toast.variant || 'primary'}`">
        {{ toast.message }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import CallModal from '@/components/messaging/CallModal.vue';
import { useI18n } from '@/composables/useI18n';

defineProps({
  showSidebar: { type: Boolean, default: true },
});

const store = useStore();
const router = useRouter();
const { lang, t, toggleLanguage } = useI18n();
const quickSearch = ref('');

const isAuth = computed(() => store.getters['auth/isAuthenticated']);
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

function goSearch() {
  if (!quickSearch.value.trim()) return;
  router.push({ path: '/search', query: { q: quickSearch.value.trim() } });
}

async function handleLogout() {
  await store.dispatch('auth/logout');
  router.push('/');
}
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
</style>
