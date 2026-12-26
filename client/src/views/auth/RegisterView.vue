<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 540px">
      <div class="veylo-card p-4 p-md-5">
        <div class="text-center mb-4">
          <VeyloLogo :size="38" />
          <h4 class="fw-bold mt-3 mb-1">{{ t('auth.joinTitle') }}</h4>
          <p class="small veylo-text-muted">{{ t('auth.joinSubtitle') }}</p>
        </div>

        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

        <form @submit.prevent="submit">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.fullName') }}</label>
              <input v-model="form.fullName" class="form-control" required :placeholder="t('auth.fullNamePlaceholder')" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.username') }}</label>
              <input v-model="form.username" class="form-control" required placeholder="layla_h" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.email') }}</label>
              <input v-model="form.email" type="email" class="form-control" required placeholder="you@example.com" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.phone') }}</label>
              <input v-model="form.phoneNumber" type="tel" class="form-control" placeholder="+966 5X XXX XXXX" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.country') }}</label>
              <select v-model="form.countryCode" class="form-select">
                <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">
                  {{ lang === 'ar' ? c.nameAr : c.name }}
                </option>
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">{{ t('auth.accountType') }}</label>
              <select v-model="form.accountType" class="form-select">
                <option value="personal">{{ t('auth.typePersonal') }}</option>
                <option value="creator">{{ t('auth.typeCreator') }}</option>
                <option value="business">{{ t('auth.typeBusiness') }}</option>
                <option value="organization">{{ t('auth.typeOrganization') }}</option>
              </select>
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold">{{ t('auth.passwordMin') }}</label>
              <input v-model="form.password" type="password" class="form-control" required minlength="8" />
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
import { reactive, ref } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import AppShell from '@/components/layout/AppShell.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import { COUNTRIES } from '@/constants';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const router = useRouter();
const { lang, t } = useI18n();
const loading = ref(false);
const error = ref('');

const form = reactive({
  fullName: '',
  username: '',
  email: '',
  phoneNumber: '',
  countryCode: 'SA',
  accountType: 'personal',
  password: '',
  privacyConsentAccepted: false,
});

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    await store.dispatch('auth/register', form);
    router.push('/verify-identity');
  } catch (err) {
    error.value = err.response?.data?.error?.message || t('auth.registrationFailed');
  } finally {
    loading.value = false;
  }
}
</script>
