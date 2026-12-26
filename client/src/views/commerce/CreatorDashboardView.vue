<template>
  <AppShell>
    <h3 class="fw-bold mb-1">Creator Transparency & Monetization</h3>
    <p class="small veylo-text-muted mb-4">Real-time reach, engagement, contribution reputation & subscription tiers.</p>

    <div v-if="summary" class="row g-3 mb-4">
      <div v-for="k in kpis" :key="k.label" class="col-6 col-md-3">
        <div class="veylo-card p-3">
          <div class="small veylo-text-muted">{{ k.label }}</div>
          <div class="fs-3 fw-bold">{{ k.value }}</div>
        </div>
      </div>
    </div>

    <h5 class="fw-bold mb-3">VEYLO Subscription Tiers</h5>
    <div class="row g-3">
      <div v-for="tier in tiers" :key="tier.id" class="col-md-6 col-xl-3">
        <div class="veylo-card p-3 h-100 d-flex flex-column justify-content-between">
          <div>
            <h6 class="fw-bold">{{ tier.name }}</h6>
            <div class="fs-4 fw-bold text-primary mb-2">${{ tier.priceMonthly }}<span class="small veylo-text-muted">/mo</span></div>
            <ul class="small ps-3 mb-3">
              <li v-for="(f, i) in tier.features" :key="i">{{ f }}</li>
            </ul>
          </div>
          <button class="btn btn-sm veylo-btn-primary w-100" @click="subscribe(tier.id)">
            {{ currentTier === tier.id ? 'Active Plan' : 'Select Plan' }}
          </button>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';

const store = useStore();
const summary = ref(null);
const tiers = ref([]);
const currentTier = computed(() => store.state.auth.subscription?.tier || 'free');

const kpis = computed(() => [
  { label: 'Followers', value: summary.value?.followers || 0 },
  { label: 'Total Views', value: summary.value?.totalViews || 0 },
  { label: 'Engagement Rate', value: `${summary.value?.engagementRate || 0}%` },
  { label: 'Reputation Score', value: summary.value?.reputation?.score || 0 },
]);

async function load() {
  const [dRes, tRes] = await Promise.all([api.get('/commerce/creator/dashboard'), api.get('/commerce/subscriptions/tiers')]);
  summary.value = dRes.data.data.summary;
  tiers.value = tRes.data.data;
}

async function subscribe(tierId) {
  await api.post('/commerce/subscriptions/subscribe', { tierId });
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: `Activated ${tierId} tier!`, variant: 'success' });
}

onMounted(load);
</script>
