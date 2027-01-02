<template>
  <div
    v-if="visible"
    class="veylo-pwa-banner position-fixed start-50 translate-middle-x px-3 w-100"
    style="max-width: 460px; z-index: 1055"
    role="region"
    :aria-label="t('pwa.installTitle')"
  >
    <div class="veylo-card shadow-lg p-3 d-flex align-items-center gap-3 border border-primary-subtle">
      <div
        class="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0 text-white"
        style="width: 40px; height: 40px; background: var(--veylo-gradient)"
      >
        <i class="bi bi-phone-fill fs-5"></i>
      </div>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-bold small">{{ t('pwa.installTitle') }}</div>
        <div class="small veylo-text-muted">
          {{ isIosHint ? t('pwa.iosHint') : t('pwa.installDesc') }}
        </div>
      </div>
      <div class="d-flex align-items-center gap-1 flex-shrink-0">
        <button
          v-if="deferredPrompt"
          type="button"
          class="btn btn-sm veylo-btn-primary px-3 text-nowrap"
          @click="installApp"
        >
          {{ t('pwa.installBtn') }}
        </button>
        <button
          type="button"
          class="btn btn-sm veylo-btn-ghost px-2"
          :aria-label="t('pwa.dismiss')"
          :title="t('pwa.dismiss')"
          @click="dismiss"
        >
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useI18n } from '@/composables/useI18n';

const DISMISS_KEY = 'veylo_pwa_dismissed';
const { t } = useI18n();

const deferredPrompt = ref(null);
const isDismissed = ref(false);
const isIosHint = ref(false);

const visible = computed(() => !isDismissed.value && (Boolean(deferredPrompt.value) || isIosHint.value));

function isStandalone() {
  if (typeof window === 'undefined') return true;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator?.standalone === true
  );
}

function onBeforeInstallPrompt(e) {
  e.preventDefault();
  deferredPrompt.value = e;
}

function onAppInstalled() {
  deferredPrompt.value = null;
  isIosHint.value = false;
  dismiss();
}

async function installApp() {
  if (!deferredPrompt.value) return;
  try {
    deferredPrompt.value.prompt();
    await deferredPrompt.value.userChoice;
  } finally {
    deferredPrompt.value = null;
    dismiss();
  }
}

function dismiss() {
  isDismissed.value = true;
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

onMounted(() => {
  if (typeof window === 'undefined' || isStandalone()) {
    isDismissed.value = true;
    return;
  }
  try {
    if (localStorage.getItem(DISMISS_KEY) === '1') {
      isDismissed.value = true;
      return;
    }
  } catch {
    // ignore
  }

  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.addEventListener('appinstalled', onAppInstalled);

  const ua = window.navigator?.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS/.test(ua);
  if (isIos && isSafari) {
    isIosHint.value = true;
  }
});

onUnmounted(() => {
  if (typeof window === 'undefined') return;
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.removeEventListener('appinstalled', onAppInstalled);
});
</script>

<style scoped>
.veylo-pwa-banner {
  bottom: 16px;
}
@media (max-width: 991.98px) {
  .veylo-pwa-banner {
    bottom: 74px;
  }
}
</style>
