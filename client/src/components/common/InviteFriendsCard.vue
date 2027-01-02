<template>
  <div v-if="user?.username" class="veylo-card p-3 mb-3">
    <div class="d-flex align-items-center justify-content-between mb-2">
      <h6 class="fw-bold mb-0 d-flex align-items-center gap-2">
        <i class="bi bi-people-fill text-primary"></i>
        <span>{{ t('invite.cardTitle') }}</span>
      </h6>
      <span class="badge bg-primary-subtle text-primary rounded-pill">
        {{ t('invite.invitedCount', { count: user.invitesCount || 0 }) }}
      </span>
    </div>
    <p class="small veylo-text-muted mb-2">{{ t('invite.cardDesc') }}</p>

    <div class="input-group input-group-sm mb-2">
      <input
        :value="inviteUrl"
        type="text"
        class="form-control"
        readonly
        dir="ltr"
        :aria-label="t('invite.cardTitle')"
      />
      <button
        type="button"
        class="btn veylo-btn-ghost"
        :aria-label="t('invite.copyLink')"
        :title="t('invite.copyLink')"
        @click="copyInvite"
      >
        <i class="bi bi-clipboard"></i>
      </button>
    </div>

    <button
      type="button"
      class="btn btn-sm veylo-btn-primary w-100 d-flex align-items-center justify-content-center gap-2"
      @click="shareInvite"
    >
      <i class="bi bi-share"></i>
      <span>{{ t('invite.shareBtn') }}</span>
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@/composables/useI18n';
import { useShare } from '@/composables/useShare';

const store = useStore();
const { t } = useI18n();
const { shareItem, copyToClipboard } = useShare();

const user = computed(() => store.state.auth.user);
const origin = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'https://veylo.app'));
const inviteUrl = computed(() => `${origin.value}/join/${user.value?.username || ''}`);
const shareCardUrl = computed(() => `${origin.value}/share/join/${user.value?.username || ''}`);

async function copyInvite() {
  try {
    await copyToClipboard(inviteUrl.value);
    store.dispatch('ui/notify', { message: t('share.linkCopied'), variant: 'success' });
  } catch {
    store.dispatch('ui/notify', { message: t('share.shareFailed'), variant: 'warning' });
  }
}

function shareInvite() {
  shareItem({
    title: `Join ${user.value?.fullName || 'me'} on VEYLO`,
    text: t('invite.cardDesc'),
    url: shareCardUrl.value,
  });
}
</script>
