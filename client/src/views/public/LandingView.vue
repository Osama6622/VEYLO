<template>
  <AppShell :show-sidebar="false">
    <!-- Hero -->
    <section class="py-5">
      <div class="container-xl py-4">
        <div class="row align-items-center g-5">
          <div class="col-lg-6">
            <span class="veylo-badge-human mb-3 px-3 py-2">
              <i class="bi bi-patch-check-fill"></i> VEYLO Human ID · One Person = One Account
            </span>
            <h1 class="display-4 fw-800 mb-3 veylo-display">
              Connect. Share. <span class="veylo-gradient-text">Belong.</span>
            </h1>
            <p class="lead veylo-text-muted mb-4">
              The next-generation global social network where every voice is a verified real human,
              your feed follows <strong>your rules</strong>, and communities thrive across English & Arabic.
            </p>
            <div class="d-flex flex-wrap gap-3 mb-4">
              <router-link to="/register" class="btn btn-lg veylo-btn-primary px-4">
                Create Verified Account
              </router-link>
              <router-link to="/login" class="btn btn-lg veylo-btn-ghost px-4">
                Sign In
              </router-link>
              <router-link to="/explore" class="btn btn-lg veylo-btn-ghost px-4">
                Explore Public Feed
              </router-link>
            </div>
            <div class="small veylo-text-muted">
              Local Dev Demo: <code>layla@veylo.app</code> (Creator) or <code>admin@veylo.app</code> (Admin) · Password: <code>VeyloDev2026!</code>
            </div>
          </div>

          <div class="col-lg-6">
            <div class="veylo-card p-4">
              <div class="d-flex align-items-center justify-content-between mb-3">
                <div class="d-flex align-items-center gap-2">
                  <VeyloLogo :size="28" :show-wordmark="false" />
                  <strong>VEYLO Trust Architecture</strong>
                </div>
                <span class="badge bg-success-subtle text-success rounded-pill">Zero Bots</span>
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
        <div>© 2026 VEYLO Global Platform · Connect. Share. Belong.</div>
        <div class="d-flex flex-wrap gap-3">
          <router-link to="/about" class="text-decoration-none veylo-text-muted">About</router-link>
          <router-link to="/features" class="text-decoration-none veylo-text-muted">Features</router-link>
          <router-link to="/guidelines" class="text-decoration-none veylo-text-muted">Community Guidelines</router-link>
          <router-link to="/privacy" class="text-decoration-none veylo-text-muted">Privacy Policy</router-link>
          <router-link to="/terms" class="text-decoration-none veylo-text-muted">Terms of Service</router-link>
        </div>
      </div>
    </footer>
  </AppShell>
</template>

<script setup>
import AppShell from '@/components/layout/AppShell.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';

const highlights = [
  { icon: 'bi bi-person-badge-fill', title: 'VEYLO Human ID', desc: 'Sumsub-backed 1-person-1-account verification without storing raw IDs or biometrics.' },
  { icon: 'bi bi-sliders', title: 'My Feed, My Rules', desc: 'Switch between chronological, following, friends, or interests and inspect every recommendation.' },
  { icon: 'bi bi-record-circle', title: 'VEYLO Circles', desc: 'Share with Family, Work, or Close Friends without ever needing multiple accounts.' },
  { icon: 'bi bi-translate', title: 'Universal Language', desc: 'Native English LTR & Arabic RTL with instant non-destructive post & message translation.' },
  { icon: 'bi bi-mortarboard', title: 'Knowledge Rooms', desc: 'Source-backed Q&A communities with accepted answers and contribution reputation.' },
  { icon: 'bi bi-heart-pulse', title: 'Digital Wellbeing', desc: 'Daily limits, quiet hours, break reminders, and hide engagement counters.' },
];
</script>
