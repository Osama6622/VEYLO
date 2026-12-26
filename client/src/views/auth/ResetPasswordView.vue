<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 460px">
      <div class="veylo-card p-4 p-md-5">
        <h4 class="fw-bold mb-2">Reset Password</h4>
        <div v-if="message" class="alert alert-success small">{{ message }}</div>
        <div v-if="error" class="alert alert-danger small">{{ error }}</div>
        <form @submit.prevent="submit">
          <div class="mb-3">
            <label class="form-label small fw-semibold">Reset Token</label>
            <input v-model="token" class="form-control" required />
          </div>
          <div class="mb-3">
            <label class="form-label small fw-semibold">New Password (min 8 chars)</label>
            <input v-model="newPassword" type="password" class="form-control" required minlength="8" />
          </div>
          <button class="btn veylo-btn-primary w-100" type="submit">Update Password</button>
        </form>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';

const route = useRoute();
const token = ref(String(route.query.token || ''));
const newPassword = ref('');
const message = ref('');
const error = ref('');

async function submit() {
  error.value = '';
  try {
    const { data } = await api.post('/auth/reset-password', { token: token.value, newPassword: newPassword.value });
    message.value = data.message;
  } catch (err) {
    error.value = err.response?.data?.error?.message || 'Reset failed';
  }
}
</script>
