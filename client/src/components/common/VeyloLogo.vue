<template>
  <span class="d-inline-flex align-items-center gap-2 text-decoration-none">
    <svg :width="size" :height="size" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="veyloMarkGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#4F46E5" />
          <stop offset="52%" stop-color="#7C3AED" />
          <stop offset="100%" stop-color="#2563EB" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#veyloMarkGrad)" />
      <path d="M17 19L30.2 46.5C30.9 48 33.1 48 33.8 46.5L47 19" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="32" cy="18" r="4" fill="#C7D2FE" />
    </svg>
    <span v-if="showWordmark" class="veylo-logo-wordmark veylo-display fw-800 fs-4 veylo-gradient-text" style="letter-spacing: 0.06em">
      VEYLO
    </span>
  </span>
</template>

<script setup>
defineProps({
  size: { type: Number, default: 34 },
  showWordmark: { type: Boolean, default: true },
});
</script>

<style scoped>
@media (max-width: 575.98px) {
  .veylo-logo-wordmark {
    font-size: 1.1rem !important;
  }
}
</style>
