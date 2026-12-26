<template>
  <AppShell>
    <div class="row g-4">
      <div class="col-md-3">
        <div class="veylo-card p-2">
          <nav class="d-flex flex-column gap-1">
            <router-link v-for="t in tabs" :key="t.id" :to="`/settings/${t.id}`" class="btn btn-sm text-start" :class="section === t.id ? 'veylo-btn-primary' : 'veylo-btn-ghost border-0'">
              <i :class="t.icon" class="me-2"></i>{{ t.label }}
            </router-link>
          </nav>
        </div>
      </div>

      <div class="col-md-9">
        <div class="veylo-card p-4">
          <!-- Account -->
          <div v-if="section === 'account'">
            <h4 class="fw-bold mb-3">Account Settings</h4>
            <p class="small veylo-text-muted">Email: <strong>{{ user?.email }}</strong> · Username: <strong>@{{ user?.username }}</strong> · Role: <strong>{{ user?.role }}</strong></p>
            <router-link to="/profile/edit" class="btn btn-sm veylo-btn-primary">Edit Public Profile</router-link>
          </div>

          <!-- Privacy -->
          <div v-else-if="section === 'privacy'">
            <h4 class="fw-bold mb-3">Privacy Settings</h4>
            <div class="form-check form-switch mb-2">
              <input id="pOnline" v-model="privacy.showOnlineStatus" type="checkbox" class="form-check-input" />
              <label for="pOnline" class="form-check-label">Show online status & last seen</label>
            </div>
            <div class="form-check form-switch mb-2">
              <input id="pRead" v-model="privacy.showReadReceipts" type="checkbox" class="form-check-input" />
              <label for="pRead" class="form-check-label">Send message read receipts</label>
            </div>
            <div class="form-check form-switch mb-3">
              <input id="pSafe" v-model="privacy.safeSearch" type="checkbox" class="form-check-input" />
              <label for="pSafe" class="form-check-label">Enable Safe Search</label>
            </div>
            <button class="btn btn-sm veylo-btn-primary" @click="saveSettings({ privacy })">Save Privacy</button>
          </div>

          <!-- Security & Active Sessions & 2FA -->
          <div v-else-if="section === 'security'">
            <h4 class="fw-bold mb-3">Security & Active Devices</h4>
            <div class="mb-4 p-3 rounded" style="background: var(--veylo-surface-2)">
              <div class="fw-semibold mb-1">Two-Factor Authentication (TOTP)</div>
              <div class="small veylo-text-muted mb-2">Status: <strong>{{ user?.twoFactorEnabled ? 'Enabled' : 'Disabled' }}</strong></div>
              <button v-if="!user?.twoFactorEnabled" class="btn btn-sm veylo-btn-primary" @click="setup2FA">Setup 2FA</button>
              <button v-else class="btn btn-sm btn-outline-danger" @click="disable2FA">Disable 2FA</button>
              <div v-if="totpSecret" class="mt-2 small">
                Secret key: <code>{{ totpSecret }}</code>
                <div class="d-flex gap-2 mt-2">
                  <input v-model="totpCode" class="form-control form-control-sm w-auto" placeholder="6-digit code" />
                  <button class="btn btn-sm btn-success" @click="confirm2FA">Verify & Enable</button>
                </div>
              </div>
            </div>
            <h6 class="fw-bold">Active Sessions</h6>
            <div v-for="s in sessions" :key="s._id" class="d-flex justify-content-between align-items-center py-2 border-bottom small">
              <div>
                <div class="fw-semibold">{{ s.deviceLabel }}</div>
                <div class="veylo-text-muted">IP: {{ s.ipAddress }} · Last active {{ new Date(s.lastUsedAt).toLocaleString() }}</div>
              </div>
              <button class="btn btn-sm btn-outline-danger" @click="revokeSession(s._id)">Revoke</button>
            </div>
          </div>

          <!-- Identity -->
          <div v-else-if="section === 'identity'">
            <h4 class="fw-bold mb-3">VEYLO Human ID Settings</h4>
            <p class="small">Verification Status: <strong class="text-uppercase">{{ user?.verificationStatus }}</strong></p>
            <router-link to="/verify-identity" class="btn btn-sm veylo-btn-primary">Open Identity Verification Center</router-link>
          </div>

          <!-- Notifications -->
          <div v-else-if="section === 'notifications'">
            <h4 class="fw-bold mb-3">Notification Preferences</h4>
            <div class="form-check form-switch mb-2"><input v-model="notifPrefs.likes" type="checkbox" class="form-check-input" /><label class="form-check-label">Likes & Reactions</label></div>
            <div class="form-check form-switch mb-2"><input v-model="notifPrefs.comments" type="checkbox" class="form-check-input" /><label class="form-check-label">Comments & Replies</label></div>
            <div class="form-check form-switch mb-2"><input v-model="notifPrefs.messages" type="checkbox" class="form-check-input" /><label class="form-check-label">Direct Messages</label></div>
            <div class="form-check form-switch mb-3"><input v-model="notifPrefs.emailEnabled" type="checkbox" class="form-check-input" /><label class="form-check-label">Email Digest Notifications</label></div>
            <button class="btn btn-sm veylo-btn-primary" @click="saveSettings({ notifications: notifPrefs })">Save Preferences</button>
          </div>

          <!-- Appearance -->
          <div v-else-if="section === 'appearance'">
            <h4 class="fw-bold mb-3">Appearance</h4>
            <div class="d-flex gap-3">
              <button class="btn veylo-btn-ghost px-4" @click="setTheme('light')"><i class="bi bi-sun me-1"></i> Crisp Light</button>
              <button class="btn veylo-btn-ghost px-4" @click="setTheme('dark')"><i class="bi bi-moon-stars me-1"></i> Deep Charcoal Dark</button>
            </div>
          </div>

          <!-- Language -->
          <div v-else-if="section === 'language'">
            <h4 class="fw-bold mb-3">Universal Language</h4>
            <p class="small veylo-text-muted">Choose your interface language (automatically switches LTR / RTL layout).</p>
            <div class="d-flex gap-3">
              <button class="btn veylo-btn-ghost px-4" @click="setLang('en')">English (LTR)</button>
              <button class="btn veylo-btn-ghost px-4" @click="setLang('ar')">العربية (RTL)</button>
            </div>
          </div>

          <!-- Data & Privacy (GDPR / PDPL) -->
          <div v-else-if="section === 'data'">
            <h4 class="fw-bold mb-3">Data & Privacy Management (GDPR / PDPL)</h4>
            <p class="small veylo-text-muted">Download a complete JSON archive of your VEYLO profile, posts, comments, and settings, or permanently delete your account.</p>
            <div class="d-flex flex-wrap gap-3">
              <button class="btn veylo-btn-primary" @click="exportData"><i class="bi bi-download me-1"></i> Export My Data (JSON)</button>
              <button class="btn btn-outline-danger rounded-pill" @click="deleteAccount"><i class="bi bi-trash me-1"></i> Delete Account</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';

const route = useRoute();
const router = useRouter();
const store = useStore();

const section = computed(() => route.params.section || 'account');
const user = computed(() => store.state.auth.user);

const tabs = [
  { id: 'account', label: 'Account', icon: 'bi bi-person' },
  { id: 'privacy', label: 'Privacy', icon: 'bi bi-lock' },
  { id: 'security', label: 'Security & 2FA', icon: 'bi bi-shield-lock' },
  { id: 'identity', label: 'Human ID', icon: 'bi bi-patch-check' },
  { id: 'notifications', label: 'Notifications', icon: 'bi bi-bell' },
  { id: 'appearance', label: 'Appearance', icon: 'bi bi-palette' },
  { id: 'language', label: 'Language (EN/AR)', icon: 'bi bi-translate' },
  { id: 'data', label: 'Data & GDPR', icon: 'bi bi-database-down' },
];

const privacy = reactive({ showOnlineStatus: true, showReadReceipts: true, safeSearch: true });
const notifPrefs = reactive({ likes: true, comments: true, messages: true, emailEnabled: true });
const sessions = ref([]);
const totpSecret = ref('');
const totpCode = ref('');

onMounted(async () => {
  const s = store.state.auth.settings;
  if (s?.privacy) Object.assign(privacy, s.privacy);
  if (s?.notifications) Object.assign(notifPrefs, s.notifications);
  try {
    const { data } = await api.get('/auth/sessions');
    sessions.value = data.data || [];
  } catch {
    // ignore
  }
});

async function saveSettings(payload) {
  await store.dispatch('auth/updateSettings', payload);
  store.dispatch('ui/notify', { message: 'Settings saved!', variant: 'success' });
}

function setTheme(t) {
  store.dispatch('ui/setTheme', t);
  saveSettings({ theme: t });
}

function setLang(l) {
  store.dispatch('ui/setLanguage', l);
  saveSettings({ language: l });
}

async function setup2FA() {
  const { data } = await api.post('/auth/2fa/setup');
  totpSecret.value = data.data.base32;
}

async function confirm2FA() {
  await api.post('/auth/2fa/enable', { code: totpCode.value });
  totpSecret.value = '';
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: '2FA enabled!', variant: 'success' });
}

async function disable2FA() {
  await api.post('/auth/2fa/disable');
  await store.dispatch('auth/fetchMe');
}

async function revokeSession(id) {
  await api.delete(`/auth/sessions/${id}`);
  sessions.value = sessions.value.filter((s) => s._id !== id);
}

async function exportData() {
  const { data } = await api.get('/privacy/export');
  const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `veylo-data-export-${Date.now()}.json`;
  a.click();
}

async function deleteAccount() {
  if (!window.confirm('Are you sure you want to permanently delete your VEYLO account?')) return;
  await api.delete('/privacy/account');
  await store.dispatch('auth/logout');
  router.push('/');
}
</script>
