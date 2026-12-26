<template>
  <AppShell>
    <div style="max-width: 760px">
      <div class="mb-3">
        <router-link to="/feed" class="btn btn-sm veylo-btn-ghost">
          {{ isRtl ? '→' : '←' }} {{ t('post.backToFeed') }}
        </router-link>
      </div>

      <div v-if="loading" class="veylo-card p-4">
        <div class="veylo-skeleton mb-2" style="height: 24px; width: 45%"></div>
        <div class="veylo-skeleton" style="height: 90px; width: 100%"></div>
      </div>

      <div v-else-if="error" class="veylo-card p-5 text-center veylo-text-muted">
        <i class="bi bi-exclamation-circle fs-1 d-block mb-2"></i>
        <div>{{ error }}</div>
      </div>

      <PostCard v-else-if="post" :post="post" :default-show-comments="true" />
    </div>
  </AppShell>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostCard from '@/components/posts/PostCard.vue';
import { useI18n } from '@/composables/useI18n';

const route = useRoute();
const { isRtl, t } = useI18n();

const post = ref(null);
const loading = ref(true);
const error = ref('');

async function loadPost() {
  loading.value = true;
  error.value = '';
  post.value = null;
  try {
    const { data } = await api.get(`/posts/${route.params.postId}`);
    post.value = data.data;
  } catch (err) {
    error.value = err.response?.data?.error?.message || t('post.postNotFound');
  } finally {
    loading.value = false;
  }
}

watch(() => route.params.postId, loadPost);
onMounted(loadPost);
</script>
