<template>
  <AppShell :show-sidebar="false">
    <div class="container py-5" style="max-width: 860px">
      <div class="veylo-card p-4 p-md-5">
        <span class="veylo-badge-human mb-3">VEYLO Platform</span>
        <h1 class="fw-bold mb-3">{{ doc.title }}</h1>
        <p class="lead veylo-text-muted mb-4">{{ doc.subtitle }}</p>
        <div v-for="sec in doc.sections" :key="sec.heading" class="mb-4">
          <h5 class="fw-bold mb-2">{{ sec.heading }}</h5>
          <p class="mb-0" style="line-height: 1.7">{{ sec.body }}</p>
        </div>
        <router-link to="/" class="btn veylo-btn-ghost mt-3">← Back to VEYLO</router-link>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppShell from '@/components/layout/AppShell.vue';

const route = useRoute();

const DOCS = {
  about: {
    title: 'About VEYLO',
    subtitle: 'Connect. Share. Belong. Built for authentic human connection worldwide.',
    sections: [
      { heading: 'Our Mission', body: 'VEYLO combines the richest social publishing, visual storytelling, and real-time conversation tools with a single foundational principle: every account belongs to one verified real-world human.' },
      { heading: 'Global & Bilingual by Design', body: 'Designed from day one for English (LTR) and Arabic (RTL) communities, VEYLO breaks language barriers with Universal Language translation while always preserving original text.' },
    ],
  },
  features: {
    title: 'VEYLO Signature Features',
    subtitle: 'Nine core innovations built into the heart of VEYLO.',
    sections: [
      { heading: 'VEYLO Human ID & Circles', body: 'One Person = One Account powered by Sumsub privacy-preserving verification, paired with VEYLO Circles so you can separate Family, Work, and Public life in one account.' },
      { heading: 'My Feed, My Rules & Digital Wellbeing', body: 'Switch to chronological-only mode, hide engagement counters, set daily time limits, and inspect why any post appeared in your feed.' },
      { heading: 'Context Before Sharing, Knowledge Rooms & Shared Memories', body: 'Community-sourced provenance notes, expert Q&A rooms with contribution reputation, and collaborative event timelines.' },
    ],
  },
  guidelines: {
    title: 'Community Guidelines',
    subtitle: 'Keeping VEYLO welcoming, constructive, and safe for real humans.',
    sections: [
      { heading: 'Authenticity & Respect', body: 'Impersonation, harassment, hate speech, and coordinated inauthentic behavior are strictly prohibited. Every user holds one verified identity.' },
      { heading: 'Fair Moderation & Appeals', body: 'Opinions are never automatically labeled as misinformation. Context notes rely on transparent sources and human moderation with full appeal rights.' },
    ],
  },
  privacy: {
    title: 'Privacy Policy (GDPR & PDPL Ready)',
    subtitle: 'Data minimization, user control, and zero biometric retention.',
    sections: [
      { heading: 'Human ID Privacy', body: 'VEYLO never stores raw passport/national ID images, raw national ID numbers, or biometric templates in MongoDB. Only an irreversible server-peppered cryptographic hash and provider reference are stored.' },
      { heading: 'Your Rights', body: 'Export all your data in JSON at any time, revoke active sessions, configure granular privacy controls, or permanently delete your account.' },
    ],
  },
  terms: {
    title: 'Terms of Service',
    subtitle: 'Transparent rules governing the VEYLO platform and Marketplace.',
    sections: [
      { heading: 'Account Integrity', body: 'Each individual may maintain one verified VEYLO Human ID account. Duplicate identity attempts are routed to trust review.' },
      { heading: 'Ethical Monetization', body: 'Sponsored posts are always clearly labeled. Private messages and sensitive identity verification metadata are never used for ad targeting.' },
    ],
  },
};

const doc = computed(() => DOCS[route.meta.docKey || 'about'] || DOCS.about);
</script>
