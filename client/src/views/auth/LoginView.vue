<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 460px">
      <div class="veylo-card p-4 p-md-5">
        <div class="text-center mb-4">
          <VeyloLogo :size="40" />
          <h4 class="fw-bold mt-3 mb-1">Welcome back</h4>
          <p class="small veylo-text-muted">Sign in to your VEYLO account</p>
        </div>

        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

        <form @submit.prevent="submit">
          <div class="mb-3">
            <label class="form-label small fw-semibold">Email or Username</label>
            <input v-model="identifier" type="text" class="form-control" required placeholder="layla@veylo.app" />
          </div>
          <div class="mb-3">
            <label class="form-label small fw-semibold">Password</label>
            <input v-model="password" type="password" class="form-control" required placeholder="••••••••" />
          </div>
          <div v-if="needs2FA" class="mb-3">
            <label class="form-label small fw-semibold">2FA Authenticator Code</label>
            <input v-model="totpCode" type="text" class="form-control" placeholder="6-digit code" />
          </div>
          <button type="submit" class="btn veylo-btn-primary w-100 py-2 mb-3" :disabled="loading">
            {{ loading ? 'Signing in...' : 'Sign In' }}
          </button>
        </form>

        <div class="d-flex justify-content-between small mb-3">
          <router-link to="/forgot-password">Forgot password?</router-link>
          <router-link to="/register">Create account</router-link>
        </div>

        <div class="p-3 rounded-3 small" style="background: var(--veylo-surface-2)">
          <div class="fw-semibold mb-1">Local Development Demo Accounts</div>
          <div class="d-flex flex-wrap gap-2 mt-2">
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('layla@veylo.app')">Creator</button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('tariq@veylo.app')">Verified User</button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('admin@veylo.app')">Admin</button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="fillDemo('unverified@veylo.app')">Unverified</button>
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

const store = useStore();
const router = useRouter();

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
        ? 'Cannot reach VEYLO API server. Make sure `npm run dev:server` is running on port 5050.'
        : 'Sign in failed');
  } finally {
    loading.value = false;
  }
}
</script>
