<template>
  <AppShell>
    <div class="row g-4">
      <div class="col-md-3">
        <div class="veylo-card p-2">
          <nav class="d-flex flex-column gap-1">
            <router-link v-for="tab in tabs" :key="tab.id" :to="`/settings/${tab.id}`" class="btn btn-sm text-start" :class="section === tab.id ? 'veylo-btn-primary' : 'veylo-btn-ghost border-0'">
              <i :class="tab.icon" class="me-2"></i>{{ t(`settings.tabs.${tab.id}`) }}
            </router-link>
          </nav>
        </div>
      </div>

      <div class="col-md-9">
        <div class="veylo-card p-4">
          <!-- Account -->
          <div v-if="section === 'account'">
            <h4 class="fw-bold mb-3">{{ t('settings.accountTitle') }}</h4>
            <p class="small veylo-text-muted">
              {{ t('settings.accountEmail') }} <strong>{{ user?.email }}</strong> ·
              {{ t('settings.accountUsername') }} <strong>@{{ user?.username }}</strong> ·
              {{ t('settings.accountRole') }} <strong>{{ user?.role }}</strong>
            </p>
            <router-link to="/profile/edit" class="btn btn-sm veylo-btn-primary">{{ t('settings.editPublicProfile') }}</router-link>
          </div>

          <!-- Privacy -->
          <div v-else-if="section === 'privacy'">
            <h4 class="fw-bold mb-3">{{ t('settings.privacyTitle') }}</h4>
            <div class="form-check form-switch mb-2">
              <input id="pOnline" v-model="privacy.showOnlineStatus" type="checkbox" class="form-check-input" />
              <label for="pOnline" class="form-check-label">{{ t('settings.showOnlineStatus') }}</label>
            </div>
            <div class="form-check form-switch mb-2">
              <input id="pRead" v-model="privacy.showReadReceipts" type="checkbox" class="form-check-input" />
              <label for="pRead" class="form-check-label">{{ t('settings.showReadReceipts') }}</label>
            </div>
            <div class="form-check form-switch mb-3">
              <input id="pSafe" v-model="privacy.safeSearch" type="checkbox" class="form-check-input" />
              <label for="pSafe" class="form-check-label">{{ t('settings.enableSafeSearch') }}</label>
            </div>
            <button class="btn btn-sm veylo-btn-primary" @click="saveSettings({ privacy })">{{ t('settings.savePrivacy') }}</button>
          </div>

          <!-- Security & Active Sessions & 2FA -->
          <div v-else-if="section === 'security'">
            <h4 class="fw-bold mb-3">{{ t('settings.securityTitle') }}</h4>
            <div class="mb-4 p-3 rounded" style="background: var(--veylo-surface-2)">
              <div class="fw-semibold mb-1">{{ t('settings.twoFactorTitle') }}</div>
              <div class="small veylo-text-muted mb-2">{{ t('settings.statusLabel') }} <strong>{{ user?.twoFactorEnabled ? t('settings.enabled') : t('settings.disabled') }}</strong></div>
              <button v-if="!user?.twoFactorEnabled" class="btn btn-sm veylo-btn-primary" @click="setup2FA">{{ t('settings.setup2FA') }}</button>
              <button v-else class="btn btn-sm btn-outline-danger" @click="disable2FA">{{ t('settings.disable2FA') }}</button>
              <div v-if="totpSecret" class="mt-2 small">
                {{ t('settings.secretKey') }} <code>{{ totpSecret }}</code>
                <div class="d-flex gap-2 mt-2">
                  <input v-model="totpCode" class="form-control form-control-sm w-auto" :placeholder="t('auth.sixDigitCode')" />
                  <button class="btn btn-sm btn-success" @click="confirm2FA">{{ t('settings.verifyEnable') }}</button>
                </div>
              </div>
            </div>
            <div class="mb-4 p-3 rounded" style="background: var(--veylo-surface-2)">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="fw-semibold">{{ t('settings.phoneVerificationTitle') }}</span>
                <span
                  class="badge rounded-pill"
                  :class="user?.phoneVerified ? 'bg-success' : 'bg-secondary-subtle text-secondary'"
                >
                  {{ user?.phoneVerified ? t('settings.phoneVerifiedBadge') : t('settings.phoneNotVerifiedBadge') }}
                </span>
              </div>
              <div class="d-flex flex-wrap gap-2 mb-2">
                <input
                  v-model="phoneInput"
                  type="tel"
                  class="form-control form-control-sm"
                  style="max-width: 240px"
                  :placeholder="t('settings.phoneNumberPlaceholder')"
                />
                <button type="button" class="btn btn-sm veylo-btn-primary" @click="requestPhoneOtp">
                  {{ t('settings.sendOtpBtn') }}
                </button>
              </div>
              <div v-if="otpSent" class="mt-2">
                <div v-if="devOtpCode" class="small text-primary mb-2">
                  {{ t('settings.devOtpNote') }} <code>{{ devOtpCode }}</code>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  <input
                    v-model="otpCodeInput"
                    type="text"
                    maxlength="6"
                    class="form-control form-control-sm"
                    style="max-width: 160px"
                    :placeholder="t('settings.otpCodePlaceholder')"
                  />
                  <button type="button" class="btn btn-sm btn-success" @click="verifyPhoneOtp">
                    {{ t('settings.verifyPhoneBtn') }}
                  </button>
                </div>
              </div>
            </div>

            <h6 class="fw-bold">{{ t('settings.activeSessionsTitle') }}</h6>
            <div v-for="s in sessions" :key="s._id" class="d-flex justify-content-between align-items-center py-2 border-bottom small">
              <div>
                <div class="fw-semibold">{{ s.deviceLabel }}</div>
                <div class="veylo-text-muted">IP: {{ s.ipAddress }} · {{ t('settings.lastActive') }} {{ new Date(s.lastUsedAt).toLocaleString(locale) }}</div>
              </div>
              <button class="btn btn-sm btn-outline-danger" @click="revokeSession(s._id)">{{ t('settings.revoke') }}</button>
            </div>
          </div>

          <!-- Identity -->
          <div v-else-if="section === 'identity'">
            <h4 class="fw-bold mb-3">{{ t('settings.identityTitle') }}</h4>
            <p class="small">{{ t('settings.verificationStatus') }} <strong>{{ t(`auth.statuses.${user?.verificationStatus || 'not_started'}`) }}</strong></p>
            <router-link to="/verify-identity" class="btn btn-sm veylo-btn-primary">{{ t('settings.openIdentityCenter') }}</router-link>
          </div>

          <!-- Notifications -->
          <div v-else-if="section === 'notifications'">
            <h4 class="fw-bold mb-3">{{ t('settings.notificationsTitle') }}</h4>
            <div class="form-check form-switch mb-2"><input v-model="notifPrefs.likes" type="checkbox" class="form-check-input" /><label class="form-check-label">{{ t('settings.likesReactions') }}</label></div>
            <div class="form-check form-switch mb-2"><input v-model="notifPrefs.comments" type="checkbox" class="form-check-input" /><label class="form-check-label">{{ t('settings.commentsReplies') }}</label></div>
            <div class="form-check form-switch mb-2"><input v-model="notifPrefs.messages" type="checkbox" class="form-check-input" /><label class="form-check-label">{{ t('settings.directMessages') }}</label></div>
            <div class="form-check form-switch mb-3"><input v-model="notifPrefs.emailEnabled" type="checkbox" class="form-check-input" /><label class="form-check-label">{{ t('settings.emailDigest') }}</label></div>
            <div class="form-check form-switch mb-3"><input v-model="notifPrefs.pushEnabled" type="checkbox" class="form-check-input" /><label class="form-check-label">{{ t('settings.pushEnabledSwitch') }}</label></div>
            <button class="btn btn-sm veylo-btn-primary mb-4" @click="saveSettings({ notifications: notifPrefs })">{{ t('settings.savePreferences') }}</button>

            <div class="p-3 rounded" style="background: var(--veylo-surface-2)">
              <h6 class="fw-bold mb-1">{{ t('settings.browserPushTitle') }}</h6>
              <p class="small veylo-text-muted mb-3">{{ t('settings.browserPushDesc') }}</p>
              <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-sm veylo-btn-primary" @click="enableBrowserPush">
                  <i class="bi bi-bell-fill me-1"></i>{{ t('settings.enableBrowserPushBtn') }}
                </button>
                <button type="button" class="btn btn-sm veylo-btn-ghost" @click="sendTestPush">
                  {{ t('settings.sendTestPushBtn') }}
                </button>
              </div>
            </div>
          </div>

          <!-- Appearance -->
          <div v-else-if="section === 'appearance'">
            <h4 class="fw-bold mb-3">{{ t('settings.appearanceTitle') }}</h4>
            <div class="d-flex gap-3">
              <button class="btn veylo-btn-ghost px-4" @click="setTheme('light')"><i class="bi bi-sun me-1"></i> {{ t('settings.crispLight') }}</button>
              <button class="btn veylo-btn-ghost px-4" @click="setTheme('dark')"><i class="bi bi-moon-stars me-1"></i> {{ t('settings.deepCharcoalDark') }}</button>
            </div>
          </div>

          <!-- Language -->
          <div v-else-if="section === 'language'">
            <h4 class="fw-bold mb-3">{{ t('settings.languageTitle') }}</h4>
            <p class="small veylo-text-muted">{{ t('settings.languageSubtitle') }}</p>
            <div class="d-flex gap-3">
              <button class="btn veylo-btn-ghost px-4" @click="chooseLanguage('en')">{{ t('settings.englishLtr') }}</button>
              <button class="btn veylo-btn-ghost px-4" @click="chooseLanguage('ar')">{{ t('settings.arabicRtl') }}</button>
            </div>
          </div>

          <!-- Data & Privacy (GDPR / PDPL) -->
          <div v-else-if="section === 'data'">
            <h4 class="fw-bold mb-3">{{ t('settings.dataTitle') }}</h4>
            <p class="small veylo-text-muted">{{ t('settings.dataSubtitle') }}</p>
            <div class="d-flex flex-wrap gap-3">
              <button class="btn veylo-btn-primary" @click="exportData"><i class="bi bi-download me-1"></i> {{ t('settings.exportDataBtn') }}</button>
              <button class="btn btn-outline-danger rounded-pill" @click="deleteAccount"><i class="bi bi-trash me-1"></i> {{ t('settings.deleteAccountBtn') }}</button>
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
import { useI18n } from '@/composables/useI18n';

const route = useRoute();
const router = useRouter();
const store = useStore();
const { locale, t, setLanguage } = useI18n();

const section = computed(() => route.params.section || 'account');
const user = computed(() => store.state.auth.user);

const tabs = [
  { id: 'account', icon: 'bi bi-person' },
  { id: 'privacy', icon: 'bi bi-lock' },
  { id: 'security', icon: 'bi bi-shield-lock' },
  { id: 'identity', icon: 'bi bi-patch-check' },
  { id: 'notifications', icon: 'bi bi-bell' },
  { id: 'appearance', icon: 'bi bi-palette' },
  { id: 'language', icon: 'bi bi-translate' },
  { id: 'data', icon: 'bi bi-database-down' },
];

const privacy = reactive({ showOnlineStatus: true, showReadReceipts: true, safeSearch: true });
const notifPrefs = reactive({ likes: true, comments: true, messages: true, emailEnabled: true, pushEnabled: true });
const sessions = ref([]);
const totpSecret = ref('');
const totpCode = ref('');
const phoneInput = ref('');
const otpSent = ref(false);
const otpCodeInput = ref('');
const devOtpCode = ref('');

onMounted(async () => {
  const s = store.state.auth.settings;
  if (s?.privacy) Object.assign(privacy, s.privacy);
  if (s?.notifications) Object.assign(notifPrefs, s.notifications);
  if (user.value?.phoneNumber) phoneInput.value = user.value.phoneNumber;
  try {
    const { data } = await api.get('/auth/sessions');
    sessions.value = data.data || [];
  } catch {
    // ignore
  }
});

async function saveSettings(payload) {
  await store.dispatch('auth/updateSettings', payload);
  store.dispatch('ui/notify', { message: t('settings.savedToast'), variant: 'success' });
}

function setTheme(themeName) {
  store.dispatch('ui/setTheme', themeName);
  saveSettings({ theme: themeName });
}

async function chooseLanguage(l) {
  await setLanguage(l);
  store.dispatch('ui/notify', { message: t('settings.savedToast'), variant: 'success' });
}

async function setup2FA() {
  const { data } = await api.post('/auth/2fa/setup');
  totpSecret.value = data.data.base32;
}

async function confirm2FA() {
  await api.post('/auth/2fa/enable', { code: totpCode.value });
  totpSecret.value = '';
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: t('settings.twoFactorEnabledToast'), variant: 'success' });
}

async function disable2FA() {
  await api.post('/auth/2fa/disable');
  await store.dispatch('auth/fetchMe');
}

async function revokeSession(id) {
  await api.delete(`/auth/sessions/${id}`);
  sessions.value = sessions.value.filter((s) => s._id !== id);
}

async function requestPhoneOtp() {
  if (!phoneInput.value.trim()) return;
  try {
    const { data } = await api.post('/auth/phone/request-otp', {
      phoneNumber: phoneInput.value.trim(),
    });
    otpSent.value = true;
    devOtpCode.value = data.data?.devOtp || '';
    store.dispatch('ui/notify', { message: t('settings.otpSentToast'), variant: 'info' });
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Failed to send code',
      variant: 'danger',
    });
  }
}

async function verifyPhoneOtp() {
  if (!otpCodeInput.value.trim()) return;
  try {
    await api.post('/auth/phone/verify-otp', { code: otpCodeInput.value.trim() });
    otpSent.value = false;
    otpCodeInput.value = '';
    devOtpCode.value = '';
    await store.dispatch('auth/fetchMe');
    store.dispatch('ui/notify', { message: t('settings.phoneVerifiedToast'), variant: 'success' });
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Invalid code',
      variant: 'danger',
    });
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function enableBrowserPush() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    store.dispatch('ui/notify', { message: t('settings.pushUnsupportedToast'), variant: 'warning' });
    return;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const { data } = await api.get('/notifications/push/vapid-key');
    const key = data?.data?.publicKey;
    if (!key) {
      store.dispatch('ui/notify', { message: t('settings.pushSubscribedToast'), variant: 'info' });
      return;
    }
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
    const json = sub.toJSON();
    await api.post('/notifications/push/subscribe', {
      endpoint: json.endpoint,
      keys: json.keys,
    });
    store.dispatch('ui/notify', { message: t('settings.pushSubscribedToast'), variant: 'success' });
  } catch {
    store.dispatch('ui/notify', { message: t('settings.pushUnsupportedToast'), variant: 'warning' });
  }
}

async function sendTestPush() {
  await api.post('/notifications/push/test');
  store.dispatch('ui/notify', { message: t('settings.testPushSentToast'), variant: 'success' });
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
  if (!window.confirm(t('settings.deleteConfirm'))) return;
  await api.delete('/privacy/account');
  await store.dispatch('auth/logout');
  router.push('/');
}
</script>
