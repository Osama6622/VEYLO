<template>
  <AppShell>
    <div class="veylo-card p-4 p-md-5" style="max-width: 780px">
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
              <select v-model="selectedDocumentType" class="form-select">
                <option v-for="doc in availableDocuments" :key="doc" :value="doc">
                  {{ doc }}
                </option>
              </select>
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

        <!-- Active Session Metadata -->
        <div v-if="sessionData" class="alert alert-primary small mb-3">
          <div class="fw-bold mb-1">{{ t('auth.sessionActiveTitle', { mode: sessionData.mode }) }}</div>
          <div>{{ t('auth.applicantRef') }} <code>{{ sessionData.applicantId }}</code></div>
          <div>{{ t('auth.sdkToken') }} <code>{{ sessionData.sdkToken.slice(0, 22) }}...</code></div>
        </div>

        <!-- Live Sumsub WebSDK Mount -->
        <div v-if="sessionData?.mode === 'live'" class="mt-3">
          <div v-if="loadingSdk" class="small veylo-text-muted mb-2">
            <span class="spinner-border spinner-border-sm me-2"></span>{{ t('auth.liveWebSdkLoading') }}
          </div>
          <div
            id="veylo-sumsub-websdk-container"
            class="rounded-3 border overflow-hidden"
            style="min-height: 520px; background: var(--veylo-surface)"
          ></div>
        </div>

        <!-- Local Dev-Only Sumsub Sandbox Simulator -->
        <div
          v-else-if="sessionData?.mode === 'sandbox'"
          class="p-3 p-md-4 rounded-3 border border-primary-subtle mb-3"
          style="background: var(--veylo-surface)"
        >
          <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
            <h6 class="fw-bold mb-0">
              <i class="bi bi-cpu text-primary me-1"></i>
              {{ t('auth.sandboxWidgetTitle') }}
            </h6>
            <span class="badge bg-warning-subtle text-warning-emphasis rounded-pill">
              SANDBOX
            </span>
          </div>
          <p class="small veylo-text-muted mb-3">{{ t('auth.sandboxWidgetSubtitle') }}</p>

          <div class="mb-3">
            <label class="form-label small fw-semibold">{{ t('auth.sandboxPersonRefLabel') }}</label>
            <input
              v-model="simulatedPersonId"
              type="text"
              class="form-control form-control-sm"
              :placeholder="t('auth.sandboxPersonRefHint')"
            />
          </div>

          <div class="d-flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-sm btn-success rounded-pill px-3"
              :disabled="simulating"
              @click="simulateWebhook('approved')"
            >
              <i class="bi bi-check-circle me-1"></i>
              {{ t('auth.simulateApproveBtn') }}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-warning rounded-pill px-3"
              :disabled="simulating"
              @click="simulateWebhook('duplicate')"
            >
              <i class="bi bi-people me-1"></i>
              {{ t('auth.simulateDuplicateBtn') }}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-danger rounded-pill px-3"
              :disabled="simulating"
              @click="simulateWebhook('rejected')"
            >
              <i class="bi bi-x-circle me-1"></i>
              {{ t('auth.simulateRejectBtn') }}
            </button>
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
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import { getSocket } from '@/services/socket';
import AppShell from '@/components/layout/AppShell.vue';
import { COUNTRIES } from '@/constants';
import { useI18n } from '@/composables/useI18n';

const COUNTRY_DOCS_FALLBACK = {
  SA: ['NATIONAL_ID', 'IQAMA', 'PASSPORT'],
  EG: ['NATIONAL_ID', 'PASSPORT'],
  AE: ['EMIRATES_ID', 'PASSPORT'],
  US: ['DRIVERS_LICENSE', 'STATE_ID', 'PASSPORT'],
  GB: ['PASSPORT', 'DRIVERS_LICENSE'],
};

const store = useStore();
const { lang, locale, t } = useI18n();
const status = ref(null);
const countrySpecs = ref(COUNTRY_DOCS_FALLBACK);
const countryCode = ref('SA');
const selectedDocumentType = ref('NATIONAL_ID');
const consentAccepted = ref(true);
const starting = ref(false);
const loadingSdk = ref(false);
const simulating = ref(false);
const simulatedPersonId = ref('');
const sessionData = ref(null);
const disputeReason = ref('');

const availableDocuments = computed(() => {
  const fromApi = countrySpecs.value?.[countryCode.value];
  if (Array.isArray(fromApi)) return fromApi;
  if (fromApi?.documents) return fromApi.documents;
  return status.value?.countrySpec?.documents || ['PASSPORT', 'NATIONAL_ID'];
});

watch(availableDocuments, (docs) => {
  if (!docs.includes(selectedDocumentType.value)) {
    selectedDocumentType.value = docs[0] || 'NATIONAL_ID';
  }
});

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
  if (data.data.countrySpec?.countryCode && !sessionData.value) {
    countryCode.value = data.data.countrySpec.countryCode;
  }
}

async function loadCountries() {
  try {
    const { data } = await api.get('/identity/countries');
    if (data?.data) countrySpecs.value = data.data;
  } catch {
    // Keep local fallback
  }
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (window.snsWebSdk) return resolve(window.snsWebSdk);
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.snsWebSdk));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(window.snsWebSdk);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function launchLiveWebSdk(session) {
  loadingSdk.value = true;
  try {
    await nextTick();
    await loadScriptOnce(session.webSdkScriptUrl);
    if (!window.snsWebSdk) return;

    const sdkInstance = window.snsWebSdk
      .init(session.sdkToken, async () => {
        const { data } = await api.post('/identity/session/refresh-token');
        return data.data.sdkToken;
      })
      .withConf({ lang: lang.value })
      .withOptions({ addViewportTag: false, adaptIframeHeight: true })
      .on('idCheck.onApplicantStatusChanged', async () => {
        await loadStatus();
        await store.dispatch('auth/fetchMe');
      })
      .build();

    sdkInstance.launch('#veylo-sumsub-websdk-container');
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err?.message || 'Could not load Sumsub WebSDK',
      variant: 'warning',
    });
  } finally {
    loadingSdk.value = false;
  }
}

async function startSession() {
  starting.value = true;
  try {
    const { data } = await api.post('/identity/session', {
      countryCode: countryCode.value,
      documentType: selectedDocumentType.value,
      consentAccepted: consentAccepted.value,
    });
    sessionData.value = data.data;
    await loadStatus();
    store.dispatch('ui/notify', { message: t('auth.sessionInitToast'), variant: 'success' });

    if (data.data.mode === 'live' && data.data.webSdkScriptUrl) {
      await launchLiveWebSdk(data.data);
    }
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Error',
      variant: 'danger',
    });
  } finally {
    starting.value = false;
  }
}

async function simulateWebhook(outcome) {
  if (!sessionData.value?.applicantId) return;
  simulating.value = true;
  try {
    const { data } = await api.post('/identity/dev-simulate-webhook', {
      applicantId: sessionData.value.applicantId,
      outcome,
      documentType: selectedDocumentType.value,
      simulatedPersonId: simulatedPersonId.value.trim() || undefined,
    });
    await loadStatus();
    await store.dispatch('auth/fetchMe');
    store.dispatch('ui/notify', {
      message: t('auth.simulationCompleteToast', { status: t(`auth.statuses.${data.data.status}`) }),
      variant: data.data.status === 'approved' ? 'success' : data.data.status === 'rejected' ? 'danger' : 'warning',
    });
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Simulation failed',
      variant: 'danger',
    });
  } finally {
    simulating.value = false;
  }
}

async function submitDispute() {
  if (disputeReason.value.trim().length < 10) return;
  await api.post('/identity/dispute', { reason: disputeReason.value });
  disputeReason.value = '';
  await loadStatus();
  store.dispatch('ui/notify', { message: t('auth.appealSubmittedToast'), variant: 'info' });
}

async function handleIdentitySocketUpdate() {
  await loadStatus();
  await store.dispatch('auth/fetchMe');
}

onMounted(async () => {
  await Promise.all([loadCountries(), loadStatus()]);
  const sock = getSocket();
  if (sock) sock.on('identity:updated', handleIdentitySocketUpdate);
});

onUnmounted(() => {
  const sock = getSocket();
  if (sock) sock.off('identity:updated', handleIdentitySocketUpdate);
});
</script>
