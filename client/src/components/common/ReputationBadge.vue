<template>
  <span
    v-if="tier"
    class="badge rounded-pill d-inline-flex align-items-center gap-1"
    :class="tier.className"
    :title="`${t(tier.labelKey)} · ${score}`"
  >
    <i :class="tier.icon"></i>
    <span v-if="!compact">{{ t(tier.labelKey) }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  reputation: { type: Object, default: null },
  compact: { type: Boolean, default: false },
});

const { t } = useI18n();
const score = computed(() => Number(props.reputation?.score || 0));

const tier = computed(() => {
  if (!props.reputation || props.reputation.enabled === false) return null;
  if (score.value >= 100) {
    return {
      labelKey: 'reputation.tiers.guide',
      icon: 'bi bi-award-fill',
      className: 'bg-primary text-white',
    };
  }
  if (score.value >= 25) {
    return {
      labelKey: 'reputation.tiers.trusted',
      icon: 'bi bi-patch-check-fill',
      className: 'bg-primary-subtle text-primary',
    };
  }
  if (score.value >= 5) {
    return {
      labelKey: 'reputation.tiers.helpful',
      icon: 'bi bi-stars',
      className: 'bg-info-subtle text-info-emphasis',
    };
  }
  return null;
});
</script>
