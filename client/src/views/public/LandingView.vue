<template>
  <AppShell :show-sidebar="false">
    <!-- Hero -->
    <section class="py-5">
      <div class="container-xl py-4">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <span class="veylo-badge-human mb-3 px-3 py-2">
              <i class="bi bi-patch-check-fill"></i> {{ t('landing.heroBadge') }}
            </span>
            <h1 class="display-4 fw-800 mb-3 veylo-display">
              {{ t('landing.heroTitlePrefix') }} <span class="veylo-gradient-text">{{ t('landing.heroTitleHighlight') }}</span>
            </h1>
            <p class="lead veylo-text-muted mb-4">
              {{ t('landing.heroLead') }}
            </p>
            <div class="d-flex flex-wrap gap-3 mb-4">
              <router-link to="/register" class="btn btn-lg veylo-btn-primary px-4">
                {{ t('landing.createVerifiedBtn') }}
              </router-link>
              <router-link to="/login" class="btn btn-lg veylo-btn-ghost px-4">
                {{ t('nav.login') }}
              </router-link>
              <router-link to="/explore" class="btn btn-lg veylo-btn-ghost px-4">
                {{ t('landing.explorePublicBtn') }}
              </router-link>
            </div>
            <div class="small veylo-text-muted">
              {{ t('landing.demoNoteLabel') }} <code>osama@veylo.app</code> ({{ t('landing.demoCreatorLabel') }}) {{ t('common.or') }} <code>admin@veylo.app</code> ({{ t('landing.demoAdminLabel') }}) · {{ t('landing.demoPasswordLabel') }} <code>VeyloDev2026!</code>
            </div>
          </div>

          <div class="col-lg-6">
            <div class="veylo-card p-4">
              <div class="d-flex align-items-center justify-content-between mb-3">
                <div class="d-flex align-items-center gap-2">
                  <VeyloLogo :size="28" :show-wordmark="false" />
                  <strong>{{ t('landing.trustTitle') }}</strong>
                </div>
                <span class="badge bg-success-subtle text-success rounded-pill">{{ t('landing.zeroBots') }}</span>
              </div>
              <div class="row g-3">
                <div v-for="f in highlights" :key="f.title" class="col-sm-6">
                  <div class="p-3 rounded-3 h-100" style="background: var(--veylo-surface-2)">
                    <i :class="f.icon" class="fs-4 text-primary d-block mb-2"></i>
                    <div class="fw-bold small mb-1">{{ f.title }}</div>
                    <div class="small veylo-text-muted">{{ f.desc }}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Footer Links -->
    <footer class="border-top py-4 mt-5" style="border-color: var(--veylo-border) !important">
      <div class="container-xl d-flex flex-wrap justify-content-between align-items-center gap-3 small veylo-text-muted">
        <div>{{ t('landing.copyright') }}</div>
        <div class="d-flex flex-wrap gap-3">
          <router-link to="/about" class="text-decoration-none veylo-text-muted">{{ t('landing.footerAbout') }}</router-link>
          <router-link to="/features" class="text-decoration-none veylo-text-muted">{{ t('landing.footerFeatures') }}</router-link>
          <router-link to="/guidelines" class="text-decoration-none veylo-text-muted">{{ t('landing.footerGuidelines') }}</router-link>
          <router-link to="/privacy" class="text-decoration-none veylo-text-muted">{{ t('landing.footerPrivacy') }}</router-link>
          <router-link to="/terms" class="text-decoration-none veylo-text-muted">{{ t('landing.footerTerms') }}</router-link>
        </div>
      </div>
    </footer>
  </AppShell>
</template>

<script setup>
import { computed } from 'vue';
import AppShell from '@/components/layout/AppShell.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const highlights = computed(() => t('landing.highlights'));
</script>
