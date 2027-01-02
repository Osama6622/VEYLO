<template>
  <AppShell>
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h3 class="fw-bold mb-1">{{ t('commerce.creatorTitle') }}</h3>
        <p class="small veylo-text-muted mb-0">{{ t('commerce.creatorSubtitle') }}</p>
      </div>
      <span v-if="paymentProvider" class="badge rounded-pill" :class="paymentProvider.mode === 'live' ? 'bg-success' : 'bg-primary-subtle text-primary'">
        <i class="bi bi-credit-card me-1"></i>
        {{ paymentProvider.provider.toUpperCase() }} · {{ paymentProvider.mode === 'live' ? t('admin.modeLive') : t('admin.modeSandbox') }}
      </span>
    </div>

    <!-- Performance KPIs -->
    <div v-if="summary" class="row g-3 mb-4">
      <div v-for="k in kpis" :key="k.label" class="col-6 col-md-3">
        <div class="veylo-card p-3">
          <div class="small veylo-text-muted">{{ k.label }}</div>
          <div class="fs-3 fw-bold">{{ k.value }}</div>
        </div>
      </div>
    </div>

    <!-- Transparent Revenue & Balance -->
    <div v-if="earnings" class="veylo-card p-3 p-md-4 mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h5 class="fw-bold mb-0">{{ t('commerce.earningsHeading') }}</h5>
        <span class="small veylo-text-muted">
          {{ t('commerce.feeTransparencyNote', { fee: Math.round((earnings.platformFeeRate ?? 0.1) * 100) }) }}
        </span>
      </div>
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3">
          <div class="p-3 rounded-3" style="background: var(--veylo-surface-2)">
            <div class="small veylo-text-muted">{{ t('commerce.availableBalance') }}</div>
            <div class="fs-4 fw-bold text-success">${{ earnings.availableBalance.toFixed(2) }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="p-3 rounded-3" style="background: var(--veylo-surface-2)">
            <div class="small veylo-text-muted">{{ t('commerce.totalNetEarned') }}</div>
            <div class="fs-4 fw-bold">${{ earnings.totalNetEarned.toFixed(2) }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="p-3 rounded-3" style="background: var(--veylo-surface-2)">
            <div class="small veylo-text-muted">{{ t('commerce.platformFee') }}</div>
            <div class="fs-4 fw-bold">${{ earnings.totalPlatformFees.toFixed(2) }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="p-3 rounded-3" style="background: var(--veylo-surface-2)">
            <div class="small veylo-text-muted">{{ t('commerce.totalPaidOut') }}</div>
            <div class="fs-4 fw-bold">${{ earnings.totalPaidOut.toFixed(2) }}</div>
          </div>
        </div>
      </div>

      <!-- Request Payout Form -->
      <div class="border-top pt-3" style="border-color: var(--veylo-border) !important">
        <h6 class="fw-bold mb-2">{{ t('commerce.requestPayoutHeading') }}</h6>
        <form class="row g-2 align-items-end" @submit.prevent="requestPayout">
          <div class="col-6 col-md-2">
            <label for="payoutAmount" class="form-label small fw-semibold">{{ t('commerce.tipAmountLabel') }}</label>
            <input id="payoutAmount" v-model.number="payoutForm.amount" type="number" min="10" step="0.5" class="form-control form-control-sm" required />
          </div>
          <div class="col-6 col-md-2">
            <label for="payoutCurrency" class="form-label small fw-semibold">{{ t('commerce.currencyLabel') }}</label>
            <select id="payoutCurrency" v-model="payoutForm.currency" class="form-select form-select-sm">
              <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
            </select>
          </div>
          <div class="col-md-3">
            <label for="payoutMethod" class="form-label small fw-semibold">{{ t('commerce.payoutMethodLabel') }}</label>
            <select id="payoutMethod" v-model="payoutForm.method" class="form-select form-select-sm">
              <option value="bank_iban">{{ t('commerce.methodIban') }}</option>
              <option value="stripe_connect">{{ t('commerce.methodStripe') }}</option>
              <option value="mena_wallet">{{ t('commerce.methodWallet') }}</option>
            </select>
          </div>
          <div class="col-md-3">
            <label for="payoutDest" class="form-label small fw-semibold">{{ t('commerce.payoutDestLabel') }}</label>
            <input id="payoutDest" v-model="payoutForm.destinationLabel" type="text" class="form-control form-control-sm" :placeholder="t('commerce.payoutDestPlaceholder')" required />
          </div>
          <div class="col-md-2">
            <button type="submit" class="btn btn-sm veylo-btn-primary w-100" :disabled="requestingPayout">
              {{ t('commerce.requestPayoutBtn') }}
            </button>
          </div>
        </form>
      </div>

      <!-- Payout History -->
      <div v-if="payoutRequests.length" class="mt-4 table-responsive">
        <h6 class="fw-bold mb-2">{{ t('commerce.payoutHistoryHeading') }}</h6>
        <table class="table table-sm small mb-0">
          <thead>
            <tr>
              <th>{{ t('commerce.tipAmountLabel') }}</th>
              <th>{{ t('commerce.payoutMethodLabel') }}</th>
              <th>{{ t('commerce.payoutDestLabel') }}</th>
              <th>{{ t('admin.columns.status') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in payoutRequests" :key="p._id">
              <td class="fw-semibold">{{ p.currency }} {{ Number(p.amount).toFixed(2) }}</td>
              <td>{{ p.method }}</td>
              <td><code>{{ p.destinationLabel }}</code></td>
              <td>
                <span class="badge rounded-pill" :class="payoutBadgeClass(p.status)">{{ p.status }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Recent Revenue Ledger -->
    <div v-if="recentTransactions.length" class="veylo-card p-3 mb-4 table-responsive">
      <h6 class="fw-bold mb-3">{{ t('commerce.revenueLedgerHeading') }}</h6>
      <table class="table table-sm small mb-0">
        <thead>
          <tr>
            <th>{{ t('commerce.supporterCol') }}</th>
            <th>{{ t('commerce.typeCol') }}</th>
            <th>{{ t('commerce.grossNetCol') }}</th>
            <th>{{ t('commerce.noteCol') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="tx in recentTransactions" :key="tx._id">
            <td>{{ tx.payer?.fullName || 'Supporter' }} <span class="veylo-text-muted">@{{ tx.payer?.username }}</span></td>
            <td><span class="badge bg-primary-subtle text-primary rounded-pill">{{ tx.kind }}</span></td>
            <td>
              <strong>{{ tx.currency }} {{ Number(tx.netAmount).toFixed(2) }}</strong>
              <span class="veylo-text-muted"> / {{ Number(tx.grossAmount).toFixed(2) }}</span>
            </td>
            <td class="veylo-text-muted">{{ tx.message || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Platform Subscription Plans -->
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0">{{ t('commerce.tiersHeading') }}</h5>
      <button
        v-if="currentTier !== 'free' && !currentSub?.cancelAtPeriodEnd"
        type="button"
        class="btn btn-sm btn-outline-danger rounded-pill px-3"
        @click="cancelPlan"
      >
        {{ t('commerce.cancelPlanBtn') }}
      </button>
      <span v-else-if="currentSub?.cancelAtPeriodEnd" class="badge bg-warning-subtle text-warning-emphasis rounded-pill">
        {{ t('commerce.cancelPendingBadge') }}
      </span>
    </div>
    <div class="row g-3">
      <div v-for="tier in tiers" :key="tier.id" class="col-md-6 col-xl-3">
        <div class="veylo-card p-3 h-100 d-flex flex-column justify-content-between">
          <div>
            <h6 class="fw-bold">{{ tierName(tier) }}</h6>
            <div class="fs-4 fw-bold text-primary mb-2">${{ tier.priceMonthly }}<span class="small veylo-text-muted">{{ t('commerce.perMonth') }}</span></div>
            <ul class="small ps-3 mb-3">
              <li v-for="(f, i) in tierFeatures(tier)" :key="i">{{ f }}</li>
            </ul>
          </div>
          <button class="btn btn-sm veylo-btn-primary w-100" @click="subscribe(tier.id)">
            {{ currentTier === tier.id ? t('commerce.activePlan') : t('commerce.selectPlan') }}
          </button>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const CURRENCIES = ['USD', 'SAR', 'AED', 'EGP', 'EUR', 'GBP'];

const store = useStore();
const { lang, t } = useI18n();
const summary = ref(null);
const earnings = ref(null);
const recentTransactions = ref([]);
const payoutRequests = ref([]);
const paymentProvider = ref(null);
const tiers = ref([]);
const requestingPayout = ref(false);

const payoutForm = reactive({
  amount: 25,
  currency: 'USD',
  method: 'bank_iban',
  destinationLabel: '',
});

const currentSub = computed(() => store.state.auth.subscription);
const currentTier = computed(() => currentSub.value?.tier || 'free');

const kpis = computed(() => [
  { label: t('commerce.kpiFollowers'), value: summary.value?.followers || 0 },
  { label: t('commerce.kpiViews'), value: summary.value?.totalViews || 0 },
  { label: t('commerce.kpiEngagement'), value: `${summary.value?.engagementRate || 0}%` },
  { label: t('commerce.kpiReputation'), value: summary.value?.reputation?.score || 0 },
]);

function payoutBadgeClass(status) {
  if (status === 'paid') return 'bg-success';
  if (status === 'approved') return 'bg-primary';
  if (status === 'rejected') return 'bg-danger';
  return 'bg-warning-subtle text-warning-emphasis';
}

function tierName(tier) {
  const translated = t(`commerce.tiers.${tier.id}.name`);
  return translated === `commerce.tiers.${tier.id}.name` ? tier.name : translated;
}

function tierFeatures(tier) {
  const translated = t(`commerce.tiers.${tier.id}.features`);
  return Array.isArray(translated) ? translated : tier.features;
}

async function load() {
  const [dRes, tRes] = await Promise.all([
    api.get('/commerce/creator/dashboard'),
    api.get('/commerce/subscriptions/tiers'),
  ]);
  const d = dRes.data.data || {};
  summary.value = d.summary || null;
  earnings.value = d.earnings || null;
  recentTransactions.value = d.recentTransactions || [];
  payoutRequests.value = d.payoutRequests || [];
  paymentProvider.value = d.paymentProvider || null;
  tiers.value = tRes.data.data || [];
}

async function requestPayout() {
  requestingPayout.value = true;
  try {
    await api.post('/commerce/creator/payouts', { ...payoutForm });
    payoutForm.destinationLabel = '';
    await load();
    store.dispatch('ui/notify', { message: t('commerce.payoutRequestedToast'), variant: 'success' });
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || t('commerce.payoutFailedToast'),
      variant: 'danger',
    });
  } finally {
    requestingPayout.value = false;
  }
}

async function subscribe(tierId) {
  const { data } = await api.post('/commerce/subscriptions/subscribe', { tierId });
  const checkoutUrl = data?.data?.checkout?.checkoutUrl;
  if (checkoutUrl && typeof window !== 'undefined') {
    window.location.href = checkoutUrl;
    return;
  }
  await store.dispatch('auth/fetchMe');
  await load();
  const label = lang.value ? tierName({ id: tierId, name: tierId }) : tierId;
  store.dispatch('ui/notify', { message: t('commerce.tierActivatedToast', { tier: label }), variant: 'success' });
}

async function cancelPlan() {
  await api.post('/commerce/subscriptions/cancel', {});
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: t('commerce.cancelPlanToast'), variant: 'info' });
}

onMounted(load);
</script>
