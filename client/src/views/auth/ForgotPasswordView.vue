<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 460px">
      <div class="veylo-card p-4 p-md-5">
        <h4 class="fw-bold mb-2">{{ t('auth.forgotTitle') }}</h4>
        <p class="small veylo-text-muted mb-3">{{ t('auth.forgotSubtitle') }}</p>
        <div v-if="message" class="alert alert-success small">{{ message }}</div>
        <div v-if="devToken" class="alert alert-info small">
          {{ t('auth.devResetLink') }} <router-link :to="`/reset-password?token=${devToken}`">{{ t('auth.resetPasswordNow') }}</router-link>
        </div>
        <form @submit.prevent="submit">
          <input v-model="email" type="email" class="form-control mb-3" required placeholder="you@example.com" />
          <button class="btn veylo-btn-primary w-100" type="submit">{{ t('auth.sendResetLink') }}</button>
        </form>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const email = ref('');
const message = ref('');
const devToken = ref('');

async function submit() {
  const { data } = await api.post('/auth/forgot-password', { email: email.value });
  message.value = data.message;
  if (data.devResetToken) devToken.value = data.devResetToken;
}
</script>
