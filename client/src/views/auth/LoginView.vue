<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 460px">
      <div class="veylo-card p-4 p-md-5">
        <div class="text-center mb-4">
          <VeyloLogo :size="40" />
          <h4 class="fw-bold mt-3 mb-1">{{ t('auth.welcomeBack') }}</h4>
          <p class="small veylo-text-muted">{{ t('auth.signInSubtitle') }}</p>
        </div>

        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

        <form @submit.prevent="submit">
          <div class="mb-3">
            <label class="form-label small fw-semibold">{{ t('auth.emailOrUsername') }}</label>
            <input v-model="identifier" type="text" class="form-control" required placeholder="osama@veylo.app" />
          </div>
          <div class="mb-3">
            <label class="form-label small fw-semibold">{{ t('auth.password') }}</label>
            <input v-model="password" type="password" class="form-control" required placeholder="••••••••" />
          </div>
          <div v-if="needs2FA" class="mb-3">
            <label class="form-label small fw-semibold">{{ t('auth.twoFactorCode') }}</label>
            <input v-model="totpCode" type="text" class="form-control" :placeholder="t('auth.sixDigitCode')" />
          </div>
          <button type="submit" class="btn veylo-btn-primary w-100 py-2 mb-3" :disabled="loading">
            {{ loading ? t('auth.signingIn') : t('auth.signInBtn') }}
          </button>
        </form>

        <div class="d-flex justify-content-between small mb-3">
          <router-link to="/forgot-password">{{ t('auth.forgotPasswordLink') }}</router-link>
          <router-link to="/register">{{ t('auth.createAccountLink') }}</router-link>
        </div>

        <div class="p-3 rounded-3 small" style="background: var(--veylo-surface-2)">
          <div class="fw-semibold mb-1">{{ t('auth.demoAccountsTitle') }}</div>
          <div class="d-flex flex-wrap gap-2 mt-2">
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('osama@veylo.app')">{{ t('auth.demoCreator') }}</button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('tariq@veylo.app')">{{ t('auth.demoVerified') }}</button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('admin@veylo.app')">{{ t('auth.demoAdmin') }}</button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('unverified@veylo.app')">{{ t('auth.demoUnverified') }}</button>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import AppShell from '@/components/layout/AppShell.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const router = useRouter();
const { t } = useI18n();

const identifier = ref('');
const password = ref('');
const totpCode = ref('');
const needs2FA = ref(false);
const loading = ref(false);
const error = ref('');

function fillDemo(email) {
  identifier.value = email;
  password.value = 'VeyloDev2026!';
}

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    const res = await store.dispatch('auth/login', {
      identifier: identifier.value,
      password: password.value,
      ...(needs2FA.value ? { totpCode: totpCode.value } : {}),
    });
    if (res.requiresTwoFactor) {
      needs2FA.value = true;
      return;
    }
    router.push('/feed');
  } catch (err) {
    error.value =
      err.response?.data?.error?.message ||
      (err.response?.status === 500 || !err.response
        ? t('auth.apiUnreachableError')
        : t('auth.signInFailed'));
  } finally {
    loading.value = false;
  }
}
</script>
