<template>
  <span
    v-if="verified"
    class="veylo-badge-human"
    title="VEYLO Human ID — One Verified Real Person"
  >
    <i class="bi bi-patch-check-fill"></i>
    <span v-if="!compact">Human ID</span>
  </span>
</template>

<script setup>
defineProps({
  verified: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
});
</script>
