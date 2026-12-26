<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h3 class="fw-bold mb-0">{{ t('notifications.notificationsTitle') }}</h3>
      <button class="btn btn-sm veylo-btn-ghost" @click="markAll">{{ t('notifications.markAllRead') }}</button>
    </div>

    <div class="veylo-pill-nav mb-3">
      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        class="veylo-pill"
        :class="{ active: activeCategory === cat }"
        @click="selectCategory(cat)"
      >
        {{ t(`notifications.categories.${cat}`) }}
      </button>
    </div>

    <div class="veylo-card p-3">
      <div
        v-for="n in items"
        :key="n._id"
        role="button"
        tabindex="0"
        class="veylo-notif-item d-flex justify-content-between align-items-start p-3 rounded mb-2 gap-3"
        :class="{ 'veylo-notif-unread': !n.isRead }"
        @click="openNotification(n)"
        @keyup.enter="openNotification(n)"
      >
        <div class="d-flex align-items-start gap-3 flex-grow-1">
          <router-link
            v-if="n.actor?.username"
            :to="`/profile/${n.actor.username}`"
            class="flex-shrink-0"
            @click.stop
          >
            <img
              :src="n.actor?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${n.actor.username}`"
              class="veylo-avatar"
              style="width: 40px; height: 40px"
              :alt="n.actor?.fullName"
            />
          </router-link>
          <div
            v-else
            class="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
            style="width: 40px; height: 40px; background: rgba(79, 70, 229, 0.12); color: var(--veylo-primary)"
          >
            <i :class="typeIcon(n.type)"></i>
          </div>

          <div class="flex-grow-1">
            <div class="d-flex align-items-center flex-wrap gap-2">
              <span
                v-if="!n.isRead"
                class="rounded-circle d-inline-block flex-shrink-0"
                style="width: 8px; height: 8px; background: var(--veylo-primary)"
              ></span>
              <span class="fw-semibold">{{ n.title }}</span>
              <span v-if="!n.isRead" class="badge bg-primary-subtle text-primary rounded-pill" style="font-size: 0.7rem">
                {{ t('notifications.unreadBadge') }}
              </span>
            </div>
            <div v-if="n.body" class="small veylo-text-muted mt-1">{{ n.body }}</div>
            <div class="small veylo-text-muted mt-1 d-flex align-items-center gap-2">
              <span>{{ new Date(n.createdAt).toLocaleString(locale) }}</span>
              <span class="text-primary fw-medium">{{ t('notifications.viewDetails') }} {{ isRtl ? '←' : '→' }}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="btn btn-sm veylo-btn-ghost flex-shrink-0"
          :aria-label="t('notifications.deleteAria')"
          @click.stop="remove(n._id)"
        >
          <i class="bi bi-x"></i>
        </button>
      </div>
      <div v-if="!items.length" class="text-center py-4 veylo-text-muted">{{ t('notifications.allCaughtUp') }}</div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const router = useRouter();
const { isRtl, locale, t } = useI18n();

const categories = ['all', 'comment', 'like', 'follow', 'message', 'identity'];
const activeCategory = ref('all');
const items = computed(() => store.state.notifications.items);

function typeIcon(type) {
  if (type === 'comment' || type === 'reply') return 'bi bi-chat-dots-fill';
  if (type === 'like') return 'bi bi-heart-fill';
  if (type === 'follow') return 'bi bi-person-plus-fill';
  if (type === 'message') return 'bi bi-envelope-fill';
  if (type === 'identity') return 'bi bi-patch-check-fill';
  return 'bi bi-bell-fill';
}

function resolveNotificationLink(n) {
  if (n.link) return n.link;
  if (n.type === 'follow' && n.actor?.username) return `/profile/${n.actor.username}`;
  if (n.type === 'message') return '/messages';
  if (n.type === 'identity') return '/verify-identity';
  return '/feed';
}

async function selectCategory(cat) {
  activeCategory.value = cat;
  await store.dispatch('notifications/fetch', cat);
}

async function openNotification(n) {
  if (!n.isRead) {
    await store.dispatch('notifications/markRead', n._id);
  }
  router.push(resolveNotificationLink(n));
}

function markAll() {
  store.dispatch('notifications/markAllRead');
}

async function remove(id) {
  await api.delete(`/notifications/${id}`);
  store.dispatch('notifications/fetch', activeCategory.value);
}

onMounted(() => store.dispatch('notifications/fetch', activeCategory.value));
</script>

<style scoped>
.veylo-notif-item {
  cursor: pointer;
  border: 1px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.veylo-notif-item:hover {
  background: var(--veylo-surface-2);
  border-color: var(--veylo-border);
}
.veylo-notif-unread {
  background: var(--veylo-surface-2);
}
</style>
