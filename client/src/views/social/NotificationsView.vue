<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h3 class="fw-bold mb-0">{{ t('notifications.notificationsTitle') }}</h3>
      <button class="btn btn-sm veylo-btn-ghost" @click="markAll">{{ t('notifications.markAllRead') }}</button>
    </div>

    <div class="veylo-card p-3">
      <div
        v-for="n in items"
        :key="n._id"
        class="d-flex justify-content-between align-items-start p-3 rounded mb-2"
        :style="{ background: n.isRead ? 'transparent' : 'var(--veylo-surface-2)' }"
      >
        <div>
          <div class="fw-semibold">{{ n.title }}</div>
          <div v-if="n.body" class="small veylo-text-muted">{{ n.body }}</div>
          <div class="small veylo-text-muted mt-1">{{ new Date(n.createdAt).toLocaleString(locale) }}</div>
        </div>
        <button class="btn btn-sm veylo-btn-ghost" @click="remove(n._id)"><i class="bi bi-x"></i></button>
      </div>
      <div v-if="!items.length" class="text-center py-4 veylo-text-muted">{{ t('notifications.allCaughtUp') }}</div>
    </div>
  </AppShell>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { locale, t } = useI18n();
const items = computed(() => store.state.notifications.items);

function markAll() {
  store.dispatch('notifications/markAllRead');
}

async function remove(id) {
  await api.delete(`/notifications/${id}`);
  store.dispatch('notifications/fetch');
}

onMounted(() => store.dispatch('notifications/fetch'));
</script>
