<template>
  <AppShell>
    <div class="veylo-card p-4 p-md-5" style="max-width: 760px">
      <div class="d-flex align-items-center justify-content-between mb-3">
        <div>
          <span class="veylo-badge-human mb-2"><i class="bi bi-shield-check"></i> {{ t('nav.verify') }}</span>
          <h3 class="fw-bold mb-0">{{ t('auth.humanIdHeading') }}</h3>
        </div>
        <span class="badge rounded-pill fs-6" :class="statusBadge">{{ statusLabel }}</span>
      </div>

      <p class="veylo-text-muted">
        {{ t('auth.sumsubIntro') }}
      </p>

      <div v-if="status?.isVerifiedHuman" class="alert alert-success d-flex align-items-center gap-2">
        <i class="bi bi-patch-check-fill fs-4"></i>
        <div>
          <strong>{{ t('auth.verifiedSuccessTitle') }}</strong>
          <div class="small">{{ t('auth.verifiedOn', { date: new Date(status.verifiedAt).toLocaleDateString(locale) }) }}</div>
        </div>
      </div>

      <div v-else class="mt-4">
        <div class="p-3 rounded-3 mb-3" style="background: var(--veylo-surface-2)">
          <div class="row g-3 align-items-end">
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.verificationCountry') }}</label>
              <select v-model="countryCode" class="form-select">
                <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">
                  {{ lang === 'ar' ? c.nameAr : c.name }}
                </option>
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.supportedDocument') }}</label>
              <input class="form-control" :value="status?.countrySpec?.labels?.[lang] || status?.countrySpec?.labels?.en || t('auth.defaultDocument')" disabled />
            </div>
          </div>
          <div class="form-check small mt-3">
            <input id="idConsent" v-model="consentAccepted" type="checkbox" class="form-check-input" />
            <label for="idConsent" class="form-check-label">
              {{ t('auth.idConsentLabel') }}
            </label>
          </div>
          <button
            class="btn veylo-btn-primary mt-3"
            :disabled="!consentAccepted || starting"
            @click="startSession"
          >
            {{ starting ? t('auth.startingSession') : t('auth.startRetryBtn') }}
          </button>
        </div>

        <div v-if="sessionData" class="alert alert-primary small">
          <div class="fw-bold mb-1">{{ t('auth.sessionActiveTitle', { mode: sessionData.mode }) }}</div>
          <div>{{ t('auth.applicantRef') }} <code>{{ sessionData.applicantId }}</code></div>
          <div>{{ t('auth.sdkToken') }} <code>{{ sessionData.sdkToken.slice(0, 22) }}...</code></div>
          <div class="mt-2 veylo-text-muted">
            {{ t('auth.prodSdkNote') }}
          </div>
        </div>

        <!-- Identity Dispute / Appeal -->
        <div v-if="['rejected', 'duplicate_review'].includes(status?.verificationStatus)" class="mt-4 p-3 rounded-3 border">
          <h6 class="fw-bold">{{ t('auth.appealHeading') }}</h6>
          <textarea v-model="disputeReason" rows="3" class="form-control mb-2" :placeholder="t('auth.appealPlaceholder')"></textarea>
          <button class="btn btn-sm veylo-btn-primary" @click="submitDispute">{{ t('auth.submitAppeal') }}</button>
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
import { COUNTRIES } from '@/constants';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { lang, locale, t } = useI18n();
const status = ref(null);
const countryCode = ref('SA');
const consentAccepted = ref(true);
const starting = ref(false);
const sessionData = ref(null);
const disputeReason = ref('');

const statusLabel = computed(() => {
  const s = status.value?.verificationStatus || 'not_started';
  return t(`auth.statuses.${s}`);
});

const statusBadge = computed(() => {
  const s = status.value?.verificationStatus;
  if (s === 'approved') return 'bg-success';
  if (s === 'pending') return 'bg-primary';
  if (s === 'duplicate_review' || s === 'disputed') return 'bg-warning text-dark';
  if (s === 'rejected') return 'bg-danger';
  return 'bg-secondary';
});

async function loadStatus() {
  const { data } = await api.get('/identity/status');
  status.value = data.data;
  if (data.data.countrySpec?.countryCode) countryCode.value = data.data.countrySpec.countryCode;
}

async function startSession() {
  starting.value = true;
  try {
    const { data } = await api.post('/identity/session', {
      countryCode: countryCode.value,
      consentAccepted: consentAccepted.value,
    });
    sessionData.value = data.data;
    await loadStatus();
    store.dispatch('ui/notify', { message: t('auth.sessionInitToast'), variant: 'success' });
  } catch (err) {
    store.dispatch('ui/notify', { message: err.response?.data?.error?.message || 'Error', variant: 'danger' });
  } finally {
    starting.value = false;
  }
}

async function submitDispute() {
  if (disputeReason.value.trim().length < 10) return;
  await api.post('/identity/dispute', { reason: disputeReason.value });
  disputeReason.value = '';
  await loadStatus();
  store.dispatch('ui/notify', { message: t('auth.appealSubmittedToast'), variant: 'info' });
}

onMounted(loadStatus);
</script>
