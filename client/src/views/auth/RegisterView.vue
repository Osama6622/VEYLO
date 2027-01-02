<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 540px">
      <div class="veylo-card p-4 p-md-5">
        <div class="text-center mb-4">
          <VeyloLogo :size="38" />
          <h4 class="fw-bold mt-3 mb-1">{{ t('auth.joinTitle') }}</h4>
          <p class="small veylo-text-muted">{{ t('auth.joinSubtitle') }}</p>
        </div>

        <div v-if="inviter" class="p-3 rounded-3 mb-3 border border-primary-subtle d-flex align-items-center gap-3" style="background: var(--veylo-surface-2)">
          <img
            :src="inviter.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${inviter.username}`"
            class="veylo-avatar flex-shrink-0"
            style="width: 44px; height: 44px"
            :alt="inviter.fullName"
          />
          <div class="min-w-0">
            <div class="small fw-bold d-flex align-items-center flex-wrap gap-1">
              <span>{{ t('invite.invitedByTitle', { name: inviter.fullName }) }}</span>
              <HumanIdBadge :verified="inviter.isVerifiedHuman" compact />
            </div>
            <div class="small veylo-text-muted">{{ t('invite.invitedBySubtitle', { username: inviter.username }) }}</div>
          </div>
        </div>
        <div v-else-if="inviteNotFound" class="alert alert-warning py-2 small">
          {{ t('invite.invalidInvite') }}
        </div>

        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

        <form @submit.prevent="submit">
          <div class="row g-3">
            <div class="col-md-6">
              <label for="regFullName" class="form-label small fw-semibold">{{ t('auth.fullName') }}</label>
              <input id="regFullName" v-model="form.fullName" class="form-control" required :placeholder="t('auth.fullNamePlaceholder')" />
            </div>
            <div class="col-md-6">
              <label for="regUsername" class="form-label small fw-semibold">{{ t('auth.username') }}</label>
              <input id="regUsername" v-model="form.username" class="form-control" required placeholder="layla_h" />
            </div>
            <div class="col-md-6">
              <label for="regEmail" class="form-label small fw-semibold">{{ t('auth.email') }}</label>
              <input id="regEmail" v-model="form.email" type="email" class="form-control" required placeholder="you@example.com" />
            </div>
            <div class="col-md-6">
              <label for="regPhone" class="form-label small fw-semibold">{{ t('auth.phone') }}</label>
              <input id="regPhone" v-model="form.phoneNumber" type="tel" class="form-control" placeholder="+966 5X XXX XXXX" />
            </div>
            <div class="col-md-6">
              <label for="regCountry" class="form-label small fw-semibold">{{ t('auth.country') }}</label>
              <select id="regCountry" v-model="form.countryCode" class="form-select">
                <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">
                  {{ lang === 'ar' ? c.nameAr : c.name }}
                </option>
              </select>
            </div>
            <div class="col-md-6">
              <label for="regAccountType" class="form-label small fw-semibold">{{ t('auth.accountType') }}</label>
              <select id="regAccountType" v-model="form.accountType" class="form-select">
                <option value="personal">{{ t('auth.typePersonal') }}</option>
                <option value="creator">{{ t('auth.typeCreator') }}</option>
                <option value="business">{{ t('auth.typeBusiness') }}</option>
                <option value="organization">{{ t('auth.typeOrganization') }}</option>
              </select>
            </div>
            <div class="col-12">
              <label for="regPassword" class="form-label small fw-semibold">{{ t('auth.passwordMin') }}</label>
              <input id="regPassword" v-model="form.password" type="password" class="form-control" required minlength="8" />
            </div>
            <div class="col-12">
              <div class="form-check small">
                <input id="consentCheck" v-model="form.privacyConsentAccepted" type="checkbox" class="form-check-input" required />
                <label class="form-check-label" for="consentCheck">
                  {{ t('auth.consentPrefix') }} <router-link to="/privacy">{{ t('auth.privacyPolicy') }}</router-link>، <router-link to="/terms">{{ t('auth.terms') }}</router-link>
                  {{ t('auth.consentSuffix') }}
                </label>
              </div>
            </div>
          </div>

          <button type="submit" class="btn veylo-btn-primary w-100 py-2 mt-4" :disabled="loading">
            {{ loading ? t('auth.creatingAccount') : t('auth.continueToHumanId') }}
          </button>
        </form>

        <div class="text-center small mt-3">
          {{ t('auth.alreadyHaveAccount') }} <router-link to="/login">{{ t('nav.login') }}</router-link>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { reactive, ref, onMounted, watch } from 'vue';
import { useStore } from 'vuex';
import { useRouter, useRoute } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import { COUNTRIES } from '@/constants';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const router = useRouter();
const route = useRoute();
const { lang, t } = useI18n();
const loading = ref(false);
const error = ref('');
const inviter = ref(null);
const inviteNotFound = ref(false);

const form = reactive({
  fullName: '',
  username: '',
  email: '',
  phoneNumber: '',
  countryCode: 'SA',
  accountType: 'personal',
  password: '',
  inviteCode: '',
  privacyConsentAccepted: false,
});

async function loadInviter() {
  const code = String(route.params.username || route.query.ref || '').trim().toLowerCase();
  if (!code) {
    inviter.value = null;
    inviteNotFound.value = false;
    form.inviteCode = '';
    return;
  }
  form.inviteCode = code;
  try {
    const { data } = await api.get(`/users/invite/${encodeURIComponent(code)}`);
    inviter.value = data.data;
    inviteNotFound.value = false;
  } catch {
    inviter.value = null;
    inviteNotFound.value = true;
  }
}

watch(() => [route.params.username, route.query.ref], loadInviter);
onMounted(loadInviter);

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    await store.dispatch('auth/register', { ...form });
    router.push('/verify-identity');
  } catch (err) {
    error.value = err.response?.data?.error?.message || t('auth.registrationFailed');
  } finally {
    loading.value = false;
  }
}
</script>
