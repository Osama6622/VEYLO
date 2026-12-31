<template>
  <AppShell>
    <div class="row g-4">
      <!-- Events -->
      <div class="col-lg-6">
        <h4 class="fw-bold mb-3">{{ t('events.upcomingEvents') }}</h4>
        <div v-for="e in events" :key="e._id" class="veylo-card p-3 mb-3">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <span class="badge bg-primary-subtle text-primary mb-1">{{ e.isOnline ? t('common.online') : t('common.inPerson') }}</span>
              <h6 class="fw-bold mb-1">{{ e.title }}</h6>
              <div class="small veylo-text-muted mb-2">{{ new Date(e.startsAt).toLocaleString(locale) }} · {{ e.location }}</div>
              <p class="small mb-0">{{ e.description }}</p>
            </div>
            <button class="btn btn-sm veylo-btn-primary text-nowrap" @click="rsvp(e)">
              {{ t('events.rsvp', { count: e.attendeesCount }) }}
            </button>
          </div>
        </div>
      </div>

      <!-- Shared Memories -->
      <div class="col-lg-6">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h4 class="fw-bold mb-0">{{ t('events.sharedMemories') }}</h4>
          <button class="btn btn-sm veylo-btn-ghost" @click="createMemory">{{ t('events.newMemory') }}</button>
        </div>
        <div v-for="m in memories" :key="m._id" class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-1">{{ m.title }}</h6>
          <p class="small veylo-text-muted mb-2">{{ m.description }}</p>
          <div class="row g-2">
            <div v-for="item in m.items" :key="item._id" class="col-6">
              <img :src="item.mediaUrl" class="img-fluid rounded-3 w-100" style="height: 130px; object-fit: cover" :alt="item.caption || m.title || ''" />
              <div class="small veylo-text-muted mt-1">{{ item.caption }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const { locale, t } = useI18n();
const events = ref([]);
const memories = ref([]);

async function load() {
  const [eRes, mRes] = await Promise.all([api.get('/events'), api.get('/events/memories/list')]);
  events.value = eRes.data.data || [];
  memories.value = mRes.data.data || [];
}

async function rsvp(e) {
  const { data } = await api.post(`/events/${e._id}/rsvp`);
  e.attendeesCount = data.data.attendeesCount;
}

async function createMemory() {
  const title = window.prompt(t('events.promptMemoryTitle'));
  if (!title) return;
  await api.post('/events/memories', { title, description: t('events.defaultMemoryDesc'), privacy: 'public' });
  await load();
}

onMounted(load);
</script>
