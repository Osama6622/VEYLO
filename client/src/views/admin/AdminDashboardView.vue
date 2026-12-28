<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <span class="badge bg-primary rounded-pill mb-1">{{ t('admin.consoleBadge') }}</span>
        <h3 class="fw-bold mb-0">{{ t('admin.title') }}</h3>
      </div>
    </div>

    <!-- All 13 Admin Sections Navigation -->
    <div class="veylo-pill-nav mb-4">
      <router-link
        v-for="tab in adminTabIds"
        :key="tab"
        :to="tab === 'overview' ? '/admin' : `/admin/${tab}`"
        class="veylo-pill text-decoration-none"
        :class="{ active: section === tab }"
      >
        {{ t(`admin.tabs.${tab}`) }}
      </router-link>
    </div>

    <!-- 1. Overview & Analytics -->
    <div v-if="section === 'overview' || section === 'analytics'">
      <div v-if="overview" class="row g-3 mb-4">
        <div v-for="(val, key) in overview.kpis" :key="key" class="col-6 col-md-4 col-xl-3">
          <div class="veylo-card p-3">
            <div class="small veylo-text-muted">{{ kpiLabel(key) }}</div>
            <div class="fs-3 fw-bold">{{ val }}</div>
          </div>
        </div>
      </div>
      <div v-if="overview?.health" class="veylo-card p-3 small mb-3">
        <strong>{{ t('admin.serviceHealth') }}</strong> DB = <code>{{ overview.health.database.status }}</code> · Redis = <code>{{ overview.health.redis.status }}</code> · Uptime = <code>{{ overview.health.uptimeSeconds }}s</code>
      </div>

      <div v-if="overview?.providers" class="veylo-card p-3">
        <h6 class="fw-bold mb-3">{{ t('admin.providersTitle') }}</h6>
        <div class="row g-2 small">
          <div class="col-12 col-md-6 col-xl-4">
            <div class="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style="background: var(--veylo-surface-2)">
              <span>{{ t('admin.providerSumsub') }}</span>
              <span class="badge rounded-pill" :class="overview.providers.sumsub.configured ? 'bg-success' : 'bg-warning-subtle text-warning-emphasis'">
                {{ overview.providers.sumsub.configured ? t('admin.modeLive') : t('admin.modeSandbox') }}
              </span>
            </div>
          </div>
          <div class="col-12 col-md-6 col-xl-4">
            <div class="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style="background: var(--veylo-surface-2)">
              <span>{{ t('admin.providerStorage') }} ({{ overview.providers.storage.provider }})</span>
              <span class="badge rounded-pill" :class="overview.providers.storage.configured ? 'bg-success' : 'bg-secondary-subtle text-secondary'">
                {{ overview.providers.storage.configured ? t('admin.modeLive') : overview.providers.storage.mode }}
              </span>
            </div>
          </div>
          <div class="col-12 col-md-6 col-xl-4">
            <div class="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style="background: var(--veylo-surface-2)">
              <span>{{ t('admin.providerAi') }} ({{ overview.providers.ai.provider }})</span>
              <span class="badge rounded-pill" :class="overview.providers.ai.configured ? 'bg-success' : 'bg-secondary-subtle text-secondary'">
                {{ overview.providers.ai.configured ? t('admin.modeLive') : overview.providers.ai.mode }}
              </span>
            </div>
          </div>
          <div class="col-12 col-md-6 col-xl-4">
            <div class="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style="background: var(--veylo-surface-2)">
              <span>{{ t('admin.providerDelivery') }}</span>
              <span class="badge bg-primary-subtle text-primary rounded-pill">
                {{ overview.providers.delivery.email }} / {{ overview.providers.delivery.sms }} / {{ overview.providers.delivery.push }}
              </span>
            </div>
          </div>
          <div class="col-12 col-md-6 col-xl-4">
            <div class="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style="background: var(--veylo-surface-2)">
              <span>{{ t('admin.providerPayments') }} ({{ overview.providers.payments.provider }})</span>
              <span class="badge rounded-pill" :class="overview.providers.payments.enabled ? 'bg-success' : 'bg-secondary-subtle text-secondary'">
                {{ overview.providers.payments.enabled ? t('admin.modeLive') : t('admin.modeSandbox') }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. User Management -->
    <div v-else-if="section === 'users'" class="veylo-card p-3 table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead>
          <tr>
            <th>{{ t('admin.columns.user') }}</th>
            <th>{{ t('admin.columns.role') }}</th>
            <th>{{ t('admin.columns.humanId') }}</th>
            <th>{{ t('admin.columns.status') }}</th>
            <th>{{ t('admin.columns.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in users" :key="u._id">
            <td><strong>{{ u.fullName }}</strong> <div class="small veylo-text-muted">@{{ u.username }} · {{ u.email }}</div></td>
            <td><span class="badge bg-secondary-subtle text-secondary">{{ u.role }}</span></td>
            <td>{{ t(`auth.statuses.${u.verificationStatus || 'not_started'}`) }}</td>
            <td>{{ u.status }}</td>
            <td class="d-flex gap-1">
              <button class="btn btn-sm btn-outline-warning" @click="updateUser(u._id, 'suspended')">{{ t('common.suspend') }}</button>
              <button class="btn btn-sm btn-outline-success" @click="updateUser(u._id, 'active')">{{ t('common.restore') }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 3. Identity Verification Management -->
    <div v-else-if="section === 'identities'" class="veylo-card p-3 table-responsive">
      <p class="small veylo-text-muted">{{ t('admin.privacyNotice') }}</p>
      <table class="table table-sm align-middle mb-0">
        <thead>
          <tr>
            <th>{{ t('admin.columns.user') }}</th>
            <th>{{ t('admin.columns.countryDoc') }}</th>
            <th>{{ t('admin.columns.status') }}</th>
            <th>{{ t('admin.columns.notes') }}</th>
            <th>{{ t('admin.columns.decision') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="idRec in identities" :key="idRec._id">
            <td>{{ idRec.user?.fullName }} (@{{ idRec.user?.username }})</td>
            <td>{{ idRec.countryCode }} / {{ idRec.documentType }}</td>
            <td><span class="badge bg-primary-subtle text-primary">{{ t(`auth.statuses.${idRec.status || 'pending'}`) }}</span></td>
            <td class="small">{{ idRec.reviewNotes || idRec.disputeReason || '—' }}</td>
            <td class="d-flex gap-1">
              <button class="btn btn-sm btn-success" @click="reviewIdentity(idRec._id, 'approved')">{{ t('common.approve') }}</button>
              <button class="btn btn-sm btn-danger" @click="reviewIdentity(idRec._id, 'rejected')">{{ t('common.reject') }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 4. Reports Moderation -->
    <div v-else-if="section === 'reports'" class="veylo-card p-3 table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead>
          <tr>
            <th>{{ t('admin.columns.target') }}</th>
            <th>{{ t('admin.columns.reason') }}</th>
            <th>{{ t('admin.columns.status') }}</th>
            <th>{{ t('admin.columns.action') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in reports" :key="r._id">
            <td>{{ r.targetType }} ({{ r.targetId }})</td>
            <td>{{ r.reason }} — <span class="small veylo-text-muted">{{ r.details }}</span></td>
            <td><span class="badge bg-warning-subtle text-warning">{{ r.status }}</span></td>
            <td class="d-flex gap-1">
              <button class="btn btn-sm btn-danger" @click="resolveReport(r._id, 'remove_content')">{{ t('admin.removeContent') }}</button>
              <button class="btn btn-sm btn-secondary" @click="resolveReport(r._id, 'dismiss')">{{ t('common.dismiss') }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 5. Platform Settings & Feature Flags -->
    <div v-else-if="section === 'settings'" class="veylo-card p-4">
      <h5 class="fw-bold mb-3">{{ t('admin.featureFlagsTitle') }}</h5>
      <div v-for="(val, key) in flags" :key="key" class="form-check form-switch mb-2">
        <input :id="`flag_${key}`" :checked="val" type="checkbox" class="form-check-input" @change="toggleFlag(key, $event.target.checked)" />
        <label :for="`flag_${key}`" class="form-check-label">{{ flagLabel(key) }}</label>
      </div>
    </div>

    <!-- 6. Audit Logs -->
    <div v-else-if="section === 'audit-logs'" class="veylo-card p-3 table-responsive">
      <table class="table table-sm mb-0 small">
        <thead>
          <tr>
            <th>{{ t('admin.columns.time') }}</th>
            <th>{{ t('admin.columns.actor') }}</th>
            <th>{{ t('admin.columns.action') }}</th>
            <th>{{ t('admin.columns.target') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in auditLogs" :key="l._id">
            <td>{{ new Date(l.createdAt).toLocaleString(locale) }}</td>
            <td>{{ l.actor?.fullName }} ({{ l.actorRole }})</td>
            <td><code>{{ l.action }}</code></td>
            <td>{{ l.targetType }} #{{ l.targetId }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 7. Generic Content Management (posts, comments, groups, businesses, marketplace, subscriptions) -->
    <div v-else class="veylo-card p-3 table-responsive">
      <h6 class="fw-bold mb-3">{{ t('admin.managementHeading', { section: t(`admin.tabs.${section}`) }) }}</h6>
      <table class="table table-sm small mb-0">
        <thead>
          <tr>
            <th>{{ t('admin.columns.id') }}</th>
            <th>{{ t('admin.columns.summary') }}</th>
            <th>{{ t('admin.columns.created') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in contentRows" :key="row._id">
            <td><code>{{ String(row._id).slice(-8) }}</code></td>
            <td>{{ row.content || row.name || row.title || row.tier || t('admin.recordFallback') }}</td>
            <td>{{ new Date(row.createdAt).toLocaleDateString(locale) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const route = useRoute();
const store = useStore();
const { locale, t } = useI18n();
const section = computed(() => route.params.section || 'overview');

const adminTabIds = [
  'overview',
  'users',
  'identities',
  'posts',
  'comments',
  'reports',
  'groups',
  'businesses',
  'marketplace',
  'analytics',
  'subscriptions',
  'settings',
  'audit-logs',
];

const overview = ref(null);
const users = ref([]);
const identities = ref([]);
const reports = ref([]);
const flags = ref({});
const auditLogs = ref([]);
const contentRows = ref([]);

function kpiLabel(key) {
  const translated = t(`admin.kpis.${key}`);
  return translated === `admin.kpis.${key}` ? key.replace(/([A-Z])/g, ' $1') : translated;
}

function flagLabel(key) {
  const translated = t(`admin.flags.${key}`);
  return translated === `admin.flags.${key}` ? key : translated;
}

async function loadSection() {
  const s = section.value;
  if (s === 'overview' || s === 'analytics') {
    const { data } = await api.get('/admin/overview');
    overview.value = data.data;
  } else if (s === 'users') {
    const { data } = await api.get('/admin/users');
    users.value = data.data;
  } else if (s === 'identities') {
    const { data } = await api.get('/admin/identities');
    identities.value = data.data;
  } else if (s === 'reports') {
    const { data } = await api.get('/admin/reports');
    reports.value = data.data;
  } else if (s === 'settings') {
    const { data } = await api.get('/admin/settings/flags');
    flags.value = data.data;
  } else if (s === 'audit-logs') {
    const { data } = await api.get('/admin/audit-logs');
    auditLogs.value = data.data;
  } else {
    const { data } = await api.get(`/admin/content/${s}`);
    contentRows.value = data.data;
  }
}

async function updateUser(id, status) {
  await api.patch(`/admin/users/${id}`, { status });
  await loadSection();
  store.dispatch('ui/notify', { message: t('admin.userStatusUpdatedToast', { status }), variant: 'info' });
}

async function reviewIdentity(id, decision) {
  await api.patch(`/admin/identities/${id}/review`, {
    decision,
    notes: t('admin.manualAdminNote', { decision }),
  });
  await loadSection();
  store.dispatch('ui/notify', { message: t('admin.identityDecisionToast', { decision }), variant: 'success' });
}

async function resolveReport(id, action) {
  await api.patch(`/admin/reports/${id}`, { status: 'resolved', action });
  await loadSection();
  store.dispatch('ui/notify', { message: t('admin.reportResolvedToast'), variant: 'success' });
}

async function toggleFlag(flag, enabled) {
  const { data } = await api.patch('/admin/settings/flags', { flag, enabled });
  flags.value = data.data;
  store.dispatch('ui/notify', { message: t('admin.flagUpdatedToast', { flag }), variant: 'info' });
}

watch(section, loadSection);
onMounted(loadSection);
</script>
