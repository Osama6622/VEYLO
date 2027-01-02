<template>
  <AppShell>
    <div class="veylo-card overflow-hidden" style="max-width: 720px">
      <!-- Live Cover Preview -->
      <div
        class="w-100 position-relative overflow-hidden"
        style="aspect-ratio: 3 / 1; min-height: 140px; max-height: 220px; background: var(--veylo-gradient)"
      >
        <img
          v-if="coverSrc"
          :src="coverSrc"
          class="w-100 h-100"
          style="object-fit: cover; object-position: center"
          :alt="form.fullName"
        />
        <button
          type="button"
          class="btn btn-sm btn-dark bg-opacity-75 text-white rounded-pill position-absolute bottom-0 end-0 m-2 px-3"
          :title="t('editProfile.coverLabel')"
          @click="coverDropzoneRef?.openPicker()"
        >
          <i class="bi bi-camera me-1"></i>{{ t('editProfile.coverLabel') }}
        </button>
      </div>

      <div class="p-4">
        <div class="d-flex flex-wrap align-items-end gap-3 mb-4" style="margin-top: -58px">
          <img
            :src="avatarSrc"
            class="rounded-circle border border-4"
            style="width: 96px; height: 96px; object-fit: cover; background: var(--veylo-surface-2); border-color: var(--veylo-surface) !important"
            :alt="form.fullName"
          />
          <div class="pb-1">
            <h4 class="fw-bold mb-0">{{ t('editProfile.title') }}</h4>
          </div>
        </div>

        <!-- Drag & Drop Avatar & Cover Uploaders -->
        <div class="row g-3 mb-4">
          <div class="col-md-6">
            <label class="form-label small fw-semibold">{{ t('editProfile.avatarLabel') }}</label>
            <MediaDropzone
              v-model="avatarFile"
              accept="image/*"
              compact
              enable-crop
              circular
              :aspect-ratio="1"
              :max-output-width="800"
              :min-recommended-width="320"
              @select="uploadAvatar"
            />
            <div v-if="uploadingAvatar" class="small text-primary mt-1">{{ t('editProfile.uploadingMedia') }}</div>
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-semibold">{{ t('editProfile.coverLabel') }}</label>
            <MediaDropzone
              ref="coverDropzoneRef"
              v-model="coverFile"
              accept="image/*"
              compact
              enable-crop
              :aspect-ratio="3"
              :max-output-width="1600"
              :min-recommended-width="900"
              @select="uploadCover"
            />
            <div v-if="uploadingCover" class="small text-primary mt-1">{{ t('editProfile.uploadingMedia') }}</div>
          </div>
        </div>

        <form @submit.prevent="save">
          <div class="mb-3">
            <label class="form-label small fw-semibold">{{ t('auth.fullName') }}</label>
            <input v-model="form.fullName" class="form-control" required />
          </div>
          <div class="mb-3">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <label class="form-label small fw-semibold mb-0">{{ t('editProfile.bio') }}</label>
              <EmojiPickerButton placement="bottom" align="end" @select="(e) => (form.bio += e)" />
            </div>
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
    </div>
  </AppShell>
</template>

<script setup>
import { reactive, ref, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import { useRouter } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import MediaDropzone from '@/components/common/MediaDropzone.vue';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const router = useRouter();
const { t } = useI18n();

const form = reactive({ fullName: '', bio: '', location: '', website: '', isPrivate: false });
const interestsInput = ref('');
const avatarFile = ref(null);
const coverFile = ref(null);
const coverDropzoneRef = ref(null);
const uploadingAvatar = ref(false);
const uploadingCover = ref(false);

const user = computed(() => store.state.auth.user);
const avatarSrc = computed(
  () => user.value?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${user.value?.username || 'veylo'}`
);
const coverSrc = computed(() => user.value?.coverUrl || '');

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

async function uploadAvatar(file) {
  if (!file) return;
  uploadingAvatar.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file);
    await api.post('/users/me/avatar', fd);
    await store.dispatch('auth/fetchMe');
    store.dispatch('ui/notify', { message: t('editProfile.avatarUpdatedToast'), variant: 'success' });
  } finally {
    uploadingAvatar.value = false;
  }
}

async function uploadCover(file) {
  if (!file) return;
  uploadingCover.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file);
    await api.post('/users/me/avatar?type=cover', fd);
    await store.dispatch('auth/fetchMe');
    store.dispatch('ui/notify', { message: t('editProfile.coverUpdatedToast'), variant: 'success' });
  } finally {
    uploadingCover.value = false;
  }
}

async function save() {
  const interests = interestsInput.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  await api.patch('/users/me/profile', { ...form, interests });
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: t('editProfile.profileUpdatedToast'), variant: 'success' });
  router.push(`/profile/${store.state.auth.user.username}`);
}
</script>
