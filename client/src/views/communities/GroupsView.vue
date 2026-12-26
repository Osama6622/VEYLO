<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('groups.title') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('groups.subtitle') }}</p>
      </div>
      <button class="btn btn-sm veylo-btn-primary" @click="showCreate = !showCreate">{{ t('groups.newGroup') }}</button>
    </div>

    <div v-if="showCreate" class="veylo-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-3"><input v-model="form.name" class="form-control form-control-sm" :placeholder="t('groups.groupName')" /></div>
        <div class="col-md-4"><input v-model="form.description" class="form-control form-control-sm" :placeholder="t('common.description')" /></div>
        <div class="col-md-2"><input v-model="form.category" class="form-control form-control-sm" :placeholder="t('common.category')" /></div>
        <div class="col-md-1">
          <select v-model="form.privacy" class="form-select form-select-sm">
            <option value="public">{{ t('common.public') }}</option>
            <option value="private">{{ t('common.private') }}</option>
          </select>
        </div>
        <div class="col-md-2"><button class="btn btn-sm veylo-btn-primary w-100" @click="createGroup">{{ t('common.create') }}</button></div>
      </div>
    </div>

    <div class="row g-3">
      <div v-for="g in groups" :key="g._id" class="col-md-6">
        <div class="veylo-card p-4 h-100 d-flex flex-column justify-content-between">
          <div>
            <div class="d-flex justify-content-between align-items-start mb-2">
              <router-link :to="`/groups/${g.slug}`" class="h5 fw-bold text-decoration-none" style="color: var(--veylo-text)">
                {{ g.name }}
              </router-link>
              <span class="badge bg-primary-subtle text-primary rounded-pill">{{ g.privacy === 'private' ? t('common.private') : t('common.public') }}</span>
            </div>
            <p class="small veylo-text-muted">{{ g.description }}</p>
          </div>
          <div class="d-flex justify-content-between align-items-center pt-2 border-top small">
            <span class="veylo-text-muted">{{ t('common.members', { count: g.membersCount }) }} · {{ g.category }}</span>
            <router-link :to="`/groups/${g.slug}`" class="btn btn-sm veylo-btn-ghost">{{ t('groups.openGroup') }}</router-link>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const groups = ref([]);
const showCreate = ref(false);
const form = reactive({ name: '', description: '', category: 'Technology', privacy: 'public' });

async function load() {
  const { data } = await api.get('/groups');
  groups.value = data.data || [];
}

async function createGroup() {
  if (!form.name.trim()) return;
  await api.post('/groups', form);
  form.name = '';
  form.description = '';
  showCreate.value = false;
  await load();
}

onMounted(load);
</script>
