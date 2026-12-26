<template>
  <AppShell>
    <div class="veylo-card p-4" style="max-width: 680px">
      <h4 class="fw-bold mb-3">{{ t('editProfile.title') }}</h4>
      <form @submit.prevent="save">
        <div class="mb-3">
          <label class="form-label small fw-semibold">{{ t('auth.fullName') }}</label>
          <input v-model="form.fullName" class="form-control" required />
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">{{ t('editProfile.bio') }}</label>
          <textarea v-model="form.bio" rows="3" class="form-control"></textarea>
        </div>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label small fw-semibold">{{ t('editProfile.location') }}</label>
            <input v-model="form.location" class="form-control" />
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-semibold">{{ t('editProfile.website') }}</label>
            <input v-model="form.website" class="form-control" placeholder="https://..." />
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">{{ t('editProfile.interestsLabel') }}</label>
          <input v-model="interestsInput" class="form-control" :placeholder="t('editProfile.interestsPlaceholder')" />
        </div>
        <div class="form-check form-switch mb-4">
          <input id="privSwitch" v-model="form.isPrivate" type="checkbox" class="form-check-input" />
          <label for="privSwitch" class="form-check-label">{{ t('editProfile.privateSwitchLabel') }}</label>
        </div>
        <button type="submit" class="btn veylo-btn-primary px-4">{{ t('editProfile.saveChanges') }}</button>
      </form>
    </div>
  </AppShell>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const router = useRouter();
const { t } = useI18n();
const form = reactive({ fullName: '', bio: '', location: '', website: '', isPrivate: false });
const interestsInput = ref('');

onMounted(() => {
  const u = store.state.auth.user;
  if (u) {
    form.fullName = u.fullName || '';
    form.bio = u.bio || '';
    form.location = u.location || '';
    form.website = u.website || '';
    form.isPrivate = Boolean(u.isPrivate);
    interestsInput.value = (u.interests || []).join(', ');
  }
});

async function save() {
  const interests = interestsInput.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  await api.patch('/users/me/profile', { ...form, interests });
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: t('editProfile.profileUpdatedToast'), variant: 'success' });
  router.push(`/profile/${store.state.auth.user.username}`);
}
</script>
