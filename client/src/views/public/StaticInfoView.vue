<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 860px">
      <div class="veylo-card p-4 p-md-5">
        <span class="veylo-badge-human mb-3">{{ t('staticDocs.badge') }}</span>
        <h1 class="fw-bold mb-3">{{ doc.title }}</h1>
        <p class="lead veylo-text-muted mb-4">{{ doc.subtitle }}</p>
        <div v-for="sec in doc.sections" :key="sec.heading" class="mb-4">
          <h5 class="fw-bold mb-2">{{ sec.heading }}</h5>
          <p class="mb-0" style="line-height: 1.7">{{ sec.body }}</p>
        </div>
        <router-link to="/" class="btn veylo-btn-ghost mt-3">{{ isRtl ? '→' : '←' }} {{ t('common.backToHome') }}</router-link>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';
import { messages } from '@/plugins/i18n';

const route = useRoute();
const { lang, isRtl, t } = useI18n();

const doc = computed(() => {
  const key = route.meta.docKey || 'about';
  const bundle = messages[lang.value]?.staticDocs || messages.en.staticDocs;
  return bundle[key] || bundle.about;
});
</script>
