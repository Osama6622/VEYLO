<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 540px">
      <div class="veylo-card p-4 p-md-5">
        <div class="text-center mb-4">
          <VeyloLogo :size="38" />
          <h4 class="fw-bold mt-3 mb-1">Join VEYLO</h4>
          <p class="small veylo-text-muted">One real person. One verified global identity.</p>
        </div>

        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

        <form @submit.prevent="submit">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Full Name</label>
              <input v-model="form.fullName" class="form-control" required placeholder="e.g. Layla Hassan" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Username</label>
              <input v-model="form.username" class="form-control" required placeholder="layla_h" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Email</label>
              <input v-model="form.email" type="email" class="form-control" required placeholder="you@example.com" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Phone Number</label>
              <input v-model="form.phoneNumber" type="tel" class="form-control" placeholder="+966 5X XXX XXXX" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Country</label>
              <select v-model="form.countryCode" class="form-select">
                <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option>
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Account Type</label>
              <select v-model="form.accountType" class="form-select">
                <option value="personal">Personal</option>
                <option value="creator">Creator</option>
                <option value="business">Business</option>
                <option value="organization">Organization</option>
              </select>
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold">Password (min 8 characters)</label>
              <input v-model="form.password" type="password" class="form-control" required minlength="8" />
            </div>
            <div class="col-12">
              <div class="form-check small">
                <input id="consentCheck" v-model="form.privacyConsentAccepted" type="checkbox" class="form-check-input" required />
                <label class="form-check-label" for="consentCheck">
                  I accept the <router-link to="/privacy">Privacy Policy</router-link>, <router-link to="/terms">Terms</router-link>,
                  and VEYLO Human ID verification notice (no raw ID documents or biometrics stored in VEYLO DB).
                </label>
              </div>
            </div>
          </div>

          <button type="submit" class="btn veylo-btn-primary w-100 py-2 mt-4" :disabled="loading">
            {{ loading ? 'Creating account...' : 'Continue to VEYLO Human ID' }}
          </button>
        </form>

        <div class="text-center small mt-3">
          Already have an account? <router-link to="/login">Sign in</router-link>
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

const store = useStore();
const router = useRouter();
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
    error.value = err.response?.data?.error?.message || 'Registration failed';
  } finally {
    loading.value = false;
  }
}
</script>
