<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('commerce.businessTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('commerce.businessSubtitle') }}</p>
      </div>
      <button class="btn btn-sm veylo-btn-primary" @click="showCreate = !showCreate">{{ t('commerce.createBusinessBtn') }}</button>
    </div>

    <div v-if="showCreate" class="veylo-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-3"><input v-model="form.name" class="form-control form-control-sm" :placeholder="t('commerce.businessName')" /></div>
        <div class="col-md-2"><input v-model="form.handle" class="form-control form-control-sm" :placeholder="t('commerce.handle')" /></div>
        <div class="col-md-2"><input v-model="form.category" class="form-control form-control-sm" :placeholder="t('common.category')" /></div>
        <div class="col-md-3"><input v-model="form.description" class="form-control form-control-sm" :placeholder="t('common.description')" /></div>
        <div class="col-md-2"><button class="btn btn-sm veylo-btn-primary w-100" @click="createPage">{{ t('common.create') }}</button></div>
      </div>
    </div>

    <div class="row g-3">
      <div v-for="b in pages" :key="b._id" class="col-md-6">
        <div class="veylo-card p-4 h-100">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <div>
              <h5 class="fw-bold mb-0">{{ b.name }} <i v-if="b.isVerifiedBusiness" class="bi bi-patch-check-fill text-primary"></i></h5>
              <div class="small veylo-text-muted">@{{ b.handle }} · {{ b.category }} · {{ b.location }}</div>
            </div>
            <button class="btn btn-sm veylo-btn-ghost" @click="follow(b)">{{ t('commerce.followCount', { count: b.followersCount }) }}</button>
          </div>
          <p class="small mb-2">{{ b.description }}</p>
          <div class="small veylo-text-muted">{{ t('commerce.views') }} {{ b.analytics?.pageViews || 0 }} · {{ t('commerce.reach') }} {{ b.analytics?.postReach || 0 }}</div>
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
const pages = ref([]);
const showCreate = ref(false);
const form = reactive({ name: '', handle: '', category: 'Technology', description: '' });

async function load() {
  const { data } = await api.get('/commerce/businesses');
  pages.value = data.data || [];
}

async function createPage() {
  if (!form.name || !form.handle) return;
  await api.post('/commerce/businesses', form);
  form.name = '';
  form.handle = '';
  form.description = '';
  showCreate.value = false;
  await load();
}

async function follow(b) {
  const { data } = await api.post(`/commerce/businesses/${b._id}/follow`);
  b.followersCount = data.data.followersCount;
}

onMounted(load);
</script>
