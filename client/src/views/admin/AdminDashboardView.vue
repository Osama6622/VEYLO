<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <span class="badge bg-primary rounded-pill mb-1">Enterprise Admin Console</span>
        <h3 class="fw-bold mb-0">VEYLO Trust, Moderation & Operations</h3>
      </div>
    </div>

    <!-- All 13 Admin Sections Navigation -->
    <div class="veylo-pill-nav mb-4">
      <router-link
        v-for="tab in adminTabs"
        :key="tab.id"
        :to="tab.id === 'overview' ? '/admin' : `/admin/${tab.id}`"
        class="veylo-pill text-decoration-none"
        :class="{ active: section === tab.id }"
      >
        {{ tab.label }}
      </router-link>
    </div>

    <!-- 1. Overview & Analytics -->
    <div v-if="section === 'overview' || section === 'analytics'">
      <div v-if="overview" class="row g-3 mb-4">
        <div v-for="(val, key) in overview.kpis" :key="key" class="col-6 col-md-4 col-xl-3">
          <div class="veylo-card p-3">
            <div class="small veylo-text-muted text-capitalize">{{ key.replace(/([A-Z])/g, ' $1') }}</div>
            <div class="fs-3 fw-bold">{{ val }}</div>
          </div>
        </div>
      </div>
      <div v-if="overview?.health" class="veylo-card p-3 small">
        <strong>Service Health:</strong> DB = <code>{{ overview.health.database.status }}</code> · Redis = <code>{{ overview.health.redis.status }}</code> · Uptime = <code>{{ overview.health.uptimeSeconds }}s</code>
      </div>
    </div>

    <!-- 2. User Management -->
    <div v-else-if="section === 'users'" class="veylo-card p-3 table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th>User</th><th>Role</th><th>Human ID</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          <tr v-for="u in users" :key="u._id">
            <td><strong>{{ u.fullName }}</strong> <div class="small veylo-text-muted">@{{ u.username }} · {{ u.email }}</div></td>
            <td><span class="badge bg-secondary-subtle text-secondary">{{ u.role }}</span></td>
            <td>{{ u.verificationStatus }}</td>
            <td>{{ u.status }}</td>
            <td class="d-flex gap-1">
              <button class="btn btn-sm btn-outline-warning" @click="updateUser(u._id, 'suspended')">Suspend</button>
              <button class="btn btn-sm btn-outline-success" @click="updateUser(u._id, 'active')">Restore</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 3. Identity Verification Management -->
    <div v-else-if="section === 'identities'" class="veylo-card p-3 table-responsive">
      <p class="small veylo-text-muted">Privacy Notice: Raw identity documents and cryptographic hashes are never exposed to administrators.</p>
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th>User</th><th>Country / Doc</th><th>Status</th><th>Notes</th><th>Decision</th></tr></thead>
        <tbody>
          <tr v-for="idRec in identities" :key="idRec._id">
            <td>{{ idRec.user?.fullName }} (@{{ idRec.user?.username }})</td>
            <td>{{ idRec.countryCode }} / {{ idRec.documentType }}</td>
            <td><span class="badge bg-primary-subtle text-primary">{{ idRec.status }}</span></td>
            <td class="small">{{ idRec.reviewNotes || idRec.disputeReason || '—' }}</td>
            <td class="d-flex gap-1">
              <button class="btn btn-sm btn-success" @click="reviewIdentity(idRec._id, 'approved')">Approve</button>
              <button class="btn btn-sm btn-danger" @click="reviewIdentity(idRec._id, 'rejected')">Reject</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 4. Reports Moderation -->
    <div v-else-if="section === 'reports'" class="veylo-card p-3 table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead><tr><th>Target</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          <tr v-for="r in reports" :key="r._id">
            <td>{{ r.targetType }} ({{ r.targetId }})</td>
            <td>{{ r.reason }} — <span class="small veylo-text-muted">{{ r.details }}</span></td>
            <td><span class="badge bg-warning-subtle text-warning">{{ r.status }}</span></td>
            <td class="d-flex gap-1">
              <button class="btn btn-sm btn-danger" @click="resolveReport(r._id, 'remove_content')">Remove Content</button>
              <button class="btn btn-sm btn-secondary" @click="resolveReport(r._id, 'dismiss')">Dismiss</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 5. Platform Settings & Feature Flags -->
    <div v-else-if="section === 'settings'" class="veylo-card p-4">
      <h5 class="fw-bold mb-3">Platform Feature Flags</h5>
      <div v-for="(val, key) in flags" :key="key" class="form-check form-switch mb-2">
        <input :id="`flag_${key}`" :checked="val" type="checkbox" class="form-check-input" @change="toggleFlag(key, $event.target.checked)" />
        <label :for="`flag_${key}`" class="form-check-label text-capitalize">{{ key }}</label>
      </div>
    </div>

    <!-- 6. Audit Logs -->
    <div v-else-if="section === 'audit-logs'" class="veylo-card p-3 table-responsive">
      <table class="table table-sm mb-0 small">
        <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead>
        <tbody>
          <tr v-for="l in auditLogs" :key="l._id">
            <td>{{ new Date(l.createdAt).toLocaleString() }}</td>
            <td>{{ l.actor?.fullName }} ({{ l.actorRole }})</td>
            <td><code>{{ l.action }}</code></td>
            <td>{{ l.targetType }} #{{ l.targetId }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 7. Generic Content Management (posts, comments, groups, businesses, marketplace, subscriptions) -->
    <div v-else class="veylo-card p-3 table-responsive">
      <h6 class="fw-bold text-capitalize mb-3">{{ section }} Management</h6>
      <table class="table table-sm small mb-0">
        <thead><tr><th>ID</th><th>Summary</th><th>Created</th></tr></thead>
        <tbody>
          <tr v-for="row in contentRows" :key="row._id">
            <td><code>{{ String(row._id).slice(-8) }}</code></td>
            <td>{{ row.content || row.name || row.title || row.tier || 'Record' }}</td>
            <td>{{ new Date(row.createdAt).toLocaleDateString() }}</td>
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

const route = useRoute();
const store = useStore();
const section = computed(() => route.params.section || 'overview');

const adminTabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'identities', label: 'Identity Verification' },
  { id: 'posts', label: 'Posts' },
  { id: 'comments', label: 'Comments' },
  { id: 'reports', label: 'Reports' },
  { id: 'groups', label: 'Groups' },
  { id: 'businesses', label: 'Businesses' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'settings', label: 'Platform Settings' },
  { id: 'audit-logs', label: 'Audit Logs' },
];

const overview = ref(null);
const users = ref([]);
const identities = ref([]);
const reports = ref([]);
const flags = ref({});
const auditLogs = ref([]);
const contentRows = ref([]);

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
  store.dispatch('ui/notify', { message: `User status updated to ${status}`, variant: 'info' });
}

async function reviewIdentity(id, decision) {
  await api.patch(`/admin/identities/${id}/review`, { decision, notes: `Manual admin decision: ${decision}` });
  await loadSection();
  store.dispatch('ui/notify', { message: `Identity ${decision}`, variant: 'success' });
}

async function resolveReport(id, action) {
  await api.patch(`/admin/reports/${id}`, { status: 'resolved', action });
  await loadSection();
  store.dispatch('ui/notify', { message: 'Report resolved & logged', variant: 'success' });
}

async function toggleFlag(flag, enabled) {
  const { data } = await api.patch('/admin/settings/flags', { flag, enabled });
  flags.value = data.data;
  store.dispatch('ui/notify', { message: `Feature flag '${flag}' updated`, variant: 'info' });
}

watch(section, loadSection);
onMounted(loadSection);
</script>
