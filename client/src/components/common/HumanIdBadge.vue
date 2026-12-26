<template>
  <span
    v-if="verified"
    class="veylo-badge-human"
    :title="t('nav.humanIdTitle')"
  >
    <i class="bi bi-patch-check-fill"></i>
    <span v-if="!compact">{{ t('nav.humanIdBadge') }}</span>
  </span>
</template>

<script setup>
import { useI18n } from '@/composables/useI18n';

defineProps({
  verified: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
});

const { t } = useI18n();
</script>
