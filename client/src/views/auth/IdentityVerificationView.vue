<template>
  <AppShell>
    <div class="veylo-card p-4 p-md-5" style="max-width: 760px">
      <div class="d-flex align-items-center justify-content-between mb-3">
        <div>
          <span class="veylo-badge-human mb-2"><i class="bi bi-shield-check"></i> VEYLO Human ID</span>
          <h3 class="fw-bold mb-0">One Person = One Verified Account</h3>
        </div>
        <span class="badge rounded-pill fs-6" :class="statusBadge">{{ status?.verificationStatus || 'not_started' }}</span>
      </div>

      <p class="veylo-text-muted">
        Powered by <strong>Sumsub</strong>. VEYLO verifies document authenticity and liveness without ever storing raw ID photos,
        raw national ID numbers, or biometric templates in our database.
      </p>

      <div v-if="status?.isVerifiedHuman" class="alert alert-success d-flex align-items-center gap-2">
        <i class="bi bi-patch-check-fill fs-4"></i>
        <div>
          <strong>Your VEYLO Human ID is Verified!</strong>
          <div class="small">Verified on {{ new Date(status.verifiedAt).toLocaleDateString() }}.</div>
        </div>
      </div>

      <div v-else class="mt-4">
        <div class="p-3 rounded-3 mb-3" style="background: var(--veylo-surface-2)">
          <div class="row g-3 align-items-end">
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Verification Country</label>
              <select v-model="countryCode" class="form-select">
                <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option>
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Supported Document</label>
              <input class="form-control" :value="status?.countrySpec?.labels?.en || 'National ID / Passport'" disabled />
            </div>
          </div>
          <div class="form-check small mt-3">
            <input id="idConsent" v-model="consentAccepted" type="checkbox" class="form-check-input" />
            <label for="idConsent" class="form-check-label">
              I consent to identity & liveness verification via Sumsub under GDPR / PDPL privacy controls.
            </label>
          </div>
          <button
            class="btn veylo-btn-primary mt-3"
            :disabled="!consentAccepted || starting"
            @click="startSession"
          >
            {{ starting ? 'Creating Sumsub Session...' : 'Start / Retry Sumsub Verification' }}
          </button>
        </div>

        <div v-if="sessionData" class="alert alert-primary small">
          <div class="fw-bold mb-1">Sumsub Verification Session Active ({{ sessionData.mode }})</div>
          <div>Applicant Ref: <code>{{ sessionData.applicantId }}</code></div>
          <div>SDK Token: <code>{{ sessionData.sdkToken.slice(0, 22) }}...</code></div>
          <div class="mt-2 veylo-text-muted">
            In production, the official Sumsub WebSDK launches here. Verification activates only after our backend receives and validates a signed Sumsub webhook.
          </div>
        </div>

        <!-- Identity Dispute / Appeal -->
        <div v-if="['rejected', 'duplicate_review'].includes(status?.verificationStatus)" class="mt-4 p-3 rounded-3 border">
          <h6 class="fw-bold">Submit Identity Appeal / Dispute</h6>
          <textarea v-model="disputeReason" rows="3" class="form-control mb-2" placeholder="Explain why you believe this decision should be reviewed..."></textarea>
          <button class="btn btn-sm veylo-btn-primary" @click="submitDispute">Submit Appeal</button>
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

const store = useStore();
const status = ref(null);
const countryCode = ref('SA');
const consentAccepted = ref(true);
const starting = ref(false);
const sessionData = ref(null);
const disputeReason = ref('');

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
    store.dispatch('ui/notify', { message: 'Sumsub verification session initialized', variant: 'success' });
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
  store.dispatch('ui/notify', { message: 'Appeal submitted for human review', variant: 'info' });
}

onMounted(loadStatus);
</script>
